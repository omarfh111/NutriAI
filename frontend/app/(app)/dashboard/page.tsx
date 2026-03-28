'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { toast } from 'sonner'
import { type AnalyzeResponse, RENDER_URL } from '@/lib/api'
import { getUserId } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { 
  Upload, 
  X, 
  Camera, 
  ChevronRight, 
  AlertTriangle,
  ChevronLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Circle,
} from 'lucide-react'
import { CookingModal } from '@/components/cooking-modal'
import { NutritionGauge } from '@/components/nutrition-gauge'
import type { FeaturedMeal } from '@/lib/api'

const AGENTS = [
  { icon: '🔍', label: 'FoodVision', done: 'plate scanned' },
  { icon: '🧬', label: 'NutriCurator', done: 'nutrition analysed' },
  { icon: '👨‍🍳', label: 'BudgetChef', done: 'meal plan built' },
]

export default function DashboardPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [agentStep, setAgentStep] = useState(-1)  // index of CURRENTLY running agent
  const [results, setResults] = useState<AnalyzeResponse | null>(null)
  const [cookingMeal, setCookingMeal] = useState<FeaturedMeal | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)

  const handleFileSelect = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file')
      return
    }
    setSelectedFile(file)
    setPreview(URL.createObjectURL(file))
    setResults(null)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      const file = e.dataTransfer.files[0]
      if (file) handleFileSelect(file)
    },
    [handleFileSelect]
  )

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
  }, [])

  const clearFile = useCallback(() => {
    setSelectedFile(null)
    if (preview) URL.revokeObjectURL(preview)
    setPreview(null)
    setResults(null)
  }, [preview])

  const handleAnalyze = async () => {
    if (!selectedFile) return

    setIsAnalyzing(true)
    setAgentStep(0)

    try {
      const userId = getUserId()
      const formData = new FormData()
      formData.append('image', selectedFile)

      const response = await fetch(`${RENDER_URL}/analyze/stream`, {
        method: 'POST',
        headers: { 'x-user-id': userId },
        body: formData,
      })

      if (!response.ok || !response.body) {
        throw new Error(await response.text())
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      const read = async (): Promise<void> => {
        const { done, value } = await reader.read()
        if (done) return
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const data = JSON.parse(line.slice(6))
          if (data.type === 'agent_start') {
            setAgentStep((prev) => Math.min(prev + 1, AGENTS.length - 1))
          } else if (data.type === 'complete') {
            setResults(data)
            return
          }
        }
        return read()
      }
      await read()
    } catch (error) {
      console.error(error)
      toast.error('Analysis failed. Please try again with a clearer food photo.')
    } finally {
      setIsAnalyzing(false)
      setAgentStep(-1)
    }
  }

  return (
    <TooltipProvider>
      <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6">
        {/* Upload Zone */}
        <Card className="relative overflow-hidden">
          <CardContent className="p-6">
            {!preview ? (
              <div
                ref={dropZoneRef}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'border-2 border-dashed border-primary/50 rounded-xl p-12',
                  'flex flex-col items-center justify-center gap-4 cursor-pointer',
                  'hover:border-primary hover:bg-primary/5 transition-colors'
                )}
              >
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Camera className="h-8 w-8 text-primary" />
                </div>
                <div className="text-center">
                  <p className="text-foreground font-medium">Drop a meal photo or click to upload</p>
                  <p className="text-sm text-muted-foreground mt-1">JPEG, PNG, or WebP</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative rounded-xl overflow-hidden bg-secondary aspect-video flex items-center justify-center">
                  <img
                    src={preview}
                    alt="Meal preview"
                    className="max-h-full max-w-full object-contain"
                  />
                  <button
                    onClick={clearFile}
                    className="absolute top-3 right-3 p-2 rounded-full bg-foreground/80 text-background hover:bg-foreground transition-colors"
                  >
                    <X className="h-4 w-4" />
                    <span className="sr-only">Remove image</span>
                  </button>
                </div>
                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleAnalyze}
                  disabled={isAnalyzing}
                >
                  Analyse my meal <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            )}
            
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) handleFileSelect(file)
              }}
              className="hidden"
            />
          </CardContent>
        </Card>


        {/* Results Section */}
        {results && <ResultsSection results={results} onCook={setCookingMeal} />}

        {/* Loading Overlay */}
        {isAnalyzing && (
          <div className="fixed inset-0 bg-background/95 z-50 flex items-center justify-center">
            <div className="bg-card rounded-2xl shadow-lg p-8 max-w-sm w-full mx-4">
              <div className="flex justify-center mb-6">
                <div className="relative w-16 h-16">
                  <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
                  <div className="relative w-full h-full rounded-full bg-primary/30 flex items-center justify-center">
                    <Upload className="h-6 w-6 text-primary animate-pulse" />
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                {AGENTS.map((agent, i) => {
                  const done = i < agentStep
                  const active = i === agentStep
                  const pending = i > agentStep
                  return (
                    <div
                      key={i}
                      className={cn(
                        'flex items-center gap-3 px-4 py-3 rounded-xl transition-all',
                        active && 'bg-primary/10 border border-primary/30',
                        done && 'opacity-60',
                        pending && 'opacity-30',
                      )}
                    >
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 text-primary shrink-0" />
                      ) : active ? (
                        <Loader2 className="h-5 w-5 text-primary shrink-0 animate-spin" />
                      ) : (
                        <Circle className="h-5 w-5 text-muted-foreground shrink-0" />
                      )}
                      <div className="text-sm">
                        <span className="mr-1">{agent.icon}</span>
                        {done ? (
                          <><span className="text-muted-foreground line-through">{agent.label}</span><span className="ml-2 text-xs text-primary">✓ {agent.done}</span></>
                        ) : active ? (
                          <span className="font-medium text-foreground">{agent.label}<span className="text-muted-foreground"> — running...</span></span>
                        ) : (
                          <span className="text-muted-foreground">{agent.label}</span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground text-center mt-4">
                This usually takes 15–30 seconds
              </p>
            </div>
          </div>
        )}

        {/* Cooking Modal */}
        {cookingMeal && (
          <CookingModal meal={cookingMeal} onClose={() => setCookingMeal(null)} />
        )}
      </div>
    </TooltipProvider>
  )
}

// ─────────────────────────────────────────────
// Results Section Component
// ─────────────────────────────────────────────

interface ResultsSectionProps {
  results: AnalyzeResponse
  onCook: (meal: FeaturedMeal) => void
}

function ResultsSection({ results, onCook }: ResultsSectionProps) {
  const { detected_foods, low_confidence, nutrition, meal_plans } = results
  const macros = nutrition.total_macros

  // Targets for progress bars
  const targets = { calories: 2000, protein: 150, fat: 65, carbs: 250 }

  return (
    <div className="space-y-6">
      {/* Low Confidence Warning */}
      {low_confidence && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-warning/10 border border-warning/30">
          <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
          <p className="text-sm text-warning-foreground">
            Some items detected with low confidence. Results may vary.
          </p>
        </div>
      )}

      {/* Detected Foods */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Detected Foods</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2 overflow-x-auto pb-1">
            {detected_foods.map((food, i) => (
              <div
                key={i}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-primary/30 bg-card text-sm"
              >
                <span className="text-foreground">{food.name}</span>
                <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                  {Math.round(food.confidence * 100)}%
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Three Column Layout */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Macro Breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Nutrition Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <MacroBar label="Calories" value={macros.calories_kcal} target={targets.calories} unit="kcal" />
            <MacroBar label="Protein" value={macros.protein_g} target={targets.protein} unit="g" />
            <MacroBar label="Fat" value={macros.fat_g} target={targets.fat} unit="g" />
            <MacroBar label="Carbs" value={macros.carbohydrate_g} target={targets.carbs} unit="g" />
            <p className="text-xs text-muted-foreground italic pt-2">
              {nutrition.nutrition_score_reasoning}
            </p>
          </CardContent>
        </Card>

        {/* Score Gauge */}
        <Card className="flex flex-col items-center justify-center">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-center">Nutrition Score</CardTitle>
          </CardHeader>
          <CardContent>
            <NutritionGauge score={nutrition.nutrition_score} />
          </CardContent>
        </Card>

        {/* Insights */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recommendations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Deficiencies */}
            {nutrition.deficiency_flags.length > 0 && (
              <div>
                <p className="text-sm font-medium text-foreground mb-2">Deficiencies</p>
                <div className="flex flex-wrap gap-1">
                  {nutrition.deficiency_flags.map((flag, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-full bg-destructive/10 text-destructive text-xs"
                    >
                      {flag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Healthy Swaps */}
            {nutrition.healthy_swaps.length > 0 && (
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="swaps" className="border-none">
                  <AccordionTrigger className="text-sm font-medium py-2 hover:no-underline">
                    Healthy Swaps
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2">
                      {nutrition.healthy_swaps.map((swap, i) => (
                        <SwapItem key={i} swap={swap} />
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            )}

            {/* Meal History Insights */}
            {nutrition.meal_history_insights && (
              <div className="p-3 rounded-lg bg-chart-5/10 border border-chart-5/30">
                <p className="text-sm text-foreground">{nutrition.meal_history_insights}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>


      {/* Meal Plan Tabs */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Personalized Meal Plans</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="pantry" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pantry">Budget</TabsTrigger>
              <TabsTrigger value="everyday">Everyday</TabsTrigger>
              <TabsTrigger value="premium">Premium</TabsTrigger>
            </TabsList>
            <TabsContent value="pantry" className="mt-4">
              <MealPlanCard plan={meal_plans.pantry} onCook={onCook} />
            </TabsContent>
            <TabsContent value="everyday" className="mt-4">
              <MealPlanCard plan={meal_plans.everyday} onCook={onCook} />
            </TabsContent>
            <TabsContent value="premium" className="mt-4">
              <MealPlanCard plan={meal_plans.premium} onCook={onCook} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}

// ─────────────────────────────────────────────
// Helper Components
// ─────────────────────────────────────────────

function MacroBar({
  label,
  value,
  target,
  unit,
}: {
  label: string
  value: number
  target: number
  unit: string
}) {
  const percent = Math.min((value / target) * 100, 100)
  const isHigh = percent > 100

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-medium text-foreground">
          {Math.round(value)} / {target} {unit}
        </span>
      </div>
      <div className="h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all',
            isHigh ? 'bg-warning' : 'bg-primary'
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}

function SwapItem({ swap }: { swap: string }) {
  // Parse: "original → swap: benefit"
  const arrowIndex = swap.indexOf(' → ')
  const colonIndex = swap.lastIndexOf(': ')
  
  if (arrowIndex === -1) {
    return <p className="text-sm text-muted-foreground">{swap}</p>
  }
  
  const original = swap.slice(0, arrowIndex)
  const rest = swap.slice(arrowIndex + 3)
  const swapSuggestion = colonIndex > arrowIndex ? rest.slice(0, colonIndex - arrowIndex - 3) : rest
  const benefit = colonIndex > arrowIndex ? swap.slice(colonIndex + 2) : null

  return (
    <div className="flex items-start gap-2 text-sm">
      <span className="line-through text-destructive">{original}</span>
      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
      <div>
        <span className="text-success font-medium">{swapSuggestion}</span>
        {benefit && <span className="text-muted-foreground ml-1">({benefit})</span>}
      </div>
    </div>
  )
}

function MealPlanCard({
  plan,
  onCook,
}: {
  plan: { daily_description: string; daily_total_cost_local: number; featured_meal: FeaturedMeal }
  onCook: (meal: FeaturedMeal) => void
}) {
  const { featured_meal } = plan

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold text-foreground">{featured_meal.meal_name}</h3>
        <p className="text-sm text-muted-foreground mt-1">{plan.daily_description}</p>
        <p className="text-sm font-medium text-primary mt-2">
          ~{plan.daily_total_cost_local.toFixed(2)} TND/day
        </p>
      </div>

      <div>
        <p className="text-sm font-medium text-foreground mb-2">Ingredients</p>
        <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
          {featured_meal.ingredients.map((ing, i) => (
            <li key={i}>{ing}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="p-2 bg-secondary rounded-lg">
          <p className="text-xs text-muted-foreground">Cal</p>
          <p className="font-semibold text-foreground">{featured_meal.estimated_macros.calories_kcal}</p>
        </div>
        <div className="p-2 bg-secondary rounded-lg">
          <p className="text-xs text-muted-foreground">Protein</p>
          <p className="font-semibold text-foreground">{featured_meal.estimated_macros.protein_g}g</p>
        </div>
        <div className="p-2 bg-secondary rounded-lg">
          <p className="text-xs text-muted-foreground">Fat</p>
          <p className="font-semibold text-foreground">{featured_meal.estimated_macros.fat_g}g</p>
        </div>
        <div className="p-2 bg-secondary rounded-lg">
          <p className="text-xs text-muted-foreground">Carbs</p>
          <p className="font-semibold text-foreground">{featured_meal.estimated_macros.carbohydrate_g}g</p>
        </div>
      </div>

      <Button onClick={() => onCook(featured_meal)} className="w-full">
        Cook this <ChevronRight className="ml-2 h-4 w-4" />
      </Button>
    </div>
  )
}
