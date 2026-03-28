'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { X, ChevronLeft, ChevronRight } from 'lucide-react'
import type { FeaturedMeal } from '@/lib/api'

interface CookingModalProps {
  meal: FeaturedMeal
  onClose: () => void
}

export function CookingModal({ meal, onClose }: CookingModalProps) {
  const [currentStep, setCurrentStep] = useState(0)
  const totalSteps = meal.cooking_steps.length

  // Close on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  // Prevent body scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  const goNext = () => {
    if (currentStep < totalSteps - 1) {
      setCurrentStep((s) => s + 1)
    }
  }

  const goBack = () => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1)
    }
  }

  return (
    <TooltipProvider>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        {/* Backdrop */}
        <div className="absolute inset-0 bg-foreground/50" />

        {/* Modal */}
        <div
          className="relative bg-card rounded-2xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">{meal.meal_name}</h2>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-secondary transition-colors"
            >
              <X className="h-5 w-5 text-muted-foreground" />
              <span className="sr-only">Close</span>
            </button>
          </div>

          {/* Content */}
          <div className="p-6">
            {/* Step indicator */}
            <div className="text-center mb-6">
              <span className="text-sm text-muted-foreground">
                Step {currentStep + 1} of {totalSteps}
              </span>
            </div>

            {/* Step content */}
            <div className="min-h-[200px] flex items-center justify-center">
              <p className="text-lg text-foreground text-center leading-relaxed">
                {meal.cooking_steps[currentStep]}
              </p>
            </div>

            {/* Progress dots */}
            <div className="flex justify-center gap-2 mt-6">
              {meal.cooking_steps.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentStep(i)}
                  className={cn(
                    'w-2.5 h-2.5 rounded-full transition-colors',
                    i === currentStep ? 'bg-primary' : 'bg-secondary hover:bg-secondary/80'
                  )}
                >
                  <span className="sr-only">Go to step {i + 1}</span>
                </button>
              ))}
            </div>

          </div>

          {/* Footer */}
          <div className="flex gap-3 p-4 border-t border-border">
            <Button
              variant="outline"
              onClick={goBack}
              disabled={currentStep === 0}
              className="flex-1"
            >
              <ChevronLeft className="mr-2 h-4 w-4" /> Back
            </Button>
            <Button
              onClick={currentStep === totalSteps - 1 ? onClose : goNext}
              className="flex-1"
            >
              {currentStep === totalSteps - 1 ? (
                'Done'
              ) : (
                <>
                  Next <ChevronRight className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}
