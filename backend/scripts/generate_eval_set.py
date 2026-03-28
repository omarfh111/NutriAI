"""
generate_eval_set.py
────────────────────
Generates a reproducible QA test set from the MM-Food-100K ChromaDB corpus
using a generate → critic → refine loop.

Generator : gpt-oss:120b-cloud  (Ollama)
Critic    : gpt-oss:120b-cloud      (Ollama)

Each document gets up to MAX_ATTEMPTS tries. On each failure the critic's
feedback is fed back to the generator for an improved attempt.

Run with:
    python -m backend.scripts.generate_eval_set
"""

import warnings
warnings.filterwarnings("ignore")

import asyncio
import json
import random
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openai import AsyncOpenAI
from tqdm.asyncio import tqdm

from backend.config import get_settings
from backend.tools.retriever import get_collection

# ── Constants ────────────────────────────────────────────────────────────────
SEED: int = 42
NUM_SAMPLES: int = 60
OLLAMA_MODEL: str = "gpt-oss:120b-cloud"
CRITIC_MODEL: str = "gpt-oss:120b-cloud"
OLLAMA_BASE_URL: str = "http://localhost:11434/v1"
MAX_ATTEMPTS: int = 3
OUTPUT_PATH: Path = Path(__file__).parent / "eval_test_set.json"

DIFFICULTIES: tuple[str, ...] = ("easy", "medium", "hard")

# ── Helpers ──────────────────────────────────────────────────────────────────

