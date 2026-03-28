import base64
import json
from openai import OpenAI
from typing import Optional
from crewai import Agent, Task, Crew, Process
from crewai.tools import BaseTool

from pydantic import BaseModel, Field

# --- Pydantic Output Schemas for Absolute Enforcement ---
class FoodDetectionItem(BaseModel):
    name: str = Field(description="Name of the detected food")
    confidence: float = Field(description="Confidence score between 0.0 and 1.0")

class FoodDetectionResult(BaseModel):
    items: list[FoodDetectionItem] = Field(description="List of detected foods")
    low_confidence: bool = Field(description="True if any detection confidence is below 0.75")


class MacroTotals(BaseModel):
    calories_kcal: float
    protein_g: float
    fat_g: float
    carbohydrate_g: float

class NutritionAnalysisResult(BaseModel):
    calories_kcal: float
    protein_g: float
    fat_g: float
    carbohydrate_g: float
    nutrition_score: int = Field(ge=1, le=10)
    nutrition_score_reasoning: str
    deficiency_flags: list[str]
    healthy_swaps: list[str] = Field(
        description="Each formatted as 'original \u2192 swap: benefit'"
    )
    meal_history_insights: Optional[str] = None


class FeaturedMeal(BaseModel):
    meal_name: str = Field(description="Name of the featured meal")
    ingredients: list[str] = Field(description="Ingredients with quantities, e.g. '200g lentils'")
    cooking_steps: list[str] = Field(description="3-5 spoken sentences for ElevenLabs narration")
    estimated_macros: MacroTotals

class MealPlanTier(BaseModel):
    daily_description: str = Field(description="One sentence describing the full day of meals")
    daily_total_cost_local: float = Field(description="Estimated total daily cost in local currency")
    featured_meal: FeaturedMeal

class FullDayMealPlanResult(BaseModel):
    pantry: MealPlanTier = Field(description="Most affordable meal plan tier")
    everyday: MealPlanTier = Field(description="Mid-range meal plan tier")
    premium: MealPlanTier = Field(description="Premium ingredients meal plan tier")

# --- Pydantic Tool Input Schemas ---
from typing import Type

class FoodClassifierSchema(BaseModel):
    dummy: str = Field(default="start", description="Command to initiate tool.")

class NutritionRetrieverSchema(BaseModel):
    foods: list[str] = Field(description="List of food names to look up, e.g. ['chicken curry']")


class DietaryGuidelinesSchema(BaseModel):
    health_goal: str = Field(description="Health goal, e.g. 'weight_loss'")
    country: str = Field(description="Country code, e.g. 'US'")
# -----------------------------------
# ----------------------------------------------------

from backend.tools.hf_classifier import classify_food_image
from backend.tools.retriever import retrieve_food_context
from backend.tools.serper_search import get_dietary_guidelines


class FoodClassifierTool(BaseTool):
    name: str = "food_classifier"
    description: str = (
        "Classifies food items from the user's uploaded meal image. "
        "Call this with any dummy string argument, e.g. 'start'."
    )
    args_schema: Type[BaseModel] = FoodClassifierSchema
    image_b64: str = Field(default="")

    def _run(self, dummy: str = "") -> str:
        if self.image_b64 == "": return '{"items": [], "low_confidence": false}'
        import asyncio
        if not self.image_b64: return '{"items": [], "low_confidence": false}'
        image_bytes = base64.b64decode(self.image_b64)
        loop = asyncio.new_event_loop()
        result = loop.run_until_complete(classify_food_image(image_bytes))
        loop.close()
        return json.dumps(result)


class NutritionRetrieverTool(BaseTool):
    name: str = "nutrition_retriever"
    description: str = (
        "Retrieves grounded nutritional data from MM-Food-100K ChromaDB corpus. "
        "Input: list of strings, e.g. [\"chicken curry\"]. "
        "ALWAYS call this before stating any nutrition value. Never invent macros."
    )
    args_schema: Type[BaseModel] = NutritionRetrieverSchema

    def _run(self, foods: list[str]) -> str:
        query_foods = [{"name": f, "confidence": 1.0} for f in foods]
        results = retrieve_food_context(query_foods)
        return json.dumps([
            {"document": r["document"], "portions": r["portions"],
             "relevance_score": r["relevance_score"]}
            for r in results
        ])




