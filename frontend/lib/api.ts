import { v4 as uuidv4 } from 'uuid'

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export type HealthGoal = 'weight_loss' | 'muscle_gain' | 'maintenance' | 'medical' | 'general_wellness'
export type BudgetPreference = 'tight' | 'moderate' | 'flexible'
export type InputMode = 'image'

export interface ProfilePayload {
  name?: string
  age?: number
  gender?: string
  country: string
  health_goal: HealthGoal
  dietary_restrictions: string[]
  allergies: string[]
  budget_preference: BudgetPreference
  onboarding_complete: boolean
}

export interface Profile extends ProfilePayload {
  user_id: string
  created_at: string
  updated_at: string
}

export interface DetectedFood {
  name: string
  confidence: number
}

export interface Macros {
  calories_kcal: number
  protein_g: number
  fat_g: number
  carbohydrate_g: number
}

export interface Nutrition {
  total_macros: Macros
  nutrition_score: number
  nutrition_score_reasoning: string
  deficiency_flags: string[]
  healthy_swaps: string[]
  meal_history_insights: string | null
}

export interface FeaturedMeal {
  meal_name: string
  ingredients: string[]
  cooking_steps: string[]
  estimated_macros: Macros
}

export interface MealPlan {
  daily_description: string
  daily_total_cost_local: number
  featured_meal: FeaturedMeal
}

export interface MealPlans {
  pantry: MealPlan
  everyday: MealPlan
  premium: MealPlan
}

export interface AnalyzeResponse {
  log_id: string
  low_confidence: boolean
  detected_foods: DetectedFood[]
  nutrition: Nutrition
  meal_plans: MealPlans
}

export interface HistoryEntry {
  log_id: string
  detected_foods: DetectedFood[]
  nutrition_analysis: Nutrition
  logged_at: string
  input_mode: InputMode
}

// ─────────────────────────────────────────────
// User ID Management
// ─────────────────────────────────────────────

const USER_ID_KEY = 'NutriAI_user_id'

export function getUserId(): string {
  if (typeof window === 'undefined') return ''
  
  let id = localStorage.getItem(USER_ID_KEY)
  if (!id) {
    id = uuidv4()
    localStorage.setItem(USER_ID_KEY, id)
  }
  return id
}

// ─────────────────────────────────────────────
// API Configuration
// ─────────────────────────────────────────────

export const RENDER_URL = 'https://NutriAI-9c3y.onrender.com'
const BASE_URL = '/api/proxy'

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-user-id': getUserId(),
  }
}

// ─────────────────────────────────────────────
// API Functions
// ─────────────────────────────────────────────

export async function getProfile(): Promise<Profile | null> {
  const userId = getUserId()
  if (!userId) return null
  
  const res = await fetch(`${BASE_URL}/profile`, {
    method: 'GET',
    headers: getHeaders(),
  })
  
  if (res.status === 404) return null
  if (!res.ok) throw new Error(await res.text())
  
  const data = await res.json()
  return data.profile
}

export async function upsertProfile(payload: ProfilePayload): Promise<Profile> {
  const res = await fetch(`${BASE_URL}/profile`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  })
  
  if (!res.ok) throw new Error(await res.text())
  
  const data = await res.json()
  return data.profile
}

export async function getMealHistory(): Promise<HistoryEntry[]> {
  const res = await fetch(`${BASE_URL}/history`, {
    method: 'GET',
    headers: getHeaders(),
  })
  
  if (!res.ok) throw new Error(await res.text())
  
  const data = await res.json()
  return data.history
}

export async function analyzeMeal(file: File): Promise<AnalyzeResponse> {
  const form = new FormData()
  form.append('image', file)
  
  // CRITICAL: Do NOT set Content-Type header manually
  // Let the browser set it automatically with the multipart boundary
  const res = await fetch(`${BASE_URL}/analyze`, {
    method: 'POST',
    headers: {
      'x-user-id': getUserId(),
    },
    body: form,
  })
  
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}