def _strip_fences(text: str) -> str:
    """Strip markdown code fences (```json ... ```) from a model response."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


# Phrases that indicate the model produced a vague, document-referential question
# instead of a natural user question that names the food.
_VAGUE_PHRASES: tuple[str, ...] = (
    "this dish", "the dish", "this meal", "the meal",
    "this food", "this recipe", "the recipe", "the food",
    "for this", "in this", "per serving of this",
    "what is the protein content of the",
    "what is the fat content of the",
    "what is the carbohydrate content of the",
)


# ── Prompt builders ───────────────────────────────────────────────────────────

def _build_prompt(document: str, force_hard: bool = False) -> str:
    """Build the initial generation prompt for a single corpus document.

    Args:
        document: The corpus document text to generate a QA pair from.
        force_hard: If True, instruct the model to produce a hard question only.
    """
    hard_override = (
        "\n\nIMPORTANT: You MUST set difficulty to 'hard'. The question MUST require "
        "inference or comparison — not a direct fact lookup."
        if force_hard else ""
    )
    return (
        f"Nutrition corpus document:\n{document}\n\n"
        "Generate one realistic question that a real user would type into "
        "a nutrition app — NOT a direct fact lookup. The question should "
        "sound like something a person would actually ask, not like a "
        "database query.\n\n"
        "Difficulty rules (you MUST generate a mix):\n"
        "  easy   = user asks about one food by name:\n"
        "           e.g. 'how many calories in chicken curry?'\n"
        "  medium = user asks about a property without naming the dish:\n"
        "           e.g. 'I had a homemade stewed chicken dish, "
        "was it high in fat?'\n"
        "  hard   = user asks a comparative or inferential question:\n"
        "           e.g. 'is this a good meal for weight loss given "
        "the fat to protein ratio?'\n\n"
        "RULES:\n"
        "- Never use 'this dish' or 'the dish' — always name the food\n"
        "- The question must sound natural, not like a SQL query\n"
        "- The answer must be derivable from the document\n"
        f"{hard_override}\n\n"
        "Respond with JSON only:\n"
        '{"question": "...", "answer": "...", "difficulty": "easy|medium|hard"}'
    )


def _build_critic_prompt(
    document: str,
    question: str,
    answer: str,
    difficulty: str,
) -> str:
    """Build the critic evaluation prompt for a single QA pair.

    Args:
        document: The source corpus document the pair was generated from.
        question: The generated question to evaluate.
        answer: The generated answer to evaluate.
        difficulty: The difficulty label assigned by the generator.
    """
    return (
        f"You are evaluating a QA pair generated from a nutrition corpus document.\n\n"
        f"Source document:\n{document}\n\n"
        f"Generated question: {question}\n"
        f"Generated answer: {answer}\n"
        f"Assigned difficulty: {difficulty}\n\n"
        "Evaluate this QA pair against ALL of these criteria:\n"
        "  1. NATURAL: does the question sound like something a real user "
        "would type into a nutrition app? (not a SQL query, not a test question)\n"
        "  2. NAMED: does the question name the specific food "
        "(not 'this dish' or 'the meal')?\n"
        "  3. GROUNDED: can the answer be derived solely from the source document "
        "above? (not from general knowledge)\n"
        "  4. DIFFICULTY: is the difficulty label correct? "
        "easy=single fact lookup by name, "
        "medium=property question without exact dish name, "
        "hard=inference or comparison required\n\n"
        "Respond with JSON only:\n"
        "{\n"
        '  "passed": true or false,\n'
        '  "failed_criteria": ["NATURAL", "NAMED", "GROUNDED", "DIFFICULTY"],\n'
        '  "feedback": "one sentence of specific actionable feedback for the generator"\n'
        "}"
    )


def _build_refine_prompt(
    document: str,
    previous_question: str,
    previous_answer: str,
    critic_feedback: str,
    force_hard: bool = False,
) -> str:
    """Build the refinement prompt incorporating critic feedback.

    Args:
        document: The source corpus document.
        previous_question: The question that was rejected.
        previous_answer: The answer that was rejected.
        critic_feedback: One-sentence feedback from the critic.
        force_hard: If True, override to force a hard-difficulty question.
    """
    hard_override = (
        "\n\nIMPORTANT: difficulty MUST be 'hard'. "
        "The question MUST require inference or comparison."
        if force_hard else ""
    )
    return (
        f"Nutrition corpus document:\n{document}\n\n"
        f"Your previous attempt was rejected:\n"
        f"  Question: {previous_question}\n"
        f"  Answer: {previous_answer}\n\n"
        f"Critic feedback: {critic_feedback}\n\n"
        "Generate an improved QA pair that addresses the feedback. "
        "The question must sound like a real user query, must name the food, "
        "and the answer must come only from the document above."
        f"{hard_override}\n\n"
        "Respond with JSON only:\n"
        '{"question": "...", "answer": "...", "difficulty": "easy|medium|hard"}'
    )


# ── Core functions ────────────────────────────────────────────────────────────

async def generate_single_pair(
    generator_client: AsyncOpenAI,
    critic_client: AsyncOpenAI,
    sample: dict[str, Any],
    index: int,
    force_hard: bool = False,
) -> dict[str, Any] | None:
    """Generate one QA pair using a generate → critic → refine loop.

    Args:
        generator_client: AsyncOpenAI client pointed at nemotron (generator).
        critic_client: AsyncOpenAI client pointed at gpt-oss (critic).
        sample: Dict with a 'document' key containing the corpus text.
        index: 1-based integer used to build the pair ID (e.g. qa_042).
        force_hard: If True, override the prompt to demand a hard question.

    Returns a dict with id, question, answer, difficulty, source_document,
    attempts_needed; or None if all MAX_ATTEMPTS are exhausted or on error.
    """
    document = sample["document"]
    critic_feedback: str = ""
    last_question: str = ""
    last_answer: str = ""

    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            # ── Generation step ───────────────────────────────────────────
            if attempt == 1:
                prompt = _build_prompt(document, force_hard=force_hard)
            else:
                prompt = _build_refine_prompt(
                    document,
                    previous_question=last_question,
                    previous_answer=last_answer,
                    critic_feedback=critic_feedback,
                    force_hard=force_hard,
                )

            gen_res = await generator_client.chat.completions.create(
                model=OLLAMA_MODEL,
                messages=[{"role": "user", "content": prompt}],
                temperature=0.7,
            )
            gen_raw = gen_res.choices[0].message.content or ""
            parsed: dict[str, Any] = json.loads(_strip_fences(gen_raw))

            if "question" not in parsed or "answer" not in parsed:
                raise ValueError("Missing required keys in generator response.")

            question = str(parsed["question"]).strip()
            answer = str(parsed["answer"]).strip()
            difficulty = parsed.get("difficulty", "medium").lower()
            if difficulty not in DIFFICULTIES:
                difficulty = "medium"
            if force_hard:
                difficulty = "hard"

            last_question = question
            last_answer = answer

            # ── Static vague-phrase filter (fast, no API cost) ────────────
            q_lower = question.lower()
            if any(phrase in q_lower for phrase in _VAGUE_PHRASES):
                critic_feedback = (
                    "Question is too vague or SQL-like. Name the food naturally."
                )
                print(
                    f"\n⚠  [qa_{index:03d}] attempt {attempt}/{MAX_ATTEMPTS} "
                    f"— vague phrase rejected: {question!r}"
                )
                continue  # skip critic API call, go straight to next attempt

            # ── Critic evaluation ─────────────────────────────────────────
            critic_res = await critic_client.chat.completions.create(
                model=CRITIC_MODEL,
                messages=[{
                    "role": "user",
                    "content": _build_critic_prompt(document, question, answer, difficulty),
                }],
                temperature=0.0,
            )
            critic_raw = critic_res.choices[0].message.content or ""
            critique: dict[str, Any] = json.loads(_strip_fences(critic_raw))

            if critique.get("passed", False):
                # ── PASS ──────────────────────────────────────────────────
                return {
                    "id": f"qa_{index:03d}",
                    "question": question,
                    "answer": answer,
                    "difficulty": difficulty,
                    "source_document": document,
                    "attempts_needed": attempt,
                }
            else:
                # ── FAIL — store feedback and retry ───────────────────────
                critic_feedback = str(critique.get("feedback", "Improve the question."))
                failed = critique.get("failed_criteria", [])
                print(
                    f"\n⚠  [qa_{index:03d}] attempt {attempt}/{MAX_ATTEMPTS} "
                    f"— critic FAIL {failed}: {critic_feedback}"
                )

        except json.JSONDecodeError as exc:
            print(
                f"\n⚠  [qa_{index:03d}] attempt {attempt}/{MAX_ATTEMPTS} "
                f"— JSON parse error ({exc})"
            )
            critic_feedback = "Previous response was not valid JSON. Fix the format."
        except Exception as exc:
            print(
                f"\n⚠  [qa_{index:03d}] attempt {attempt}/{MAX_ATTEMPTS} "
                f"— API error ({exc})"
            )
            return None  # unrecoverable API failure

    # All attempts exhausted
    print(f"\n✗  [qa_{index:03d}] exhausted {MAX_ATTEMPTS} attempts — skipping.")
    return None


async def main() -> None:
    """Entry point: sample corpus, generate QA pairs via critique loop, save JSON."""
    random.seed(SEED)
    settings = get_settings()

    # Two separate clients — same base URL, different models
    generator_client = AsyncOpenAI(
        api_key="ollama",
        base_url=OLLAMA_BASE_URL,
    )
    critic_client = AsyncOpenAI(
        api_key="ollama",
        base_url=OLLAMA_BASE_URL,
    )

    # ── Sample corpus ──────────────────────────────────────────────────────
    print("Loading ChromaDB corpus...")
    col = get_collection()
    raw = col.get(limit=NUM_SAMPLES * 5, include=["documents"])
    all_docs = [{"document": d} for d in raw["documents"] if d]

    if len(all_docs) < NUM_SAMPLES:
        print(
            f"⚠  Corpus has only {len(all_docs)} documents; "
            f"generating {len(all_docs)} pairs instead of {NUM_SAMPLES}."
        )

    sampled = random.sample(all_docs, min(NUM_SAMPLES, len(all_docs)))
    print(
        f"Sampled {len(sampled)} documents  "
        f"(seed={SEED}, generator={OLLAMA_MODEL}, critic={CRITIC_MODEL})\n"
    )

    # ── Generate QA pairs ─────────────────────────────────────────────────
    pairs: list[dict[str, Any]] = []
    skipped: int = 0

    with tqdm(total=len(sampled), desc="Generating QA pairs", unit="pair") as bar:
        for i, sample in enumerate(sampled, start=1):
            result = await generate_single_pair(
                generator_client, critic_client, sample, i
            )
            if result is None:
                skipped += 1
            else:
                pairs.append(result)
            bar.update(1)

    # ── Hard-difficulty top-up ────────────────────────────────────────────
    # If the model produced zero hard questions, re-run the last 20 sampled
    # documents with an explicit force_hard=True override so the eval set
    # always exercises the hardest retrieval tier.
    hard_count = sum(1 for p in pairs if p["difficulty"] == "hard")
    if hard_count == 0:
        print("\n⚠  Zero hard questions generated — running hard top-up pass (20 pairs)...")
        top_up_samples = sampled[-20:]
        skipped_topup = 0
        with tqdm(total=len(top_up_samples), desc="Hard top-up", unit="pair") as bar2:
            for j, sample in enumerate(top_up_samples, start=len(pairs) + 1):
                result = await generate_single_pair(
                    generator_client, critic_client, sample, j, force_hard=True
                )
                if result is None:
                    skipped_topup += 1
                else:
                    pairs.append(result)
                bar2.update(1)
        skipped += skipped_topup
        print(f"Hard top-up complete — added {len(top_up_samples) - skipped_topup} hard pairs.")

    # ── Save output ───────────────────────────────────────────────────────
    difficulty_counts: dict[str, int] = {d: 0 for d in DIFFICULTIES}
    attempts_dist: dict[int, int] = {1: 0, 2: 0, 3: 0}
    for p in pairs:
        difficulty_counts[p["difficulty"]] += 1
        a = p.get("attempts_needed", 1)
        attempts_dist[a] = attempts_dist.get(a, 0) + 1

    avg_attempts = (
        sum(p.get("attempts_needed", 1) for p in pairs) / len(pairs)
        if pairs else 0.0
    )

    output: dict[str, Any] = {
        "metadata": {
            "seed": SEED,
            "num_samples": NUM_SAMPLES,
            "model": OLLAMA_MODEL,
            "critic_model": CRITIC_MODEL,
            "max_attempts": MAX_ATTEMPTS,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_pairs": len(pairs),
        },
        "pairs": pairs,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")

    # ── Summary ───────────────────────────────────────────────────────────
    print(f"\n{'─' * 50}")
    print(f"Generated : {len(pairs)}  |  Skipped : {skipped}")
    print(f"Difficulty breakdown:")
    for d in DIFFICULTIES:
        print(f"  {d.capitalize():<8} : {difficulty_counts[d]}")
    print(f"Attempt distribution:")
    print(f"  1 attempt  : {attempts_dist.get(1, 0)}")
    print(f"  2 attempts : {attempts_dist.get(2, 0)}")
    print(f"  3 attempts : {attempts_dist.get(3, 0)}")
    print(f"  Avg attempts needed : {avg_attempts:.2f}")
    print(f"{'─' * 50}")
    print(f"Saved → {OUTPUT_PATH}")


if __name__ == "__main__":
    asyncio.run(main())
