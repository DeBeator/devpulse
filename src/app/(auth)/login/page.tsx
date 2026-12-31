import Link from 'next/link'
import { sanitizeRedirectPath } from '@/lib/auth/redirect'
import ThemeToggle from '@/components/theme-toggle'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'
import { SeverityBadge } from '@/components/app/status-badge'
import { SectionMarker } from '@/components/app/section-marker'
import { ScoreNumeral } from '@/components/app/score-numeral'
import { LandingMotionProvider } from '@/components/landing/motion-primitives'
import {
  AppSection,
  StaggerGroup,
  StaggerItem,
} from '@/components/app/motion'
import LoginActions from './login-client'

interface LoginPageProps {
  searchParams: Promise<{ error?: string; error_description?: string; next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams
  const errorCode = params.error ?? params.error_description
  const safeNext = sanitizeRedirectPath(params.next, '/dashboard')
  const loginHref =
    safeNext === '/dashboard'
      ? '/auth/login'
      : `/auth/login?next=${encodeURIComponent(safeNext)}`

  const sample = DEMO_REPOSITORIES[0]
  const sampleTasks = sample.tasks.slice(0, 3)

  return (
    <LandingMotionProvider>
      <div className="relative min-h-screen bg-background text-foreground flex flex-col overflow-x-clip">
      {/* Subtle blurred brand watermark behind page content */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center"
      >
        <div className="inline-flex items-center gap-4 sm:gap-6 text-foreground opacity-[0.08] dark:opacity-[0.06] blur-[14px] whitespace-nowrap">
          <DevPulseLogoMark className="h-[clamp(4.5rem,14vw,11rem)] w-[clamp(4.5rem,14vw,11rem)] shrink-0" />
          <span className="font-serif font-medium tracking-tight leading-none text-[clamp(4.5rem,16vw,13rem)]">
            DevPulse
          </span>
        </div>
      </div>

      {/* Header (paper grain on header only) */}
      <header className="relative z-10 paper-grain border-b border-border bg-card/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] text-foreground group"
          >
            <DevPulseLogoMark className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" />
            <span className="font-serif text-2xl font-medium tracking-tight">
              DevPulse
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/demo"
              className="inline-flex items-center min-h-[44px] px-3 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Demo
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content: Form only on mobile, Form beside labelled sample on desktop */}
      <main className="relative z-10 flex-1 flex items-center py-10 sm:py-14 px-4 sm:px-6">
        <div className="w-full max-w-5xl mx-auto grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Sign-in form column */}
          <AppSection className="lg:col-span-5 w-full max-w-md mx-auto lg:mx-0 space-y-6">
            <div className="space-y-2.5">
              <SectionMarker>Client repository maintenance</SectionMarker>
              <h1 className="font-serif text-4xl sm:text-[2.6rem] font-light tracking-[-0.025em] leading-[1.06]">
                Sign in to DevPulse
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Repository access is <strong className="font-medium text-foreground">read-only</strong>. You choose which repositories to share when installing the GitHub App.
              </p>
            </div>

            <div className="border border-border bg-card p-6 space-y-5">
              <LoginActions loginHref={loginHref} errorCode={errorCode} />

              <div className="pt-4 border-t border-border space-y-1.5 text-xs text-muted-foreground">
                <p>No write permissions requested. Source code is never stored.</p>
                <p>
                  Want to look around first?{' '}
                  <Link
                    href="/demo"
                    className="underline underline-offset-4 text-foreground hover:text-status-info"
                  >
                    Open the interactive demo
                  </Link>
                  .
                </p>
              </div>
            </div>

            <nav aria-label="Legal and demo links" className="flex items-center gap-4 text-xs font-mono text-muted-foreground">
              <Link href="/demo" className="inline-flex items-center min-h-[44px] hover:text-foreground transition-colors">
                Demo
              </Link>
              <span aria-hidden="true">·</span>
              <Link href="/privacy" className="inline-flex items-center min-h-[44px] hover:text-foreground transition-colors">
                Privacy
              </Link>
              <span aria-hidden="true">·</span>
              <Link href="/terms" className="inline-flex items-center min-h-[44px] hover:text-foreground transition-colors">
                Terms
              </Link>
            </nav>
          </AppSection>

          {/* Desktop-only labelled product sample */}
          <AppSection
            delay={0.12}
            className="hidden lg:block lg:col-span-7"
          >
            <aside aria-label="Sample repository preview">
              <div className="border border-border bg-card overflow-hidden">
                <div className="paper-grain px-5 py-4 border-b border-border flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono text-muted-foreground">
                      Sample workspace preview
                    </p>
                    <p className="text-sm font-mono font-medium truncate mt-0.5">
                      {sample.full_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2 py-0.5 text-[11px] font-mono border border-border bg-background text-muted-foreground">
                      Sample
                    </span>
                    <ScoreNumeral
                      score={sample.overall}
                      size="sm"
                      showDenominator
                      showLabel={false}
                    />
                  </div>
                </div>

                <div className="p-5 space-y-4">
                  <div className="flex items-baseline justify-between">
                    <p className="font-serif text-xl font-light">
                      This week&apos;s fix list
                    </p>
                    <span className="text-xs font-mono text-muted-foreground">
                      {sample.tasks.length} open items
                    </span>
                  </div>

                  <StaggerGroup
                    delay={0.18}
                    className="divide-y divide-border border-t border-b border-border"
                  >
                    {sampleTasks.map((task) => (
                      <StaggerItem key={task.task_key} className="py-3 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <SeverityBadge severity={task.severity} />
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {task.category.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          {task.title}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {task.score_impact}
                        </p>
                      </StaggerItem>
                    ))}
                  </StaggerGroup>

                  <p className="text-xs text-muted-foreground">
                    Sample data shown for illustration. Your workspace displays only the repositories you connect.
                  </p>
                </div>
              </div>
            </aside>
          </AppSection>
        </div>
      </main>
    </div>
    </LandingMotionProvider>
  )
}
