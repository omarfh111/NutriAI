# NutriAI

"Upload a meal photo. Watch three AI agents work in real time. Get RAG-grounded nutrition analysis and local meal plans in under 60 seconds."

![Python 3.12](https://img.shields.io/badge/Python-3.12-blue) ![FastAPI](https://img.shields.io/badge/FastAPI-005571?logo=fastapi) ![CrewAI](https://img.shields.io/badge/CrewAI_0.95-orange) ![ChromaDB Cloud](https://img.shields.io/badge/ChromaDB-Cloud-green) ![ElevenLabs](https://img.shields.io/badge/ElevenLabs-black) ![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?logo=supabase&logoColor=white) ![MidNight Hackers 2026](https://img.shields.io/badge/MidNight_Hackers-2026-purple)

[![API Docs](https://img.shields.io/badge/API_Docs-Live-brightgreen)](https://NutriAI-9c3y.onrender.com/docs)

## Why NutriAI is different

**RAG-grounded, not hallucinated.** Every macro value originates from a verified corpus of 18,601 real dishes — not LLM guesswork. Retrieval quality was measured before deployment: context relevance 0.780, faithfulness 0.771, evaluated by GPT-4o-mini on 51 synthetic QA pairs generated with a generate-critique-refine methodology.

**You watch the agents think.** Server-Sent Events stream each agent's progress live to the UI — FoodVision scanning the plate, NutriCurator retrieving from the corpus, BudgetChef building the meal plan. No black box. No silent spinner. Full transparency.

**Prices in your currency.** Meal plans show real local grocery costs fetched by Serper at runtime. A user in Tunisia sees 15 TND, not $8 USD assumptions built for one market.

**Memory that actually works.** NutriProfile persists in Supabase across every session. The second analysis knows about the first. Recurring deficiencies get flagged. Meal patterns get surfaced.

## Architecture

```text
User Input (photo or voice)
         │
         ▼
┌─────────────────────────────┐
│  Agent 1 — FoodVision       │  HuggingFace Ateeqq/food-analysis
│  Identifies food items      │  → structured labels + confidence scores
└──────────────┬──────────────┘
               │  SSE progress event →  "🔍 FoodVision scanning..."
               ▼
┌─────────────────────────────┐
│  Agent 2 — NutriCurator    │  RAG: ChromaDB Cloud ← MM-Food-100K
│  Nutrition analysis         │  Serper: dietary guidelines lookup
│  Deficiency flags + swaps   │  GPT-4o-mini grounded on corpus docs
└──────────────┬──────────────┘
               │  SSE progress event →  "🧬 NutriCurator retrieving..."
               ▼
┌─────────────────────────────┐
│  Agent 3 — BudgetChef      │  GPT-4o-mini
│  3-tier meal plan           │  Local grocery prices via Serper
│  pantry / everyday / premium│  Cooking steps for ElevenLabs voice
└──────────────┬──────────────┘
               │  SSE progress event →  "👨‍🍳 BudgetChef planning..."
               ▼
┌─────────────────────────────┐
│  NutriProfile (Supabase)   │  Persistent memory across sessions
│  Goals · restrictions ·    │  Injected into every crew run
│  meal history · patterns   │
└─────────────────────────────┘
               │
               ▼
┌─────────────────────────────┐
│  ElevenLabs Voice Layer    │  Phase 4
│  Conversational coach      │  Rachel voice · eleven_turbo_v2
│  Daily personalized brief  │  Whisper STT for voice input
└─────────────────────────────┘
```

### Agent flow
```mermaid
flowchart TD
    A([User Input\nphoto or voice]) --> B

    B["🔍 Agent 1 — FoodVision\nHuggingFace Ateeqq/food-analysis"]
    B -->|SSE: FoodVision scanning...| C

    C["🧬 Agent 2 — NutriCurator\nRAG · ChromaDB Cloud · GPT-4o-mini"]
    C -->|SSE: NutriCurator retrieving...| D

    D["👨‍🍳 Agent 3 — BudgetChef\nLocal prices · GPT-4o-mini"]
    D -->|SSE: BudgetChef planning...| E

    E["💾 NutriProfile\nSupabase — persistent memory"]
    E --> F

    F["🎙️ ElevenLabs Voice Layer\nPhase 4 — Rachel · eleven_turbo_v2"]

    style B fill:#dcfce7,stroke:#22c55e,color:#166534
    style C fill:#dcfce7,stroke:#22c55e,color:#166534
    style D fill:#dcfce7,stroke:#22c55e,color:#166534
    style E fill:#dbeafe,stroke:#3b82f6,color:#1e40af
    style F fill:#fef9c3,stroke:#eab308,color:#854d0e
```

### The eval pipeline that proves it works
```text
60 corpus samples
      │
      ▼  gpt-oss:120b-cloud (Ollama) — generator + critic
Generate QA pair → critic scores on 4 axes:
  NATURAL · NAMED · GROUNDED · DIFFICULTY
Reject failures → refine with feedback (max 3 attempts)
      │
      ▼  GPT-4o-mini judge
Score context_relevance (0-1) + faithfulness (0-1)
      │
      ▼
51 high-quality pairs
avg attempts: 1.90  │  9 rejected
context relevance: 0.780 ✓  │  faithfulness: 0.771 ✓
```

## Tech Stack

| Layer | Technology |
|---|---|
| Backend framework | FastAPI 0.115, Python 3.12 |
| Agent orchestration | CrewAI 0.95 — sequential process |
| Vector database | ChromaDB Cloud — hosted, no file size limits |
| Embeddings | sentence-transformers/all-MiniLM-L6-v2 — identical model at ingest and query |
| RAG corpus | MM-Food-100K — 18,601 unique dishes after filter + dedup |
| Food classification | HuggingFace Ateeqq/food-analysis |
| LLMs | GPT-4o-mini (all agents) |
| Agent streaming | Server-Sent Events — real-time agent progress to frontend |
| Voice TTS | ElevenLabs eleven_turbo_v2 · Rachel voice |
| Voice STT | OpenAI Whisper whisper-1 |
| Web search | Serper API — live grocery prices + dietary guidelines |
| Persistent memory | Supabase PostgreSQL — profiles + meal logs |
| Frontend | Next.js 16 · TypeScript · Tailwind CSS |
| Deployment | Render (backend) · Vercel (frontend) |

## Live Backend

- ⚡ API: https://NutriAI-9c3y.onrender.com
- 📖 Interactive docs: https://NutriAI-9c3y.onrender.com/docs

> Backend runs on Render free tier. First request after inactivity takes 30-60s while the server wakes. Subsequent requests are fast. A cron-job.org ping runs every 10 minutes to keep the server warm.

## RAG Evaluation

The retrieval pipeline was evaluated offline before deployment using a generate-critique-refine methodology. A gpt-oss:120b-cloud (Ollama) generated synthetic QA pairs from corpus samples, with a critic pass rejecting vague or SQL-style questions. GPT-4o-mini then judged each retrieved context for relevance and faithfulness.

| Metric | Score | Target |
|---|---|---|
| Avg context relevance | 0.780 | > 0.70 |
| Avg faithfulness | 0.771 | > 0.70 |
| Easy questions (N=23) | 0.91 / 0.91 | — |
| Hard questions (N=26) | 0.70 / 0.70 | — |
| Verdict | PASSED ✓ | — |

Full results in docs/eval_results.json.

## What we measured

| What | How | Result |
|---|---|---|
| RAG retrieval quality | GPT-4o-mini judge on 51 QA pairs | Relevance 0.780 · Faithfulness 0.771 |
| QA pair quality | gpt-oss:120b-cloud generate→critique→refine | 1.90 avg attempts · 9 rejected |
| Embedding consistency | all-MiniLM-L6-v2 at both ingest and query | Zero vocabulary mismatch |
| Food detection confidence | HuggingFace Ateeqq/food-analysis | 0.98 on test images |
| End-to-end pipeline latency | Render free tier · full CrewAI run | 30-60 seconds |
| Corpus size after filtering | MM-Food-100K, food_prob ≥ 0.9, deduped | 18,601 unique dishes |

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | Keep-alive ping (Render free tier) |
| POST | /profile | Create or update NutriProfile |
| GET | /profile | Load user profile |
| GET | /history | Last 10 meal logs |
| POST | /analyze | Full pipeline — image input |
| POST | /analyze/stream | SSE stream — real-time agent progress |
| POST | /analyze/voice | Full pipeline — voice input (Phase 4) |
| POST | /voice/coach | Conversational voice coach (Phase 4) |
| GET | /voice/briefing | Personalized daily audio briefing (Phase 4) |

## Project Structure

```text
NutriAI/
├── backend/
│   ├── crew/
│   │   └── NutriAI_crew.py    # CrewAI 3-agent sequential pipeline
│   ├── db/
│   │   └── supabase_client.py   # Supabase read/write helpers
│   ├── scripts/
│   │   ├── ingest.py            # One-time ChromaDB Cloud ingestion
│   │   ├── generate_eval_set.py # generate→critique→refine QA pipeline
│   │   ├── eval_rag.py          # RAG evaluation — GPT-4o-mini judge
│   │   ├── eval_test_set.json   # 51 QA pairs (seed=42)
│   │   └── eval_results.json    # relevance: 0.780, faithfulness: 0.771
│   ├── tools/
│   │   ├── hf_classifier.py     # HuggingFace food classification
│   │   ├── retriever.py         # ChromaDB Cloud retrieval
│   │   ├── serper_search.py     # Live grocery prices + dietary guidelines
│   │   └── elevenlabs_tts.py    # ElevenLabs TTS (Phase 4)
│   ├── config.py                # Pydantic settings with lru_cache
│   ├── main.py                  # FastAPI app — all endpoints + SSE stream
│   └── requirements.txt
├── frontend/                    # Next.js 16 · TypeScript · Tailwind
├── docs/
│   ├── eval_results.json        # Eval results copy
│   └── EVAL.md                  # Eval methodology documentation
├── render.yaml                  # Render deployment config
└── README.md
```

## Local Setup

### Prerequisites
- Python 3.12
- Node.js 18+
- API keys: OpenAI, HuggingFace, Serper, ElevenLabs, Supabase, ChromaDB Cloud (tenant + API key)

### Backend
```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Mac/Linux
pip install -r requirements.txt
cp .env.example .env
# Fill in all keys in .env

# One-time corpus ingestion to ChromaDB Cloud (~20 min, 18K documents)
python -m backend.scripts.ingest

# Start server
uvicorn backend.main:app --reload
```

### Verify RAG retrieval
```bash
python -c "from backend.tools.retriever import retrieve_food_context; import json; print(json.dumps(retrieve_food_context([{'name': 'grilled chicken'}])[0], indent=2))"
```

### Run offline RAG eval
```bash
python -m backend.scripts.eval_rag
```

### Frontend
```bash
cd frontend
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_API_BASE_URL to your Render URL
npm run dev
```

## Deployment

### Backend — Render
1. Push repo to GitHub
2. Create Web Service on render.com, point at repo root
3. Set build command: `pip install -r backend/requirements.txt`
4. Set start command: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
5. Add all environment variables from `.env.example` in Render dashboard
6. Set `PYTHON_VERSION = 3.12.0` in environment variables
7. Set up cron-job.org to GET /health every 10 minutes

### Frontend — Vercel
1. Import repo to Vercel, set root directory to `frontend`
2. Add environment variable: `NEXT_PUBLIC_API_BASE_URL` = your Render URL
3. Deploy

## Hackathon

MidNight Hackers 2026 · Organized by The Institution of Engineers (IEI)
Sponsors: ElevenLabs · NordVPN · IEI
Prize pool: $5,250

## License

MIT
