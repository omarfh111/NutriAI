'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Leaf, UtensilsCrossed, History, User } from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/dashboard', label: 'Analyse', icon: UtensilsCrossed },
  { href: '/history', label: 'History', icon: History },
  { href: '/profile', label: 'Profile', icon: User },
]

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-screen bg-transparent flex flex-col">
      {/* Desktop Header */}
      <header className="hidden md:flex items-center justify-between px-6 py-4 border-b border-border bg-card">
        <Link href="/dashboard" className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="NutriAI Logo"
            style={{ height: '40px', width: 'auto' }}
          />
          <div className="flex items-baseline text-2xl tracking-tighter">
            <span className="font-bold text-foreground">Nutri</span>
            <span className="font-light text-primary">Lens</span>
          </div>
        </Link>
        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </header>

      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-center px-4 py-4 border-b border-border bg-card">
        <Link href="/dashboard" className="flex items-center gap-2">
          <img
            src="/favicon.svg"
            alt="NutriAI Logo"
            style={{ height: '32px', width: 'auto' }}
          />
          <div className="flex items-baseline text-xl tracking-tight">
            <span className="font-bold text-foreground">Nutri</span>
            <span className="font-light text-primary">Lens</span>
          </div>
        </Link>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border safe-area-inset-bottom">
        <div className="flex items-center justify-around py-2">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-lg transition-colors',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-xs font-medium">{item.label}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
