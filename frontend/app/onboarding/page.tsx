'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { upsertProfile, type HealthGoal, type BudgetPreference } from '@/lib/api'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { COUNTRIES } from '@/lib/countries'

// Health goal options
const HEALTH_GOALS: { value: HealthGoal; icon: string; title: string; description: string }[] = [
  { value: 'weight_loss', icon: '🏃', title: 'Weight Loss', description: 'Burn fat, feel lighter' },
  { value: 'muscle_gain', icon: '💪', title: 'Muscle Gain', description: 'Build strength and mass' },
  { value: 'maintenance', icon: '⚖️', title: 'Maintenance', description: 'Stay balanced and healthy' },
  { value: 'medical', icon: '🏥', title: 'Medical', description: 'Manage a health condition' },
  { value: 'general_wellness', icon: '🌿', title: 'Wellness', description: 'General health improvement' },
]

const DIETARY_OPTIONS = ['Vegan', 'Vegetarian', 'Halal', 'Kosher', 'Gluten-free', 'Dairy-free', 'None']
const ALLERGY_OPTIONS = ['Nuts', 'Dairy', 'Gluten', 'Shellfish', 'Eggs', 'Soy', 'None']

const BUDGET_OPTIONS: { value: BudgetPreference; icon: string; title: string; description: string }[] = [
  { value: 'tight', icon: '💰', title: 'Tight', description: 'Under $3/meal' },
  { value: 'moderate', icon: '🛒', title: 'Everyday', description: '$5–8/meal' },
  { value: 'flexible', icon: '⭐', title: 'Premium', description: '$12+/meal' },
]

/* ─── Shared input style ─── */
const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'white',
  border: '1px solid #E5E7EB',
  borderRadius: '12px',
  padding: '14px 16px',
  fontSize: '15px',
  color: '#1C1C1E',
  outline: 'none',
  transition: 'border-color 0.15s, box-shadow 0.15s',
}

function FieldInput({ id, placeholder, value, onChange, type = 'text' }: {
  id: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  type?: string
}) {
  const [focused, setFocused] = useState(false)
  return (
    <input
      id={id}
      type={type}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={{
        ...inputStyle,
        borderColor: focused ? '#22c55e' : '#E5E7EB',
        boxShadow: focused ? '0 0 0 3px rgba(34,197,94,0.1)' : 'none',
      }}
    />
  )
}

function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} style={{ fontSize: '13px', fontWeight: 500, color: '#374151', marginBottom: '6px', display: 'block' }}>
      {children}
    </label>
  )
}

function PrimaryButton({ onClick, disabled, children }: {
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        width: '100%',
        height: '52px',
        background: disabled ? '#E5E7EB' : (hovered ? '#16a34a' : '#22c55e'),
        color: disabled ? '#9CA3AF' : 'white',
        fontWeight: 600,
        fontSize: '15px',
        borderRadius: '14px',
        border: 'none',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '8px',
        transform: hovered && !disabled ? 'scale(1.01)' : 'scale(1)',
        transition: 'background 0.15s, transform 0.15s',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {children}
    </button>
  )
}

function OutlineButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        height: '52px',
        flex: 1,
        background: hovered ? '#F9FAFB' : 'white',
        color: '#374151',
        fontWeight: 500,
        fontSize: '15px',
        borderRadius: '14px',
        border: '1.5px solid #E5E7EB',
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '6px',
        transition: 'background 0.15s',
      }}
    >
      {children}
    </button>
  )
}

function Spinner() {
  return (
    <div style={{
      width: '18px', height: '18px', border: '2px solid rgba(255,255,255,0.4)',
      borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.7s linear infinite',
    }} />
  )
}

