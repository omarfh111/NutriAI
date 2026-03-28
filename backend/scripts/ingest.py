"""
One-time ingestion of MM-Food-100K into ChromaDB.
Uses sentence-transformers/all-MiniLM-L6-v2 (local, free, ~90MB).
Filters to food_prob >= 0.9, deduplicates by dish_name.
Target: ~20-25K unique documents.
"""
import json
import chromadb
from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction
from datasets import load_dataset
from backend.config import get_settings

BATCH_SIZE = 100
MIN_FOOD_PROB = 0.9
MAX_ROWS = 25_000


def build_document(row: dict) -> str:
    nutrition = row.get("nutritional_profile", {})
    if isinstance(nutrition, str):
        try: nutrition = json.loads(nutrition)
        except: nutrition = {}

    ingredients = row.get("ingredients", [])
    if isinstance(ingredients, str):
        try: ingredients = json.loads(ingredients)
        except: ingredients = []

    portions = row.get("portion_size", [])
    if isinstance(portions, str):
        try: portions = json.loads(portions)
        except: portions = []

    return (
        f"Dish: {row.get('dish_name', 'unknown')}\n"
        f"Type: {row.get('food_type', 'unknown')}\n"
        f"Cooking method: {row.get('cooking_method', 'unknown')}\n"
        f"Ingredients: {', '.join(ingredients) if isinstance(ingredients, list) else str(ingredients)}\n"
        f"Portions: {', '.join(portions) if isinstance(portions, list) else str(portions)}\n"
        f"Calories: {nutrition.get('calories_kcal', 'unknown')} kcal\n"
        f"Protein: {nutrition.get('protein_g', 'unknown')}g\n"
        f"Fat: {nutrition.get('fat_g', 'unknown')}g\n"
        f"Carbohydrates: {nutrition.get('carbohydrate_g', 'unknown')}g"
    ).strip()


def build_metadata(row: dict) -> dict:
    nutrition = row.get("nutritional_profile", {})
    if isinstance(nutrition, str):
        try: nutrition = json.loads(nutrition)
        except: nutrition = {}

    portions = row.get("portion_size", [])
    if isinstance(portions, str):
        try: portions = json.loads(portions)
        except: portions = []

    ingredients = row.get("ingredients", [])
    if isinstance(ingredients, str):
        try: ingredients = json.loads(ingredients)
        except: ingredients = []

    return {
        "dish_name": str(row.get("dish_name", "")),
        "food_type": str(row.get("food_type", "")),
        "cooking_method": str(row.get("cooking_method", "") or ""),
        "calories_kcal": float(nutrition.get("calories_kcal", 0) or 0),
        "protein_g": float(nutrition.get("protein_g", 0) or 0),
        "fat_g": float(nutrition.get("fat_g", 0) or 0),
        "carbohydrate_g": float(nutrition.get("carbohydrate_g", 0) or 0),
        "portion_size_raw": "|".join(portions) if isinstance(portions, list) else str(portions),
        "ingredients_raw": "|".join(ingredients) if isinstance(ingredients, list) else str(ingredients),
    }


def main():
    print("Loading MM-Food-100K from HuggingFace...")
    ds = load_dataset("Codatta/MM-Food-100K", split="train")
    print(f"Total rows: {len(ds)}")

    filtered = ds.filter(
        lambda r: (r["food_prob"] or 0) >= MIN_FOOD_PROB
        and r.get("dish_name") and r.get("nutritional_profile")
    )
    print(f"After filter: {len(filtered)}")

    seen: set[str] = set()
    indices = []
    for i, row in enumerate(filtered):
        name = (row.get("dish_name") or "").strip().lower()
        if name and name not in seen:
            seen.add(name)
            indices.append(i)
        if len(indices) >= MAX_ROWS:
            break

    deduped = filtered.select(indices)
    print(f"After dedup: {len(deduped)} unique dishes")

    settings = get_settings()
    emb_fn = SentenceTransformerEmbeddingFunction(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )
    client = chromadb.CloudClient(
        tenant=settings.chroma_tenant,
        database=settings.chroma_database,
        api_key=settings.chroma_api_key,
    )

    try:
        client.delete_collection("NutriAI_food")
        print("Dropped existing collection.")
    except Exception:
        pass

    collection = client.create_collection(
        name="NutriAI_food",
        embedding_function=emb_fn,
        metadata={"hnsw:space": "cosine"},
    )

    docs, metas, ids = [], [], []
    total = 0

    from tqdm import tqdm
    for i, row in enumerate(tqdm(deduped, desc="Ingesting food data", unit="doc")):
        docs.append(build_document(row))
        metas.append(build_metadata(row))
        ids.append(f"food_{i}")

        if len(docs) == BATCH_SIZE:
            collection.add(documents=docs, metadatas=metas, ids=ids)
            total += len(docs)
            docs, metas, ids = [], [], []

    if docs:
        collection.add(documents=docs, metadatas=metas, ids=ids)
        total += len(docs)

    print(f"\nDone. {total} documents ingested.")


if __name__ == "__main__":
    main()
