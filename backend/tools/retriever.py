import json
from functools import lru_cache
import chromadb
from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction
from backend.config import get_settings

MAX_DISTANCE = 1.2
TOP_K_PER_FOOD = 3
MAX_TOTAL_RESULTS = 8


@lru_cache()
def get_collection():
    settings = get_settings()
    emb_fn = SentenceTransformerEmbeddingFunction(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )
    client = chromadb.CloudClient(
        tenant=settings.chroma_tenant,
        database=settings.chroma_database,
        api_key=settings.chroma_api_key,
    )
    return client.get_collection(
        name="NutriAI_food",
        embedding_function=emb_fn
    )


def retrieve_food_context(foods: list[dict]) -> list[dict]:
    """
    Queries ChromaDB once per food item.
    Portions come from corpus metadata — never LLM-generated.
    Merges, deduplicates by dish_name, sorts by relevance score.
    """
    collection = get_collection()
    all_results: list[dict] = []
    seen_dishes: set[str] = set()

    for food in foods:
        query = (
            f"{food.get('name', '')} "
            f"nutritional information ingredients portion size"
        )
        results = collection.query(
            query_texts=[query],
            n_results=TOP_K_PER_FOOD,
            include=["documents", "metadatas", "distances"],
        )

        for doc, meta, dist in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            dish = meta.get("dish_name", "").strip().lower()
            if dish and dish not in seen_dishes and dist < MAX_DISTANCE:
                seen_dishes.add(dish)
                portions_raw = meta.get("portion_size_raw", "")
                portions = []
                for p in portions_raw.split("|"):
                    if p.strip() and ":" in p:
                        item, weight = p.split(":", 1)
                        digits = "".join(filter(str.isdigit, weight))
                        portions.append({
                            "item": item.strip(),
                            "grams": int(digits) if digits else 0,
                        })
                all_results.append({
                    "document": doc,
                    "metadata": meta,
                    "portions": portions,
                    "relevance_score": round(1 - dist, 4),
                })

    all_results.sort(key=lambda x: x["relevance_score"], reverse=True)
    return all_results[:MAX_TOTAL_RESULTS]
