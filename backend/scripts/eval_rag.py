"""
eval_rag.py
───────────
Evaluates NutriAI RAG retrieval quality against a pre-generated QA test set.
Uses GPT-4o-mini as judge for context_relevance and faithfulness.

Prerequisites:
    python -m backend.scripts.generate_eval_set

Run with:
    python -m backend.scripts.eval_rag
"""

import warnings
warnings.filterwarnings("ignore")

import asyncio
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from openai import AsyncOpenAI
from tqdm import tqdm

from backend.config import get_settings
from backend.tools.retriever import retrieve_food_context, get_collection

# ── Constants ────────────────────────────────────────────────────────────────
JUDGE_MODEL: str = "gpt-4o-mini"
TEST_SET_PATH: Path = Path(__file__).parent / "eval_test_set.json"
RESULTS_PATH: Path = Path(__file__).parent / "eval_results.json"
RELEVANCE_TARGET: float = 0.70
FAITHFULNESS_TARGET: float = 0.70
DIFFICULTIES: tuple[str, ...] = ("easy", "medium", "hard")

# ── Helpers ──────────────────────────────────────────────────────────────────

def _strip_fences(text: str) -> str:
    """Strip markdown code fences (```json ... ```) from a model response."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _build_judge_prompt(question: str, context_docs: list[str], expected_answer: str) -> str:
    """Build the GPT-4o-mini judge prompt for a single QA pair."""
    context_block = "\n---\n".join(context_docs[:3]) if context_docs else "(no context retrieved)"
    return (
        f"You are an expert RAG evaluator.\n\n"
        f"Question: {question}\n\n"
        f"Retrieved context:\n{context_block}\n\n"
        f"Expected answer: {expected_answer}\n\n"
        "Score the retrieval on two axes (0.0 to 1.0, two decimal places):\n"
        "  context_relevance : does the retrieved context contain information "
        "needed to answer the question?\n"
        "  faithfulness      : can the expected answer be derived solely from "
        "the retrieved context?\n\n"
        "Respond with a single JSON object (no markdown, no extra text):\n"
        '{"context_relevance": 0.00, "faithfulness": 0.00, "reasoning": "..."}'
    )


def _load_test_set() -> list[dict[str, Any]]:
    """Load the pre-generated QA test set from disk."""
    if not TEST_SET_PATH.exists():
        print(
            f"ERROR: Test set not found at {TEST_SET_PATH}.\n"
            "Run: python -m backend.scripts.generate_eval_set first."
        )
        sys.exit(1)

    data = json.loads(TEST_SET_PATH.read_text(encoding="utf-8"))
    pairs = data.get("pairs", [])
    if not pairs:
        print("ERROR: Test set is empty. Re-run generate_eval_set.")
        sys.exit(1)

    return pairs


# ── Core functions ────────────────────────────────────────────────────────────

async def judge_pair(
    client: AsyncOpenAI,
    qa: dict[str, Any],
) -> dict[str, Any]:
    """
    Retrieve context for a QA pair and ask GPT-4o-mini to judge relevance
    and faithfulness.

    Returns a result dict with id, question, difficulty, scores, reasoning,
    and status ("ok" | "error").
    """
    try:
        # Retrieve directly from ChromaDB — no pipeline wrapper
        collection = get_collection()
        results = collection.query(
            query_texts=[qa["question"]],
            n_results=3,
            include=["documents"],
        )
        docs: list[str] = results["documents"][0] if results["documents"] else []
        context_docs: list[str] = docs

        # Judge
        res = await client.chat.completions.create(
            model=JUDGE_MODEL,
            messages=[
                {
                    "role": "user",
                    "content": _build_judge_prompt(
                        qa["question"], context_docs, qa["answer"]
                    ),
                }
            ],
            temperature=0.0,
        )
        raw = res.choices[0].message.content or ""
        scores: dict[str, Any] = json.loads(_strip_fences(raw))

        return {
            "id": qa["id"],
            "question": qa["question"],
            "difficulty": qa.get("difficulty", "medium"),
            "context_relevance": float(scores.get("context_relevance", 0.0)),
            "faithfulness": float(scores.get("faithfulness", 0.0)),
            "reasoning": str(scores.get("reasoning", "")),
            "status": "ok",
        }

    except Exception as exc:
        print(f"\n⚠  [{qa['id']}] Judge error — recording as 0.0. ({exc})")
        return {
            "id": qa["id"],
            "question": qa["question"],
            "difficulty": qa.get("difficulty", "medium"),
            "context_relevance": 0.0,
            "faithfulness": 0.0,
            "reasoning": f"ERROR: {exc}",
            "status": "error",
        }


def _build_summary(results: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute aggregate metrics from per-pair results."""
    all_rel = [r["context_relevance"] for r in results]
    all_faith = [r["faithfulness"] for r in results]

    avg_rel = sum(all_rel) / len(all_rel) if all_rel else 0.0
    avg_faith = sum(all_faith) / len(all_faith) if all_faith else 0.0
    errors = sum(1 for r in results if r["status"] == "error")

    by_difficulty: dict[str, Any] = {}
    for diff in DIFFICULTIES:
        subset = [r for r in results if r["difficulty"] == diff]
        if subset:
            by_difficulty[diff] = {
                "avg_relevance": round(
                    sum(r["context_relevance"] for r in subset) / len(subset), 4
                ),
                "avg_faithfulness": round(
                    sum(r["faithfulness"] for r in subset) / len(subset), 4
                ),
                "count": len(subset),
            }
        else:
            by_difficulty[diff] = {"avg_relevance": 0.0, "avg_faithfulness": 0.0, "count": 0}

    passed = avg_rel >= RELEVANCE_TARGET and avg_faith >= FAITHFULNESS_TARGET

    return {
        "avg_context_relevance": round(avg_rel, 4),
        "avg_faithfulness": round(avg_faith, 4),
        "by_difficulty": by_difficulty,
        "passed": passed,
    }


