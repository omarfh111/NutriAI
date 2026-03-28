import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { Providers } from '@/components/providers'
import { AppBackground } from '@/components/app-background'
import './globals.css'

const inter = Inter({ 
  subsets: ['latin'],
  variable: '--font-inter',
})

export const metadata: Metadata = {
  title: 'NutriAI - AI Nutrition Coaching',
  description: 'Analyze your meals with AI and get personalized nutrition insights and meal plans',
  generator: 'NutriAI',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#4ADE80',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
      </head>
      <body 
        className={`${inter.variable} font-sans antialiased`}
        style={{ backgroundColor: '#F5F0EB' }}
      >
        <AppBackground />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <Providers>
            {children}
          </Providers>
          <Analytics />
        </div>
      </body>
    </html>
  )
}
