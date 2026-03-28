import httpx
from tenacity import retry, stop_after_attempt, wait_exponential
from backend.config import get_settings

HF_MODEL_URL = "https://router.huggingface.co/hf-inference/models/nateraw/food"
MIN_CONFIDENCE = 0.60


@retry(stop=stop_after_attempt(5), wait=wait_exponential(multiplier=1, min=2, max=15))
async def classify_food_image(image_bytes: bytes) -> dict:
    """
    Calls HF Inference API. Retries 5x for cold model starts.
    Returns structured food labels with confidence scores.
    """
    settings = get_settings()
    async with httpx.AsyncClient(timeout=45.0) as client:
        response = await client.post(
            HF_MODEL_URL,
            headers={
                "Authorization": f"Bearer {settings.hf_token}",
                "Content-Type": "application/octet-stream",
            },
            content=image_bytes,
        )
        if response.status_code != 200:
            print(f"HuggingFace API Error ({response.status_code}): {response.text}")
        response.raise_for_status()
        raw: list[dict] = response.json()

    if not raw or not isinstance(raw, list):
        return {"items": [], "low_confidence": True}

    # The HF API returns multiple items, e.g. [{"label": "pizza", "score": 0.99}, {"label": "coke", "score": 0.85}, ...]
    # Filter all items above the threshold.
    confident = [r for r in raw if r.get("score", 0) >= MIN_CONFIDENCE]
    
    if not confident:
        # Fallback: if nothing is over 60%, return the top item but mark as low confidence.
        return {
            "items": [{"name": raw[0]["label"], "confidence": round(raw[0]["score"], 3)}],
            "low_confidence": True,
        }

    return {
        "items": [
            {"name": r["label"], "confidence": round(r["score"], 3)}
            for r in confident
        ],
        "low_confidence": False,
    }
