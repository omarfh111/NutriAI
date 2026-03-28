'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { getMealHistory, type HistoryEntry } from '@/lib/api'
import { Skeleton } from '@/components/ui/skeleton'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Camera, UtensilsCrossed, ChevronRight } from 'lucide-react'

// Same style as onboarding outline button for the empty state
function OutlineButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        height: '52px',
        padding: '0 24px',
        background: hovered ? '#F9FAFB' : 'white',
        color: '#374151',
        fontWeight: 500,
        fontSize: '15px',
        borderRadius: '14px',
        border: '1.5px solid #E5E7EB',
        cursor: 'pointer',
        display: 'inline-flex',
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

export default function HistoryPage() {
  const router = useRouter()
  
  const { data: history, isLoading, error } = useQuery({
    queryKey: ['history'],
    queryFn: getMealHistory,
  })

  // Basic styling vars
  const containerStyle = {
    maxWidth: '600px',
    margin: '0 auto',
    padding: '32px 24px',
    minHeight: '100vh',
  }

  const headingStyle = {
    fontSize: '28px',
    fontWeight: 700,
    color: '#1C1C1E',
    textAlign: 'center' as const,
    marginBottom: '32px',
  }

  if (isLoading) {
    return (
      <div style={containerStyle}>
        <h1 style={headingStyle}>Meal History</h1>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {[1, 2, 3].map((i) => (
            <div key={i} style={{
              background: 'white',
              borderRadius: '24px',
              padding: '24px',
              boxShadow: '0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -1px rgba(0,0,0,0.04)',
            }}>
              <div className="flex items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-40" />
                </div>
                <Skeleton className="h-8 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div style={containerStyle}>
        <h1 style={headingStyle}>Meal History</h1>
        <div style={{
           background: 'white',
           borderRadius: '24px',
           padding: '48px',
           boxShadow: '0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -1px rgba(0,0,0,0.04)',
           textAlign: 'center',
        }}>
          <p className="text-red-500 font-medium">Failed to load history. Please try again.</p>
        </div>
      </div>
    )
  }

  if (!history || history.length === 0) {
    return (
      <div style={containerStyle}>
        <h1 style={headingStyle}>Meal History</h1>
        <div style={{
           background: 'white',
           borderRadius: '24px',
           padding: '48px 24px',
           boxShadow: '0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -1px rgba(0,0,0,0.04)',
           textAlign: 'center',
        }}>
          <div style={{
            width: '64px', height: '64px',
            margin: '0 auto 24px',
            borderRadius: '50%',
            background: '#F3F4F6',
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            <UtensilsCrossed size={32} color="#9CA3AF" />
          </div>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#1C1C1E', marginBottom: '8px' }}>No meals logged yet</h2>
          <p style={{ fontSize: '14px', color: '#6B7280', marginBottom: '32px' }}>
            Upload your first meal to get started.
          </p>
          <OutlineButton onClick={() => router.push('/dashboard')}>
            Analyse a meal <ChevronRight size={16} />
          </OutlineButton>
        </div>
      </div>
    )
  }

  return (
    <div style={containerStyle}>
      <h1 style={headingStyle}>Meal History</h1>
      
      <Accordion type="single" collapsible className="space-y-4">
        {history.map((entry, index) => (
          <HistoryCard key={entry.log_id || index} entry={entry} index={index} />
        ))}
      </Accordion>
    </div>
  )
}

function HistoryCard({ entry, index }: { entry: HistoryEntry; index: number }) {
  const [hovered, setHovered] = useState(false)
  const date = new Date(entry.logged_at)
  const formattedDate = format(date, 'MMMM d, yyyy')
  const foodNames = entry.detected_foods.map((f) => f.name).join(', ')
  const score = entry.nutrition_analysis.nutrition_score
  const calories = entry.nutrition_analysis.total_macros.calories_kcal
  const InputIcon = Camera

  return (
    <AccordionItem 
      value={entry.log_id || `meal-${index}`} 
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="border-none"
      style={{
        background: hovered ? '#f9fafb' : 'white',
        border: '1.5px solid transparent', // using shadow mostly
        borderRadius: '24px',
        boxShadow: '0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -1px rgba(0,0,0,0.04)',
        transition: 'background 0.15s',
        overflow: 'hidden',
        display: 'block', // ensuring the primitive renders as block
      }}
    >
      <AccordionTrigger className="hover:no-underline w-full p-4 md:p-6" style={{ outline: 'none' }}>
        <div className="flex items-center gap-4 w-full">
          {/* Input mode badge */}
          <div style={{
            width: '48px', height: '48px',
            borderRadius: '50%',
            background: '#F3F4F6', // similar to the screenshot
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0
          }}>
            <InputIcon size={20} color="#6B7280" />
          </div>

          {/* Main content */}
          <div className="flex-1 min-w-0 text-left">
            <p style={{ fontSize: '13px', color: '#6B7280', marginBottom: '2px' }}>{formattedDate}</p>
            <p style={{ fontSize: '16px', fontWeight: 600, color: '#1C1C1E' }} className="truncate">
              {foodNames}
            </p>
          </div>

          {/* Score and calories */}
          <div className="flex items-center gap-4 shrink-0 pr-2">
            <div className="text-right">
              <p style={{ fontSize: '14px', fontWeight: 600, color: '#374151' }}>
                {Math.round(calories)} kcal
              </p>
            </div>
            
            <div
              style={{
                width: '32px', height: '32px',
                borderRadius: '50%',
                background: score >= 7 ? '#22c55e' : score >= 4 ? '#f97316' : '#ef4444',
                color: 'white',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '14px', fontWeight: 700
              }}
            >
              {score.toFixed(0)}
            </div>
          </div>
        </div>
      </AccordionTrigger>
      
      <AccordionContent>
        <div style={{ padding: '0 24px 24px 24px' }}>
          <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: '20px' }}>
            
            {/* Reasoning */}
            {entry.nutrition_analysis.nutrition_score_reasoning && (
              <div style={{
                padding: '16px',
                background: score >= 7 ? '#f0fdf4' : score >= 4 ? '#fffbeb' : '#fef2f2',
                border: `1px solid ${score >= 7 ? '#bbf7d0' : score >= 4 ? '#fde68a' : '#fecaca'}`,
                borderRadius: '16px',
                marginBottom: '20px',
              }}>
                <p style={{ fontSize: '14px', color: '#374151', lineHeight: 1.6 }}>
                  <strong>Why {score}/10?</strong> {entry.nutrition_analysis.nutrition_score_reasoning}
                </p>
              </div>
            )}

            {/* Macro grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <MacroCell label="Calories" value={entry.nutrition_analysis.total_macros.calories_kcal} unit="kcal" />
              <MacroCell label="Protein" value={entry.nutrition_analysis.total_macros.protein_g} unit="g" />
              <MacroCell label="Fat" value={entry.nutrition_analysis.total_macros.fat_g} unit="g" />
              <MacroCell label="Carbs" value={entry.nutrition_analysis.total_macros.carbohydrate_g} unit="g" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Deficiencies */}
              {entry.nutrition_analysis.deficiency_flags.length > 0 && (
                <div>
                  <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#1C1C1E', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '16px' }}>⚠️</span> Areas to Improve
                  </h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {entry.nutrition_analysis.deficiency_flags.map((flag, i) => (
                      <span
                        key={i}
                        style={{
                          padding: '6px 12px',
                          borderRadius: '999px',
                          background: '#fef2f2',
                          color: '#ef4444',
                          border: '1px solid #fecaca',
                          fontSize: '13px',
                          fontWeight: 500
                        }}
                      >
                        {flag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Healthy swaps */}
              {entry.nutrition_analysis.healthy_swaps.length > 0 && (
                <div>
                  <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#1C1C1E', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '16px' }}>💡</span> Healthy Swaps
                  </h4>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {entry.nutrition_analysis.healthy_swaps.map((swap, i) => (
                      <li key={i} style={{ 
                        fontSize: '14px', color: '#4B5563', lineHeight: 1.5,
                        paddingLeft: '24px', position: 'relative'
                      }}>
                        <span style={{ position: 'absolute', left: 0, top: '2px', color: '#22c55e' }}>❋</span>
                        {swap}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Insights */}
            {entry.nutrition_analysis.meal_history_insights && (
              <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px dashed #E5E7EB' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#1C1C1E', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '16px' }}>📈</span> History Insights
                </h4>
                <p style={{ fontSize: '14px', color: '#6B7280', lineHeight: 1.6 }}>
                  {entry.nutrition_analysis.meal_history_insights}
                </p>
              </div>
            )}

          </div>
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}

function MacroCell({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div style={{
      padding: '12px',
      background: '#F9FAFB',
      borderRadius: '12px',
      textAlign: 'center',
      border: '1px solid #E5E7EB'
    }}>
      <p style={{ fontSize: '12px', color: '#6B7280', marginBottom: '2px' }}>{label}</p>
      <p style={{ fontSize: '15px', fontWeight: 600, color: '#1C1C1E' }}>
        {Math.round(value)} <span style={{ fontSize: '12px', fontWeight: 500, color: '#9CA3AF' }}>{unit}</span>
      </p>
    </div>
  )
}
