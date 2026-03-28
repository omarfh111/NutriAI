'use client'

import { cn } from '@/lib/utils'

interface NutritionGaugeProps {
  score: number // 0-10
  size?: number
}

export function NutritionGauge({ score, size = 140 }: NutritionGaugeProps) {
  const normalizedScore = Math.min(Math.max(score, 0), 10)
  const percentage = (normalizedScore / 10) * 100
  
  // Circle properties
  const strokeWidth = 12
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  // Color based on score
  const getColor = () => {
    if (normalizedScore >= 7) return 'text-success stroke-success'
    if (normalizedScore >= 4) return 'text-warning stroke-warning'
    return 'text-destructive stroke-destructive'
  }

  const colorClass = getColor()

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="transform -rotate-90"
      >
        {/* Background circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-secondary"
        />
        {/* Progress circle */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={cn('transition-all duration-700 ease-out', colorClass)}
        />
      </svg>
      {/* Score text */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('text-4xl font-bold', colorClass.split(' ')[0])}>
          {normalizedScore.toFixed(1)}
        </span>
        <span className="text-sm text-muted-foreground">/ 10</span>
      </div>
    </div>
  )
}
