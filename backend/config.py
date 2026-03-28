from pydantic_settings import BaseSettings
from functools import lru_cache
from pathlib import Path

import os
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

class Settings(BaseSettings):
    openai_api_key: str
    hf_token: str
    serper_api_key: str
    elevenlabs_api_key: str
    supabase_url: str
    supabase_anon_key: str
    supabase_service_role_key: str
    chroma_api_key: str
    chroma_tenant: str
    chroma_database: str = "NutriAI"

    model_config = {
        "env_file": str(BASE_DIR / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore"
    }


@lru_cache()
def get_settings() -> Settings:
    return Settings()
