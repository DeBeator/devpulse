'use client'

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import {
  ChevronRight,
  ChevronsUpDown,
  ExternalLink,
  LogOut,
  Menu,
  User,
  X,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import ThemeToggle from '@/components/theme-toggle'
import ScrollToTop from '@/components/scroll-to-top'
import { AlertsMenu } from '@/components/app/alerts-menu'
import { APP_EASE } from '@/components/app/motion'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import DashboardNav from './nav'

interface AppShellProps {
  userLabel: string
  initials: string
  avatarUrl?: string
  githubAccessUrl: string
  children: ReactNode
}

interface AccountMenuProps {
  userLabel: string
  initials: string
  avatarUrl?: string
  githubAccessUrl: string
  variant: 'sidebar' | 'header'
  onNavigate?: () => void
}

function AccountMenu({
  userLabel,
  initials,
  avatarUrl,
  githubAccessUrl,
  variant,
  onNavigate,
}: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const pendingFocusRef = useRef<'first' | 'last' | null>(null)

  function getMenuItems(): HTMLElement[] {
    if (!menuRef.current) return []
    return Array.from(
      menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]')
    )
  }

  useEffect(() => {
    if (!open) return

    if (pendingFocusRef.current) {
      const items = getMenuItems()
      if (items.length > 0) {
        const target =
          pendingFocusRef.current === 'last' ? items[items.length - 1] : items[0]
        target.focus()
      }
      pendingFocusRef.current = null
    }

    function onPointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown' || (e.key === 'ArrowUp' && variant === 'header')) {
      e.preventDefault()
      pendingFocusRef.current = e.key === 'ArrowUp' ? 'last' : 'first'
      setOpen(true)
    } else if (e.key === 'ArrowUp' && variant === 'sidebar') {
      e.preventDefault()
      pendingFocusRef.current = 'last'
      setOpen(true)
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (!open) {
        pendingFocusRef.current = 'first'
      }
    }
  }

  function handleMenuKeyDown(e: ReactKeyboardEvent<HTMLDivElement>) {
    const items = getMenuItems()
    if (items.length === 0) return

    const currentIndex = items.findIndex((el) => el === document.activeElement)

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = currentIndex >= 0 ? (currentIndex + 1) % items.length : 0
      items[next]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev =
        currentIndex >= 0
          ? (currentIndex - 1 + items.length) % items.length
          : items.length - 1
      items[prev]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1]?.focus()
    }
  }

  function handleContainerBlur(e: FocusEvent<HTMLDivElement>) {
    if (
      open &&
      e.relatedTarget &&
      containerRef.current &&
      !containerRef.current.contains(e.relatedTarget as Node)
    ) {
      setOpen(false)
    }
  }

  const itemClass =
    'w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3 py-2 text-xs font-medium text-popover-foreground hover:bg-accent/80 focus-visible:bg-accent/80 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring transition-colors text-left'

  return (
    <div
      ref={containerRef}
      onBlur={handleContainerBlur}
      className={variant === 'sidebar' ? 'relative w-full' : 'relative'}
    >
      {variant === 'sidebar' ? (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={handleTriggerKeyDown}
          className={`w-full min-h-[44px] flex items-center gap-2.5 px-2.5 py-2 text-left border transition-colors hover:bg-accent/70 hover:border-border focus-visible:bg-accent/70 focus-visible:border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            open
              ? 'bg-accent/70 border-border text-foreground'
              : 'border-transparent text-sidebar-foreground'
          }`}
        >
          <Avatar className="h-7 w-7 shrink-0 border border-border rounded-none">
            <AvatarImage src={avatarUrl} alt="" />
            <AvatarFallback className="text-[11px] font-mono bg-accent text-foreground rounded-none">
              {initials}
            </AvatarFallback>
          </Avatar>
          <span className="text-xs font-medium text-foreground flex-1 truncate">
            {userLabel}
          </span>
          <ChevronsUpDown
            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          aria-label={`Account menu (${userLabel})`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={handleTriggerKeyDown}
          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center border transition-colors hover:bg-accent/70 hover:border-border focus-visible:bg-accent/70 focus-visible:border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            open ? 'bg-accent/70 border-border' : 'border-transparent'
          }`}
        >
          <Avatar className="h-7 w-7 border border-border rounded-none">
            <AvatarImage src={avatarUrl} alt="" />
            <AvatarFallback className="text-[11px] font-mono bg-accent text-foreground rounded-none">
              {initials}
            </AvatarFallback>
          </Avatar>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label="Account menu"
            onKeyDown={handleMenuKeyDown}
            initial={{
              opacity: 0,
              y: variant === 'sidebar' ? 6 : -6,
              scale: 0.98,
            }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: variant === 'sidebar' ? 4 : -4,
              scale: 0.98,
            }}
            transition={{ duration: 0.16, ease: APP_EASE }}
            className={`z-50 border border-border bg-popover text-popover-foreground shadow-sm ${
              variant === 'sidebar'
                ? 'absolute bottom-full left-0 right-0 mb-1.5 origin-bottom'
                : 'absolute top-full right-0 mt-1.5 w-60 origin-top-right'
            }`}
          >
            {variant === 'header' && (
              <div className="px-3 py-2.5 border-b border-border">
                <p className="text-xs font-medium text-foreground truncate">
                  {userLabel}
                </p>
              </div>
            )}

            <div className="py-1">
              <Link
                href="/dashboard/profile"
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  onNavigate?.()
                }}
                className={itemClass}
              >
                <span className="inline-flex items-center gap-2.5">
                  <User className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  Profile
                </span>
              </Link>

              <a
                href={githubAccessUrl}
                target="_blank"
                rel="noopener noreferrer"
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`relative ${itemClass}`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  GitHub access
                </span>
                <span className="sr-only">(opens in new tab)</span>
              </a>

              <div className="my-1 border-t border-border" role="separator" />

              <form action="/auth/signout" method="POST">
                <button type="submit" role="menuitem" className={itemClass}>
                  <span className="inline-flex items-center gap-2.5">
                    <LogOut className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    Sign out
                  </span>
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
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
  if (pathname === '/dashboard/profile' || pathname === '/dashboard/settings') {
    return [{ label: 'Profile' }]
  }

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
  githubAccessUrl,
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
          <div className="p-2.5 border-t border-sidebar-border">
            <AccountMenu
              userLabel={userLabel}
              initials={initials}
              avatarUrl={avatarUrl}
              githubAccessUrl={githubAccessUrl}
              variant="sidebar"
            />
          </div>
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
                <DashboardNav
                  layoutPrefix="mobile"
                  onNavigate={() => setMobileOpen(false)}
                />
                <div className="p-2.5 border-t border-sidebar-border">
                  <AccountMenu
                    userLabel={userLabel}
                    initials={initials}
                    avatarUrl={avatarUrl}
                    githubAccessUrl={githubAccessUrl}
                    variant="sidebar"
                    onNavigate={() => setMobileOpen(false)}
                  />
                </div>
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
              <AlertsMenu />
              <ThemeToggle />
              <AccountMenu
                userLabel={userLabel}
                initials={initials}
                avatarUrl={avatarUrl}
                githubAccessUrl={githubAccessUrl}
                variant="header"
              />
            </div>
          </header>

          <main
            id="main-scroll"
            className="relative flex-1 overflow-y-auto px-5 py-8 sm:px-8 sm:py-10 lg:px-12 lg:py-12"
          >
            <ScrollToTop />
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: APP_EASE }}
              className="max-w-6xl mx-auto"
            >
              {children}
            </motion.div>
          </main>
        </div>
      </div>
    </MotionConfig>
  )
}
