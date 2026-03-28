'use client'

import { usePathname } from 'next/navigation'

export function AppBackground() {
  const pathname = usePathname()
  if (pathname === '/onboarding') return null

  return (
    <>
      <style>{`
        @keyframes mesh-shift {
          0%   { background-position: 0% 0%, 100% 100%, 50% 0%, 0% 50%; }
          25%  { background-position: 100% 0%, 0% 100%, 100% 50%, 50% 100%; }
          50%  { background-position: 100% 100%, 0% 0%, 0% 100%, 100% 0%; }
          75%  { background-position: 0% 100%, 100% 0%, 50% 50%, 0% 0%; }
          100% { background-position: 0% 0%, 100% 100%, 50% 0%, 0% 50%; }
        }

        .NutriAI-bg {
          position: fixed;
          inset: 0;
          z-index: 0;
          pointer-events: none;
          background-color: #F5F0EB;
          background-image:
            radial-gradient(ellipse 150% 150% at 0% 0%, rgba(34,197,94,0.30) 0%, transparent 100%),
            radial-gradient(ellipse 130% 120% at 100% 100%, rgba(74,222,128,0.25) 0%, transparent 100%),
            radial-gradient(ellipse 120% 140% at 100% 0%, rgba(187,247,208,0.22) 0%, transparent 100%),
            radial-gradient(ellipse 110% 120% at 0% 100%, rgba(34,197,94,0.18) 0%, transparent 100%);
          background-size: 200% 200%;
          animation: mesh-shift 40s linear infinite;
        }
      `}</style>
      <div className="NutriAI-bg" />
    </>
  )
}
