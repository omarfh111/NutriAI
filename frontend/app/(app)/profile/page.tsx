'use client'

import { useState, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getProfile, upsertProfile, type HealthGoal, type BudgetPreference } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { COUNTRIES } from '@/lib/countries'
import { Save } from 'lucide-react'

const HEALTH_GOALS: { value: HealthGoal; icon: string; title: string }[] = [
  { value: 'weight_loss', icon: '🏃', title: 'Weight Loss' },
  { value: 'muscle_gain', icon: '💪', title: 'Muscle Gain' },
  { value: 'maintenance', icon: '⚖️', title: 'Maintenance' },
  { value: 'medical', icon: '🏥', title: 'Medical' },
  { value: 'general_wellness', icon: '🌿', title: 'Wellness' },
]

const DIETARY_OPTIONS = ['Vegan', 'Vegetarian', 'Halal', 'Kosher', 'Gluten-free', 'Dairy-free', 'None']
const ALLERGY_OPTIONS = ['Nuts', 'Dairy', 'Gluten', 'Shellfish', 'Eggs', 'Soy', 'None']

const BUDGET_OPTIONS: { value: BudgetPreference; icon: string; title: string; description: string }[] = [
  { value: 'tight', icon: '💰', title: 'Tight', description: 'Under $3/meal' },
  { value: 'moderate', icon: '🛒', title: 'Everyday', description: '$5-8/meal' },
  { value: 'flexible', icon: '⭐', title: 'Premium', description: '$12+/meal' },
]

export default function ProfilePage() {
  const queryClient = useQueryClient()
  
  const { data: profile, isLoading, error } = useQuery({
    queryKey: ['profile'],
    queryFn: getProfile,
  })

  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [country, setCountry] = useState('')
  const [healthGoal, setHealthGoal] = useState<HealthGoal>('general_wellness')
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>([])
  const [allergies, setAllergies] = useState<string[]>([])
  const [budgetPreference, setBudgetPreference] = useState<BudgetPreference>('moderate')
  const [isSaving, setIsSaving] = useState(false)

  // Populate form when profile loads
  useEffect(() => {
    if (profile) {
      setName(profile.name || '')
      setAge(profile.age?.toString() || '')
      setGender(profile.gender || '')
      setCountry(profile.country || '')
      setHealthGoal(profile.health_goal)
      setDietaryRestrictions(profile.dietary_restrictions.length > 0 ? profile.dietary_restrictions : ['None'])
      setAllergies(profile.allergies.length > 0 ? profile.allergies : ['None'])
      setBudgetPreference(profile.budget_preference)
    }
  }, [profile])

  const togglePill = (value: string, list: string[], setList: (v: string[]) => void) => {
    if (value === 'None') {
      setList(['None'])
    } else {
      const filtered = list.filter((v) => v !== 'None')
      if (filtered.includes(value)) {
        setList(filtered.filter((v) => v !== value))
      } else {
        setList([...filtered, value])
      }
    }
  }

  const handleSave = async () => {
    if (!country) {
      toast.error('Country is required')
      return
    }

    setIsSaving(true)
    try {
      await upsertProfile({
        name: name || undefined,
        age: age ? parseInt(age, 10) : undefined,
        gender: gender || undefined,
        country,
        health_goal: healthGoal,
        dietary_restrictions: dietaryRestrictions.filter((d) => d !== 'None'),
        allergies: allergies.filter((a) => a !== 'None'),
        budget_preference: budgetPreference,
        onboarding_complete: true,
      })
      
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      toast.success('Profile updated')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save profile. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto p-4 md:p-6 space-y-6">
        <h1 className="text-2xl font-semibold text-foreground mb-6">Profile</h1>
        <Card>
          <CardContent className="p-6 space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-2xl mx-auto p-4 md:p-6">
        <h1 className="text-2xl font-semibold text-foreground mb-6">Profile</h1>
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-destructive">Failed to load profile. Please try again.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-4 md:p-6 space-y-6">
      <h1 className="text-2xl font-semibold text-foreground">Profile</h1>

      {/* Personal Info */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Personal Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="age">Age</Label>
              <Input
                id="age"
                type="number"
                placeholder="Enter your age"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                min={1}
                max={120}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="gender">Gender</Label>
              <Select value={gender} onValueChange={setGender}>
                <SelectTrigger>
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                  <SelectItem value="prefer_not_to_say">Prefer not to say</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country *</Label>
              <Select value={country} onValueChange={setCountry}>
                <SelectTrigger>
                  <SelectValue placeholder="Select your country" />
                </SelectTrigger>
                <SelectContent className="max-h-60">
                  {COUNTRIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Health Goal */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Health Goal</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {HEALTH_GOALS.map((goal) => (
              <button
                key={goal.value}
                onClick={() => setHealthGoal(goal.value)}
                className={cn(
                  'p-3 rounded-xl border-2 text-center transition-all duration-200',
                  'hover:border-primary/50',
                  healthGoal === goal.value
                    ? 'border-primary bg-primary/5'
                    : 'border-secondary bg-card'
                )}
              >
                <span className="text-xl">{goal.icon}</span>
                <p className="text-xs font-medium text-foreground mt-1">{goal.title}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Dietary Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Dietary Preferences</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Dietary restrictions</Label>
            <div className="flex flex-wrap gap-2">
              {DIETARY_OPTIONS.map((option) => (
                <button
                  key={option}
                  onClick={() => togglePill(option, dietaryRestrictions, setDietaryRestrictions)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-sm font-medium transition-all',
                    dietaryRestrictions.includes(option)
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Allergies</Label>
            <div className="flex flex-wrap gap-2">
              {ALLERGY_OPTIONS.map((option) => (
                <button
                  key={option}
                  onClick={() => togglePill(option, allergies, setAllergies)}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-sm font-medium transition-all',
                    allergies.includes(option)
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                  )}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Budget */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Budget Preference</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-3">
            {BUDGET_OPTIONS.map((option) => (
              <button
                key={option.value}
                onClick={() => setBudgetPreference(option.value)}
                className={cn(
                  'p-4 rounded-xl border-2 text-center transition-all duration-200',
                  'hover:border-primary/50',
                  budgetPreference === option.value
                    ? 'border-primary bg-primary/5'
                    : 'border-secondary bg-card'
                )}
              >
                <span className="text-2xl">{option.icon}</span>
                <h3 className="font-medium text-foreground mt-1 text-sm">{option.title}</h3>
                <p className="text-xs text-muted-foreground">{option.description}</p>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Save Button */}
      <Button
        size="lg"
        className="w-full"
        onClick={handleSave}
        disabled={isSaving || !country}
      >
        <Save className="mr-2 h-4 w-4" />
        {isSaving ? 'Saving...' : 'Save changes'}
      </Button>
    </div>
  )
}
