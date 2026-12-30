'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import { ChevronRight, LogOut, Menu, X } from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import ThemeToggle from '@/components/theme-toggle'
import ScrollToTop from '@/components/scroll-to-top'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import DashboardNav from './nav'

interface AppShellProps {
  userLabel: string
  initials: string
  avatarUrl?: string
  children: ReactNode
}

function getHeaderBreadcrumb(pathname: string): Array<{ label: string; href?: string }> {
  if (pathname === '/dashboard') return [{ label: 'Overview' }]
  if (pathname === '/dashboard/clients') return [{ label: 'Clients' }]
  if (pathname.startsWith('/dashboard/clients/')) {
    return [
      { label: 'Clients', href: '/dashboard/clients' },
      { label: 'Client' },
    ]
  }
  if (pathname === '/repositories') return [{ label: 'Repositories' }]
  if (pathname === '/dashboard/analytics') return [{ label: 'Analytics' }]
  if (pathname === '/dashboard/security') return [{ label: 'Security' }]
  if (pathname === '/dashboard/insights') return [{ label: 'Insights' }]
  if (pathname === '/dashboard/settings') return [{ label: 'Settings' }]

  const repoAnalyticsMatch = pathname.match(/^\/dashboard\/([^/]+)\/analytics$/)
  if (repoAnalyticsMatch) {
    return [
      { label: 'Overview', href: '/dashboard' },
      { label: 'Repository', href: `/dashboard/${repoAnalyticsMatch[1]}` },
      { label: 'Analytics' },
    ]
  }

  if (pathname.startsWith('/dashboard/')) {
    return [
      { label: 'Overview', href: '/dashboard' },
      { label: 'Repository' },
    ]
  }

  return [{ label: 'Dashboard' }]
}

export default function AppShell({
  userLabel,
  initials,
  avatarUrl,
  children,
}: AppShellProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const breadcrumbs = getHeaderBreadcrumb(pathname)

  useEffect(() => {
    if (!mobileOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  const accountFooter = (
    <div className="p-3.5 border-t border-sidebar-border space-y-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <Avatar className="h-7 w-7 shrink-0 border border-border rounded-none">
          <AvatarImage src={avatarUrl} alt="" />
          <AvatarFallback className="text-[11px] font-mono bg-accent text-foreground rounded-none">
            {initials}
          </AvatarFallback>
        </Avatar>
        <span className="text-xs text-muted-foreground flex-1 truncate">
          {userLabel}
        </span>
      </div>
      <form action="/auth/signout" method="POST">
        <button
          type="submit"
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          Sign out
        </button>
      </form>
    </div>
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh bg-background text-foreground overflow-hidden">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 border-r border-sidebar-border bg-sidebar flex-col shrink-0">
          <div className="h-14 flex items-center px-5 border-b border-sidebar-border">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 min-h-[44px] text-sidebar-foreground group"
            >
              <DevPulseLogoMark className="h-4 w-4 transition-transform duration-300 group-hover:rotate-12" />
              <span className="font-serif text-xl font-medium tracking-tight">
                DevPulse
              </span>
            </Link>
          </div>
          <DashboardNav />
          {accountFooter}
        </aside>

        {/* Mobile Collapsible Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setMobileOpen(false)}
                aria-hidden="true"
                className="fixed inset-0 bg-foreground/35 backdrop-blur-[1px]"
              />
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Workspace menu"
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10 w-72 max-w-[85vw] h-full bg-sidebar border-r border-sidebar-border flex flex-col"
              >
                <div className="h-14 flex items-center justify-between px-4 border-b border-sidebar-border">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center gap-2 min-h-[44px] text-sidebar-foreground"
                  >
                    <DevPulseLogoMark className="h-4 w-4" />
                    <span className="font-serif text-xl font-medium tracking-tight">
                      DevPulse
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-label="Close navigation menu"
                    onClick={() => setMobileOpen(false)}
                    className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <DashboardNav onNavigate={() => setMobileOpen(false)} />
                {accountFooter}
              </motion.aside>
            </div>
          )}
        </AnimatePresence>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <header className="h-14 border-b border-border bg-background flex items-center justify-between gap-3 px-4 sm:px-6 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center text-foreground hover:bg-accent transition-colors"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>

              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
                {breadcrumbs.map((crumb, idx) => {
                  const isLast = idx === breadcrumbs.length - 1
                  return (
                    <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5 min-w-0">
                      {idx > 0 && (
                        <ChevronRight
                          className="h-3.5 w-3.5 text-muted-foreground shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      {crumb.href && !isLast ? (
                        <Link
                          href={crumb.href}
                          className="text-muted-foreground hover:text-foreground transition-colors truncate"
                        >
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="font-medium text-foreground truncate">
                          {crumb.label}
                        </span>
                      )}
                    </span>
                  )
                })}
              </nav>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <ThemeToggle />
              <form action="/auth/signout" method="POST" className="hidden sm:block">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-xs font-medium text-muted-foreground hover:text-foreground border border-transparent hover:border-border transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </form>
            </div>
          </header>

          <main
            id="main-scroll"
            className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
          >
            <ScrollToTop />
            <div className="max-w-6xl mx-auto">{children}</div>
          </main>
        </div>
      </div>
    </MotionConfig>
  )
}
