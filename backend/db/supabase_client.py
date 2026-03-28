from supabase import create_client, Client
from backend.config import get_settings
from functools import lru_cache


@lru_cache()
def get_supabase() -> Client:
    s = get_settings()
    return create_client(s.supabase_url, s.supabase_service_role_key)


def load_nutri_profile(user_id: str) -> dict:
    result = (
        get_supabase().table("profiles")
        .select("*").eq("id", user_id).maybe_single().execute()
    )
    return result.data or {}


def upsert_profile(user_id: str, data: dict) -> dict:
    result = (
        get_supabase().table("profiles")
        .upsert({"id": user_id, **data}).execute()
    )
    return result.data[0]


def save_meal_log(
    user_id: str,
    detected_foods,
    nutrition_analysis,
    meal_plans,
    crew_raw: str,
    image_url: str | None = None,
    input_mode: str = "image",
) -> str:
    result = (
        get_supabase().table("meal_logs").insert({
            "user_id": user_id,
            "detected_foods": detected_foods,
            "nutrition_analysis": nutrition_analysis,
            "meal_plans": meal_plans,
            "crew_raw_output": crew_raw,
            "image_url": image_url,
            "input_mode": input_mode,
        }).execute()
    )
    return result.data[0]["id"]


def get_meal_history(user_id: str, limit: int = 5) -> list:
    result = (
        get_supabase().table("meal_logs")
        .select("detected_foods, nutrition_analysis, logged_at, input_mode")
        .eq("user_id", user_id)
        .order("logged_at", desc=True)
        .limit(limit).execute()
    )
    return result.data or []
