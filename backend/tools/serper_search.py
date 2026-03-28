import httpx
from backend.config import get_settings

SERPER_URL = "https://google.serper.dev/search"


async def serper_search(query: str, num: int = 5) -> str:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=15.0) as client:
        response = await client.post(
            SERPER_URL,
            headers={
                "X-API-KEY": settings.serper_api_key,
                "Content-Type": "application/json",
            },
            json={"q": query, "num": num},
        )
        response.raise_for_status()
        data = response.json()

    snippets = [
        r.get("snippet", "") for r in data.get("organic", []) if r.get("snippet")
    ]
    return " | ".join(snippets) if snippets else "No results found."


async def get_grocery_prices(ingredients: list[str], country: str) -> str:
    return await serper_search(
        f"average supermarket price per kg {', '.join(ingredients[:6])} in {country} 2025"
    )


async def get_dietary_guidelines(health_goal: str, country: str) -> str:
    return await serper_search(
        f"recommended daily intake nutrition guidelines for {health_goal} {country} 2025"
    )