def _print_report(
    summary: dict[str, Any],
    total: int,
    errors: int,
) -> None:
    """Print a formatted evaluation report to stdout."""
    W = 50
    sep_heavy = "═" * W
    sep_light = "─" * W

    avg_rel = summary["avg_context_relevance"]
    avg_faith = summary["avg_faithfulness"]
    passed = summary["passed"]
    by_diff = summary["by_difficulty"]

    verdict = "PASSED ✓" if passed else "FAILED ✗  — review build_document()"

    print(f"\n{sep_heavy}")
    print("NutriAI RAG EVAL RESULTS")
    print(sep_heavy)
    print(f"Pairs evaluated : {total}  (errors: {errors})")
    print(sep_light)
    print(f"Avg context relevance : {avg_rel:.3f}  (target > {RELEVANCE_TARGET:.2f})")
    print(f"Avg faithfulness      : {avg_faith:.3f}  (target > {FAITHFULNESS_TARGET:.2f})")
    print(sep_light)
    print("By difficulty:")
    for diff in DIFFICULTIES:
        d = by_diff.get(diff, {})
        n = d.get("count", 0)
        r = d.get("avg_relevance", 0.0)
        f = d.get("avg_faithfulness", 0.0)
        label = f"{diff.capitalize():<6} (N={n:>2})"
        print(f"  {label} — relevance: {r:.2f}  faithfulness: {f:.2f}")
    print(sep_light)
    print(f"VERDICT: {verdict}")
    print(sep_heavy)
    print(f"Full results saved to {RESULTS_PATH}\n")


async def main() -> None:
    """Entry point: load test set, judge all pairs, save and report results."""
    settings = get_settings()
    client = AsyncOpenAI(api_key=settings.openai_api_key)

    pairs = _load_test_set()
    print(f"Loaded {len(pairs)} QA pairs from {TEST_SET_PATH}\n")

    results: list[dict[str, Any]] = []

    with tqdm(total=len(pairs), desc="Evaluating pairs", unit="pair") as outer:
        for qa in pairs:
            result = await judge_pair(client, qa)
            results.append(result)
            outer.update(1)

    # ── Build summary & save ──────────────────────────────────────────────
    summary = _build_summary(results)
    errors = sum(1 for r in results if r["status"] == "error")

    output: dict[str, Any] = {
        "metadata": {
            "evaluated_at": datetime.now(timezone.utc).isoformat(),
            "judge_model": JUDGE_MODEL,
            "total_pairs": len(results),
            "errors": errors,
        },
        "summary": summary,
        "pairs": results,
    }

    RESULTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False), encoding="utf-8")

    _print_report(summary, total=len(results), errors=errors)


if __name__ == "__main__":
    asyncio.run(main())