export default function OnboardingPage() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [direction, setDirection] = useState(1)

  // Form state
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [country, setCountry] = useState('')
  const [healthGoal, setHealthGoal] = useState<HealthGoal | ''>('')
  const [dietaryRestrictions, setDietaryRestrictions] = useState<string[]>([])
  const [allergies, setAllergies] = useState<string[]>([])
  const [budgetPreference, setBudgetPreference] = useState<BudgetPreference | ''>('')

  const canProceedStep1 = country.length > 0
  const canProceedStep2 = healthGoal !== ''
  const canSubmit = budgetPreference !== ''

  const goNext = () => { setDirection(1); setStep((s) => Math.min(s + 1, 3)) }
  const goBack = () => { setDirection(-1); setStep((s) => Math.max(s - 1, 1)) }

  const togglePill = (value: string, list: string[], setList: (v: string[]) => void) => {
    if (value === 'None') { setList(['None']); return }
    const filtered = list.filter((v) => v !== 'None')
    if (filtered.includes(value)) { setList(filtered.filter((v) => v !== value)) }
    else { setList([...filtered, value]) }
  }

  const handleSubmit = async () => {
    if (!canSubmit || !healthGoal || !budgetPreference) return
    setIsSubmitting(true)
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
      router.push('/dashboard')
    } catch (error) {
      toast.error('Failed to save profile. Please try again.')
      console.error(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const slideVariants = {
    enter: (d: number) => ({ x: d > 0 ? 30 : -30, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: d > 0 ? -30 : 30, opacity: 0 }),
  }

  return (
    <>
      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
      <div style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}>
        <div style={{
          background: 'white',
          borderRadius: '24px',
          padding: '48px',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -1px rgba(0,0,0,0.04)',
          width: '100%',
          maxWidth: '480px',
        }}>
          {/* Logo */}
          <div style={{ textAlign: 'center', marginBottom: '32px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
              <img src="/favicon.svg" alt="NutriAI" style={{ height: '36px', width: 'auto' }} />
              <div style={{ fontSize: '26px', fontWeight: 700, letterSpacing: '-0.5px', lineHeight: 1 }}>
                <span style={{ color: '#1C1C1E' }}>Nutri</span>
                <span style={{ color: '#22c55e', fontWeight: 300 }}>Lens</span>
              </div>
            </div>
          </div>

          {/* Progress */}
          <div style={{ marginBottom: '40px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3].map((s) => (
                <div key={s} style={{
                  flex: 1, height: '4px', borderRadius: '999px',
                  background: s <= step ? '#22c55e' : '#E8E0D5',
                  transition: 'background 0.3s',
                }} />
              ))}
            </div>
            <p style={{ textAlign: 'center', fontSize: '13px', color: '#9CA3AF', marginTop: '8px' }}>
              Step {step} of 3
            </p>
          </div>

          {/* Steps */}
          <div style={{ overflow: 'hidden' }}>
            <AnimatePresence mode="wait" custom={direction}>
              {step === 1 && (
                <motion.div
                  key="step1"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#1C1C1E', margin: 0 }}>Personal Info</h1>
                    <p style={{ fontSize: '14px', color: '#9CA3AF', marginTop: '6px' }}>Tell us a bit about yourself</p>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <FieldLabel htmlFor="name">Full name (optional)</FieldLabel>
                      <FieldInput id="name" placeholder="Enter your name" value={name} onChange={setName} />
                    </div>
                    <div>
                      <FieldLabel htmlFor="age">Age (optional)</FieldLabel>
                      <FieldInput id="age" type="number" placeholder="Enter your age" value={age} onChange={setAge} />
                    </div>
                    <div>
                      <FieldLabel>Gender (optional)</FieldLabel>
                      <Select value={gender} onValueChange={setGender}>
                        <SelectTrigger style={{ ...inputStyle, height: '50px' } as React.CSSProperties}>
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
                    <div>
                      <FieldLabel>Country *</FieldLabel>
                      <Select value={country} onValueChange={setCountry}>
                        <SelectTrigger style={{ ...inputStyle, height: '50px' } as React.CSSProperties}>
                          <SelectValue placeholder="Select your country" />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {COUNTRIES.map((c) => (
                            <SelectItem key={c.code} value={c.code}>{c.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div style={{ marginTop: '32px' }}>
                    <PrimaryButton onClick={goNext} disabled={!canProceedStep1}>
                      Next <ChevronRight size={16} />
                    </PrimaryButton>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step2"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#1C1C1E', margin: 0 }}>Health Goal</h1>
                    <p style={{ fontSize: '14px', color: '#9CA3AF', marginTop: '6px' }}>What brings you to NutriAI?</p>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    {HEALTH_GOALS.map((goal, i) => {
                      const isSelected = healthGoal === goal.value
                      const isLast = i === HEALTH_GOALS.length - 1 && HEALTH_GOALS.length % 2 !== 0
                      return (
                        <GoalCard
                          key={goal.value}
                          goal={goal}
                          isSelected={isSelected}
                          onClick={() => setHealthGoal(goal.value)}
                          isLast={isLast}
                        />
                      )
                    })}
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginTop: '32px' }}>
                    <OutlineButton onClick={goBack}><ChevronLeft size={16} /> Back</OutlineButton>
                    <div style={{ flex: 1 }}>
                      <PrimaryButton onClick={goNext} disabled={!canProceedStep2}>
                        Next <ChevronRight size={16} />
                      </PrimaryButton>
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step3"
                  custom={direction}
                  variants={slideVariants}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                    <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#1C1C1E', margin: 0 }}>Preferences</h1>
                    <p style={{ fontSize: '14px', color: '#9CA3AF', marginTop: '6px' }}>Help us personalise your experience</p>
                  </div>

                  <div style={{ marginBottom: '20px' }}>
                    <FieldLabel>Dietary restrictions</FieldLabel>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                      {DIETARY_OPTIONS.map((option) => (
                        <PillButton
                          key={option}
                          label={option}
                          selected={dietaryRestrictions.includes(option)}
                          onClick={() => togglePill(option, dietaryRestrictions, setDietaryRestrictions)}
                        />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: '24px' }}>
                    <FieldLabel>Allergies</FieldLabel>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                      {ALLERGY_OPTIONS.map((option) => (
                        <PillButton
                          key={option}
                          label={option}
                          selected={allergies.includes(option)}
                          onClick={() => togglePill(option, allergies, setAllergies)}
                        />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: '32px' }}>
                    <FieldLabel>Budget preference</FieldLabel>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginTop: '8px' }}>
                      {BUDGET_OPTIONS.map((option) => {
                        const isSelected = budgetPreference === option.value
                        return (
                          <BudgetCard
                            key={option.value}
                            option={option}
                            isSelected={isSelected}
                            onClick={() => setBudgetPreference(option.value)}
                          />
                        )
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '12px' }}>
                    <OutlineButton onClick={goBack}><ChevronLeft size={16} /> Back</OutlineButton>
                    <div style={{ flex: 1 }}>
                      <PrimaryButton onClick={handleSubmit} disabled={!canSubmit || isSubmitting}>
                        {isSubmitting ? <Spinner /> : <>Start my journey →</>}
                      </PrimaryButton>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  )
}

/* ─── Sub-components ─── */

function GoalCard({ goal, isSelected, onClick, isLast }: {
  goal: { icon: string; title: string; description: string }
  isSelected: boolean
  onClick: () => void
  isLast: boolean
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        gridColumn: isLast ? '1 / -1' : undefined,
        background: isSelected ? '#f0fdf4' : (hovered ? '#f0fdf4' : 'white'),
        border: `${isSelected ? '2px' : '1.5px'} solid ${isSelected ? '#22c55e' : (hovered ? '#86efac' : '#E5E7EB')}`,
        borderRadius: '16px',
        padding: '20px',
        textAlign: 'left',
        cursor: 'pointer',
        position: 'relative',
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      {isSelected && (
        <div style={{
          position: 'absolute', top: '10px', right: '10px',
          width: '20px', height: '20px', borderRadius: '50%',
          background: '#22c55e', display: 'flex', alignItems: 'center',
          justifyContent: 'center',
        }}>
          <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
            <path d="M1 4L3.5 6.5L9 1" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
      <div style={{ fontSize: '32px', marginBottom: '8px' }}>{goal.icon}</div>
      <h3 style={{ fontSize: '15px', fontWeight: 600, color: '#1C1C1E', margin: 0 }}>{goal.title}</h3>
      <p style={{ fontSize: '13px', color: '#6B7280', marginTop: '4px', margin: '4px 0 0' }}>{goal.description}</p>
    </button>
  )
}

function PillButton({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: '8px 16px',
        borderRadius: '999px',
        border: `1px solid ${selected ? '#22c55e' : '#E5E7EB'}`,
        background: selected ? '#dcfce7' : 'white',
        color: selected ? '#16a34a' : '#374151',
        fontSize: '14px',
        fontWeight: 500,
        cursor: 'pointer',
        transition: 'all 0.15s',
      }}
    >
      {label}
    </button>
  )
}

function BudgetCard({ option, isSelected, onClick }: {
  option: { icon: string; title: string; description: string }
  isSelected: boolean
  onClick: () => void
}) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: isSelected ? '#f0fdf4' : (hovered ? '#f9fafb' : 'white'),
        border: `${isSelected ? '2px' : '1.5px'} solid ${isSelected ? '#22c55e' : (hovered ? '#86efac' : '#E5E7EB')}`,
        borderRadius: '16px',
        padding: '16px 12px',
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background 0.15s',
      }}
    >
      <div style={{ fontSize: '24px' }}>{option.icon}</div>
      <h3 style={{ fontSize: '13px', fontWeight: 600, color: '#1C1C1E', margin: '6px 0 2px' }}>{option.title}</h3>
      <p style={{ fontSize: '12px', color: '#6B7280', margin: 0 }}>{option.description}</p>
    </button>
  )
}