class DietaryGuidelinesTool(BaseTool):
    name: str = "dietary_guidelines_search"
    description: str = (
        "Searches current dietary guidelines for a health goal and country."
    )
    args_schema: Type[BaseModel] = DietaryGuidelinesSchema

    def _run(self, health_goal: str, country: str) -> str:
        import asyncio
        loop = asyncio.new_event_loop()
        result = loop.run_until_complete(
            get_dietary_guidelines(health_goal, country)
        )
        loop.close()
        return result


def build_NutriAI_crew(
    image_b64: Optional[str],
    user_profile: dict,
    meal_history: list,
    voice_description: Optional[str] = None,  # Phase 4: text from Whisper transcription
) -> Crew:
    """
    image_b64: base64 image string for photo input mode
    voice_description: transcribed meal description for voice input mode (Phase 4)
    At least one of these must be provided.
    """
    restrictions = ", ".join(user_profile.get("dietary_restrictions") or ["none"])
    allergies = ", ".join(user_profile.get("allergies") or ["none"])
    country = user_profile.get("country", "unknown")
    health_goal = user_profile.get("health_goal", "general_wellness")
    budget_pref = user_profile.get("budget_preference", "moderate")
    history_str = "\n".join([
        f"- {log.get('logged_at','')[:10]}: "
        f"{json.dumps(log.get('detected_foods',[]))}"
        for log in (meal_history or [])
    ]) or "No previous meal history."

    food_vision_agent = Agent(
        role="Food Vision Specialist",
        goal="Accurately identify all food items with confidence scores.",
        backstory=(
            "Expert in global food recognition. Reports only confident detections, "
            "always flags uncertain results."
        ),
        tools=[FoodClassifierTool(image_b64=image_b64 or "")],
        llm="gpt-4o-mini", verbose=True, memory=False, max_iter=1, max_retry_limit=1,
    )

    nutri_curator_agent = Agent(
        role="Clinical Nutritionist",
        goal=(
            "Produce fully corpus-grounded nutrition analysis. "
            "Every macro value must come from nutrition_retriever. Never invent values."
        ),
        backstory=(
            "Clinical nutritionist who only makes claims backed by verified databases. "
            "Always retrieves before analysing."
        ),
        tools=[NutritionRetrieverTool(), DietaryGuidelinesTool()],
        llm="gpt-4o-mini", verbose=True, memory=False, max_iter=3, max_retry_limit=2,
    )


    # Task 1 adapts based on input mode
    if voice_description:
        # Phase 4 voice input mode: skip image classifier, treat description as food list
        task1_description = (
            f"The user described their meal by voice:\n"
            f"\"{voice_description}\"\n\n"
            f"Parse this description into a structured list of food items "
            f"with estimated confidence scores based on how clearly each item "
            f"was described.\n"
            f'Return JSON array: [{{"name": "food", "confidence": 0.9}}, ...]'
        )
    else:
        # Standard image input mode
        task1_description = (
            f"Analyse the user's meal image by calling food_classifier.\n"
            f"You don't need to specify the image data; the tool already has it loaded internally.\n"
            f"Just call food_classifier('start').\n"
            f'Return JSON array: [{{"name": "food", "confidence": 0.95}}, ...]'
        )

    task1 = Task(
        description=task1_description,
        expected_output="JSON array of identified food items.",
        output_pydantic=FoodDetectionResult,
        agent=food_vision_agent,
    )

    task2 = Task(
        description=(
            f"Analyse nutrition for Task 1 foods.\n\n"
            f"USER PROFILE: goal={health_goal}, restrictions={restrictions}, "
            f"allergies={allergies}, country={country}\n\n"
            f"MEAL HISTORY:\n{history_str}\n\n"
            f"STEPS:\n"
            f"1. Call nutrition_retriever with Task 1 foods.\n"
            f"2. Call dietary_guidelines_search with health_goal=\"{health_goal}\" and country=\"{country}\".\n"
            f"3. Use ONLY retrieved corpus data for all macro values.\n"
            f"4. Compare to guidelines to identify deficiencies.\n"
            f"5. Check meal history for recurring patterns.\n"
            f"\nRespond with a single flat JSON object. Keys: calories_kcal, "
            f"protein_g, fat_g, carbohydrate_g (all floats), nutrition_score (int 1-10), "
            f"nutrition_score_reasoning (string), deficiency_flags (list of strings), "
            f"healthy_swaps (list of strings formatted as 'original \u2192 swap: benefit'), "
            f"meal_history_insights (string or null). No nested objects."
        ),
        expected_output=(
            "A flat JSON object with exactly these keys: calories_kcal, protein_g, "
            "fat_g, carbohydrate_g, nutrition_score, nutrition_score_reasoning, "
            "deficiency_flags, healthy_swaps, meal_history_insights."
        ),
        output_pydantic=NutritionAnalysisResult,
        agent=nutri_curator_agent,
        context=[task1],
    )


    return Crew(
        agents=[food_vision_agent, nutri_curator_agent],
        tasks=[task1, task2],
        process=Process.sequential,
        memory=False,
        verbose=True,
        full_output=False,
    )


