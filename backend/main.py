import warnings
warnings.filterwarnings("ignore", category=DeprecationWarning)

import os
import base64
import json
from fastapi import FastAPI, UploadFile, File, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel
from typing import Optional
import asyncio

from backend.config import get_settings

settings = get_settings()
app = FastAPI(title="NutriAI API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _get_crew_builder():
    from backend.crew.NutriAI_crew import build_NutriAI_crew, generate_meal_plan
    return build_NutriAI_crew, generate_meal_plan


def _get_db():
    from backend.db.supabase_client import (
        load_nutri_profile, upsert_profile, save_meal_log, get_meal_history,
    )
    return load_nutri_profile, upsert_profile, save_meal_log, get_meal_history


class ProfilePayload(BaseModel):
    full_name: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    country: str
    health_goal: str
    dietary_restrictions: list[str] = []
    allergies: list[str] = []
    budget_preference: str = "moderate"
    onboarding_complete: bool = True


@app.get("/health")
async def health():
    """Keep-alive endpoint. Ping every 10 min via cron-job.org."""
    return {"status": "ok"}


@app.post("/profile")
async def create_profile(payload: ProfilePayload, x_user_id: str = Header(...)):
    _, upsert, _, _ = _get_db()
    return {"profile": upsert(x_user_id, payload.model_dump())}


@app.get("/profile")
async def get_profile(x_user_id: str = Header(...)):
    load, _, _, _ = _get_db()
    profile = load(x_user_id)
    if not profile:
        raise HTTPException(404, "Profile not found")
    return {"profile": profile}


@app.get("/history")
async def meal_history(x_user_id: str = Header(...)):
    _, _, _, get_history = _get_db()
    return {"history": get_history(x_user_id, limit=10)}


@app.post("/analyze")
async def analyze_meal(
    image: UploadFile = File(...),
    x_user_id: str = Header(...),
):
    if image.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(422, "Use JPEG, PNG, or WebP.")

    image_bytes = await image.read()
    if len(image_bytes) > 10 * 1024 * 1024:
        raise HTTPException(413, "Max image size is 10MB.")

    load, _, save_log, get_history = _get_db()
    build, generate = _get_crew_builder()

    user_profile = load(x_user_id)
    if not user_profile:
        raise HTTPException(400, "Complete onboarding before analysing a meal.")

    meal_history = get_history(x_user_id, limit=5)
    image_b64 = base64.b64encode(image_bytes).decode()

    from fastapi.concurrency import run_in_threadpool

    crew = build(image_b64, user_profile, meal_history)
    result = await run_in_threadpool(crew.kickoff)

    def extract_pydantic(task_output) -> dict:
        if hasattr(task_output, "pydantic") and task_output.pydantic:
            return task_output.pydantic.model_dump()
        # Fallback just in case Pydantic enforcement was bypassed
        try:
            import re
            clean = re.sub(r"^```(?:json)?\s*", "", task_output.raw.strip())
            clean = re.sub(r"\s*```$", "", clean)
            return json.loads(clean)
        except: 
            return {}

    detected_foods_data = extract_pydantic(result.tasks_output[0])
    detected_foods = detected_foods_data.get("items", [])
    low_confidence = detected_foods_data.get("low_confidence", False)

    nutrition_raw = extract_pydantic(result.tasks_output[1])
    nutrition = {
        "total_macros": {
            "calories_kcal": nutrition_raw.get("calories_kcal", 0),
            "protein_g": nutrition_raw.get("protein_g", 0),
            "fat_g": nutrition_raw.get("fat_g", 0),
            "carbohydrate_g": nutrition_raw.get("carbohydrate_g", 0),
        },
        "nutrition_score": nutrition_raw.get("nutrition_score", 0),
        "nutrition_score_reasoning": nutrition_raw.get("nutrition_score_reasoning", ""),
        "deficiency_flags": nutrition_raw.get("deficiency_flags", []),
        "healthy_swaps": nutrition_raw.get("healthy_swaps", []),
        "meal_history_insights": nutrition_raw.get("meal_history_insights"),
    }
    # Direct OpenAI call for meal plan (fast, no CrewAI loop)
    meal_plans = generate(nutrition, user_profile)

    log_id = save_log(
        user_id=x_user_id,
        detected_foods=detected_foods,
        nutrition_analysis=nutrition,
        meal_plans=meal_plans,
        crew_raw=result.raw,
        input_mode="image",
    )

    return {
        "log_id": log_id,
        "low_confidence": low_confidence,
        "detected_foods": detected_foods,
        "nutrition": nutrition,
        "meal_plans": meal_plans,
    }


@app.post("/analyze/stream")
async def analyze_meal_stream(
    image: UploadFile = File(...),
    x_user_id: str = Header(...),
):
    if image.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(422, "Use JPEG, PNG, or WebP.")

    image_bytes = await image.read()
    load, _, save_log, get_history = _get_db()
    build, generate = _get_crew_builder()

    user_profile = load(x_user_id)
    if not user_profile:
        raise HTTPException(400, "Complete onboarding first.")

    meal_history = get_history(x_user_id, limit=5)
    image_b64 = base64.b64encode(image_bytes).decode()

    async def event_stream():
        events = [
            ("agent_start", "🔍 Agent 1 — FoodVision scanning your plate..."),
            ("agent_start", "🧬 Agent 2 — NutriCurator retrieving from corpus..."),
        ]
        import concurrent.futures
        crew = build(image_b64, user_profile, meal_history)
        executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        loop = asyncio.get_event_loop()
        future = loop.run_in_executor(executor, crew.kickoff)

        event_index = 0
        while not future.done():
            if event_index < len(events):
                event_type, message = events[event_index]
                yield f"data: {json.dumps({'type': event_type, 'message': message})}\n\n"
                event_index += 1
            await asyncio.sleep(12)

        result = await future

        def extract(task_output):
            if hasattr(task_output, "pydantic") and task_output.pydantic:
                return task_output.pydantic.model_dump()
            try:
                import re
                clean = re.sub(r"^```(?:json)?\s*", "", task_output.raw.strip())
                clean = re.sub(r"\s*```$", "", clean)
                return json.loads(clean)
            except Exception:
                return {}

        detected_foods_data = extract(result.tasks_output[0])
        detected_foods = detected_foods_data.get("items", [])
        low_confidence = detected_foods_data.get("low_confidence", False)

        nutrition_raw = extract(result.tasks_output[1])
        nutrition = {
            "total_macros": {
                "calories_kcal": nutrition_raw.get("calories_kcal", 0),
                "protein_g": nutrition_raw.get("protein_g", 0),
                "fat_g": nutrition_raw.get("fat_g", 0),
                "carbohydrate_g": nutrition_raw.get("carbohydrate_g", 0),
            },
            "nutrition_score": nutrition_raw.get("nutrition_score", 0),
            "nutrition_score_reasoning": nutrition_raw.get("nutrition_score_reasoning", ""),
            "deficiency_flags": nutrition_raw.get("deficiency_flags", []),
            "healthy_swaps": nutrition_raw.get("healthy_swaps", []),
            "meal_history_insights": nutrition_raw.get("meal_history_insights"),
        }
        # Manual event for BudgetChef
        yield f"data: {json.dumps({'type': 'agent_start', 'message': '👨‍🍳 Agent 3 — BudgetChef — building your meal plan...'})}\n\n"
        meal_plans = generate(nutrition, user_profile)

        log_id = save_log(
            user_id=x_user_id,
            detected_foods=detected_foods,
            nutrition_analysis=nutrition,
            meal_plans=meal_plans,
            crew_raw=result.raw,
            input_mode="image",
        )

        final_payload = {
            "type": "complete",
            "log_id": log_id,
            "low_confidence": low_confidence,
            "detected_foods": detected_foods,
            "nutrition": nutrition,
            "meal_plans": meal_plans,
        }
        yield f"data: {json.dumps(final_payload)}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
