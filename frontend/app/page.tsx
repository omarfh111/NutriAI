'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getProfile, getUserId } from '@/lib/api'
import { Spinner } from '@/components/ui/spinner'

export default function HomePage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function checkProfile() {
      try {
        // Ensure user ID exists
        getUserId()
        
        const profile = await getProfile()
        
        if (profile && profile.onboarding_complete) {
          router.replace('/dashboard')
        } else {
          router.replace('/onboarding')
        }
      } catch {
        // On error, redirect to onboarding
        router.replace('/onboarding')
      } finally {
        setIsLoading(false)
      }
    }
    
    checkProfile()
  }, [router])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Spinner className="h-8 w-8 text-primary" />
          <p className="text-muted-foreground">Loading NutriAI...</p>
        </div>
      </div>
    )
  }

  return null
}