def generate_meal_plan(
    nutrition: dict,
    user_profile: dict,
) -> dict:
    country = user_profile.get("country", "unknown")
    restrictions = ", ".join(user_profile.get("dietary_restrictions") or ["none"])
    allergies = ", ".join(user_profile.get("allergies") or ["none"])
    health_goal = user_profile.get("health_goal", "general_wellness")
    budget_pref = user_profile.get("budget_preference", "moderate")
    healthy_swaps = nutrition.get("healthy_swaps", [])

    prompt = f"""Create a full-day meal plan for a user in {country}.
Budget preference: {budget_pref}
Dietary restrictions: {restrictions}
Allergies: {allergies}
Health goal: {health_goal}
Recommended swaps to address: {healthy_swaps}

Use your knowledge of local grocery prices in {country}.

Return ONLY a JSON object with this exact structure:
{{
  "pantry": {{
    "daily_description": "one sentence",
    "daily_total_cost_local": 15.0,
    "featured_meal": {{
      "meal_name": "string",
      "ingredients": ["200g item", "1 cup item"],
      "cooking_steps": ["Full spoken sentence 1.", "Full spoken sentence 2.", "Full spoken sentence 3."],
      "estimated_macros": {{
        "calories_kcal": 350.0,
        "protein_g": 20.0,
        "fat_g": 12.0,
        "carbohydrate_g": 40.0
      }}
    }}
  }},
  "everyday": {{
    "daily_description": "one sentence",
    "daily_total_cost_local": 25.0,
    "featured_meal": {{
      "meal_name": "string",
      "ingredients": ["200g item", "1 cup item"],
      "cooking_steps": ["Full spoken sentence 1.", "Full spoken sentence 2.", "Full spoken sentence 3."],
      "estimated_macros": {{
        "calories_kcal": 450.0,
        "protein_g": 25.0,
        "fat_g": 15.0,
        "carbohydrate_g": 50.0
      }}
    }}
  }},
  "premium": {{
    "daily_description": "one sentence",
    "daily_total_cost_local": 50.0,
    "featured_meal": {{
      "meal_name": "string",
      "ingredients": ["200g item", "1 cup item"],
      "cooking_steps": ["Full spoken sentence 1.", "Full spoken sentence 2.", "Full spoken sentence 3."],
      "estimated_macros": {{
        "calories_kcal": 550.0,
        "protein_g": 30.0,
        "fat_g": 18.0,
        "carbohydrate_g": 60.0
      }}
    }}
  }}
}}

Return ONLY the JSON. No markdown. No explanation."""

    client = OpenAI()
    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        temperature=0.7,
        max_tokens=1500,
        response_format={"type": "json_object"},
    )
    
    return json.loads(response.choices[0].message.content)
