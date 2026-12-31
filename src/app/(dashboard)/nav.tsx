'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import {
  LayoutDashboard,
  Briefcase,
  BarChart2,
  Shield,
  Lightbulb,
  User,
  GitBranch,
} from 'lucide-react'
import { APP_SPRING } from '@/components/app/motion'

export const NAV_ITEMS = [
  { label: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Clients', href: '/dashboard/clients', icon: Briefcase },
  { label: 'Repositories', href: '/repositories', icon: GitBranch },
  { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart2 },
  { label: 'Security', href: '/dashboard/security', icon: Shield },
  { label: 'Insights', href: '/dashboard/insights', icon: Lightbulb },
  { label: 'Profile', href: '/dashboard/profile', icon: User },
]

export default function DashboardNav({
  onNavigate,
  layoutPrefix = 'desktop',
}: {
  onNavigate?: () => void
  layoutPrefix?: string
}) {
  const pathname = usePathname()

  return (
    <nav aria-label="Workspace navigation" className="flex-1 px-3 py-4 space-y-0.5">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(item.href)

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex items-center gap-3 min-h-[44px] px-3 py-2 text-sm transition-colors ${
              active
                ? 'text-sidebar-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground hover:bg-sidebar-accent/50'
            }`}
          >
            {active && (
              <>
                <motion.span
                  layoutId={`${layoutPrefix}-nav-active-bg`}
                  transition={APP_SPRING}
                  aria-hidden="true"
                  className="absolute inset-0 bg-sidebar-accent -z-0"
                />
                <motion.span
                  layoutId={`${layoutPrefix}-nav-active-rail`}
                  transition={APP_SPRING}
                  aria-hidden="true"
                  className="absolute left-0 top-1 bottom-1 w-[2px] bg-foreground z-10"
                />
              </>
            )}
            <item.icon
              className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-200 ${
                active ? '' : 'group-hover:translate-x-0.5'
              }`}
              aria-hidden="true"
            />
            <span className="relative z-10">{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
