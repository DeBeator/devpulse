import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import ClientReportView from '@/components/client-report-view'
import HeroWorkspacePreview from '@/components/landing/hero-workspace-preview'
import LifecycleStepper from '@/components/landing/lifecycle-stepper'
import AccessAndDataSection from '@/components/landing/access-and-data-section'
import FaqSection from '@/components/landing/faq-section'
import {
  ChecklistStamp,
  CurvedExploreArrow,
  DevPulseLogoMark,
  FooterEditorialGraphic,
  NotebookStamp,
  ScanShieldStamp,
  ScoreGaugeStamp,
} from '@/components/landing/hero-illustrations'
import {
  EditorialReveal,
  FloatingArrowWrap,
  HeroFadeUp,
  HeroStampPop,
  InteractiveHoverLift,
  LandingMotionProvider,
  TerminalLogStream,
} from '@/components/landing/motion-primitives'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'

const WORKER_LOG_LINES = [
  { text: '$ devpulse worker --repo northstar', className: 'text-[#B5A497]' },
  { text: '✓ Installation token minted (read-only)', className: 'text-[#4CC38A]' },
  { text: '→ Synced 30d commits, PR reviews, issues, README', className: 'text-[#F5ECE2]' },
  { text: '→ Vaultless scan complete (in memory, 0 files stored)', className: 'text-[#F5ECE2]' },
  { text: '! 1 critical finding recorded (path + line only)', className: 'text-[#E5A54B]' },
  { text: '✓ Health score updated: 74 / 100 (+6)', className: 'text-[#4CC38A]' },
  { text: '✓ Redacted client report ready (14d expiry)', className: 'text-[#7B9BFF]' },
]

export default function LandingPage() {
  const sampleReport = DEMO_REPOSITORIES[0].report

  return (
    <LandingMotionProvider>
      <div className="min-h-screen bg-[#FFF4E8] dark:bg-[#171210] text-[#2C1E18] dark:text-[#F5ECE2]">
        {/* Top editorial announcement strip */}
        <div className="bg-[#E575A8] dark:bg-[#B24778] text-[#2C1E18] dark:text-[#FFF4E8] px-4 py-2 text-xs">
          <div className="max-w-6xl mx-auto flex items-center justify-center gap-2.5 flex-wrap text-center">
            <span className="px-1.5 py-0.5 bg-[#FFF4E8] text-[#2C1E18] font-mono text-[10px] font-medium">
              Live
            </span>
            <span className="font-medium">
              Read-only GitHub App + Vaultless secret scanning for client repositories.
            </span>
            <Link
              href="/demo"
              className="underline underline-offset-4 hover:opacity-80 font-medium"
            >
              Try the interactive demo →
            </Link>
          </div>
        </div>

        {/* Sticky editorial header */}
        <header className="sticky top-0 z-40 bg-[#FFF4E8]/95 dark:bg-[#171210]/95 backdrop-blur-sm border-b border-[#2C1E18]/15 dark:border-[#F5ECE2]/15">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-8">
              <Link
                href="/"
                className="flex items-center gap-2 text-[#2C1E18] dark:text-[#F5ECE2] group"
              >
                <DevPulseLogoMark className="h-5 w-5 transition-transform duration-300 group-hover:rotate-12" />
                <span className="font-serif text-2xl font-medium tracking-tight">
                  DevPulse
                </span>
              </Link>

              <nav
                aria-label="Primary"
                className="hidden md:flex items-center gap-6 text-sm text-[#5E4B41] dark:text-[#B5A497]"
              >
                <a href="#workspace" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors">
                  Workspace
                </a>
                <a href="#report" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors">
                  Client report
                </a>
                <a href="#workflow" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors">
                  Workflow
                </a>
                <a href="#security" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors">
                  Security
                </a>
                <a href="#faq" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors">
                  FAQ
                </a>
              </nav>
            </div>

            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <Link
                href="/demo"
                className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-medium border border-[#2C1E18] dark:border-[#F5ECE2]/60 text-[#2C1E18] dark:text-[#F5ECE2] hover:bg-[#E9D9C9]/60 dark:hover:bg-[#2A211D] transition-colors"
              >
                See the demo
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center px-4 py-2 text-xs font-medium bg-[#2C1E18] dark:bg-[#F5ECE2] text-[#FFF4E8] dark:text-[#171210] hover:bg-[#433027] dark:hover:bg-[#E9D9C9] transition-colors"
              >
                Connect GitHub
              </Link>
            </div>
          </div>
        </header>

        <main>
          {/* 1. Centered Editorial Hero */}
          <section className="bg-[#FFF4E8] dark:bg-[#171210] paper-grain pt-10 pb-14 md:pt-20 md:pb-20">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center">
              <HeroFadeUp delay={0.04} y={22}>
                <h1 className="font-serif text-[2.25rem] sm:text-6xl md:text-[5rem] font-light tracking-[-0.035em] leading-[1.06] sm:leading-[1.03] text-[#2C1E18] dark:text-[#F5ECE2]">
                  <span className="inline-flex items-center justify-center flex-wrap gap-x-2 sm:gap-x-3 gap-y-1">
                    <span>Know</span>
                    <HeroStampPop delay={0.18} rotate={-6}>
                      <NotebookStamp className="w-7 h-8 sm:w-12 sm:h-14 -my-1" />
                    </HeroStampPop>
                    <span>what to fix</span>
                    <HeroStampPop delay={0.28} rotate={6}>
                      <ScanShieldStamp className="w-8 h-7 sm:w-14 sm:h-12 -my-1" />
                    </HeroStampPop>
                  </span>
                  <br />
                  <span className="inline-flex items-center justify-center flex-wrap gap-x-2 sm:gap-x-3 gap-y-1">
                    <span>in every client</span>
                    <HeroStampPop delay={0.38} rotate={-5}>
                      <ChecklistStamp className="w-7 h-7 sm:w-12 sm:h-12 -my-1" />
                    </HeroStampPop>
                    <span>repo.</span>
                    <HeroStampPop delay={0.48} rotate={6}>
                      <ScoreGaugeStamp className="w-7 h-7 sm:w-12 sm:h-12 -my-1" />
                    </HeroStampPop>
                  </span>
                </h1>
              </HeroFadeUp>

              <HeroFadeUp delay={0.22} y={14}>
                <p className="mt-7 max-w-2xl mx-auto text-base sm:text-lg text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                  DevPulse turns GitHub activity and Vaultless secret scans into a clear weekly fix list for each client repository, plus a redacted report you can send straight to the client.
                </p>
              </HeroFadeUp>

              <HeroFadeUp delay={0.34} y={12}>
                <div className="mt-8 flex items-center justify-center gap-3 flex-wrap">
                  <Link
                    href="/login"
                    className="px-6 py-3 text-sm font-medium bg-[#2C1E18] dark:bg-[#F5ECE2] text-[#FFF4E8] dark:text-[#171210] hover:bg-[#433027] dark:hover:bg-[#E9D9C9] active:scale-[0.98] transition-all"
                  >
                    Connect GitHub
                  </Link>
                  <Link
                    href="/demo"
                    className="px-6 py-3 text-sm font-medium border border-[#2C1E18] dark:border-[#F5ECE2]/60 text-[#2C1E18] dark:text-[#F5ECE2] hover:bg-[#E9D9C9]/60 dark:hover:bg-[#2A211D] active:scale-[0.98] transition-all"
                  >
                    See the demo
                  </Link>
                </div>

                <div className="mt-9 inline-flex items-center gap-2 text-xs font-medium text-[#5E4B41] dark:text-[#B5A497]">
                  <a
                    href="#workspace"
                    className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2] transition-colors"
                  >
                    Explore the fix list
                  </a>
                  <FloatingArrowWrap>
                    <CurvedExploreArrow className="w-7 h-8 text-[#2C1E18]/70 dark:text-[#F5ECE2]/70 translate-y-2" />
                  </FloatingArrowWrap>
                </div>
              </HeroFadeUp>
            </div>
          </section>

          {/* 2. Elevated Interactive Product Workspace (Warm Sand Band) */}
          <section
            id="workspace"
            className="bg-[#E9D9C9] dark:bg-[#211A17] paper-grain py-14 md:py-20 border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12"
          >
            <div className="max-w-6xl mx-auto px-6">
              <HeroWorkspacePreview />
            </div>
          </section>

          {/* 3. Terracotta-Framed Split Showcase: Sync + Redacted Client Report */}
          <section
            id="report"
            className="bg-[#FFF4E8] dark:bg-[#171210] paper-grain py-20 md:py-24 border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12"
          >
            <div className="max-w-6xl mx-auto px-6 space-y-10">
              <EditorialReveal className="max-w-2xl mx-auto text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#E9D9C9]/80 dark:bg-[#261E1A] border-l-2 border-[#E9673B] text-xs font-mono text-[#2C1E18] dark:text-[#F5ECE2]">
                  Client handoff, without exposing code
                </div>
                <h2 className="font-serif text-4xl sm:text-5xl font-light tracking-[-0.025em] leading-[1.06] text-[#2C1E18] dark:text-[#F5ECE2]">
                  Turn repo maintenance into a report clients can read.
                </h2>
                <p className="text-sm sm:text-base text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                  Share an expiring, revocable, <code className="font-mono text-xs">noindex</code> link showing the score, 5-week trend, completed work, and open items — with secrets, finding file paths, commit messages, and emails stripped out.
                </p>
              </EditorialReveal>

              {/* Terracotta showcase frame */}
              <EditorialReveal delay={0.1}>
                <div className="relative bg-[#E9673B] p-4 sm:p-8 overflow-hidden">
                  <pre
                    aria-hidden="true"
                    className="hidden sm:block absolute top-3 right-5 text-[11px] leading-tight font-mono text-[#FFF4E8]/75 select-none pointer-events-none"
                  >
{`+ - + ÷ = × + =
  × + + = -   ÷ =
  × + = - ÷ + × =`}
                  </pre>

                  <div className="grid lg:grid-cols-12 gap-5 items-stretch relative z-10">
                    {/* Left dark terminal-style sync & scan readout with sequential stream */}
                    <div className="lg:col-span-4 rounded-lg bg-[#1A1614] text-[#F5ECE2] border border-white/10 p-5 flex flex-col justify-between gap-6">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5" aria-hidden="true">
                            <span className="h-2.5 w-2.5 rounded-full bg-[#E9673B]" />
                            <span className="h-2.5 w-2.5 rounded-full bg-[#E5D21A]" />
                            <span className="h-2.5 w-2.5 rounded-full bg-[#117A37]" />
                          </div>
                          <span className="text-[11px] font-mono text-[#B5A497]">
                            Sample worker log
                          </span>
                        </div>

                        <TerminalLogStream lines={WORKER_LOG_LINES} />
                      </div>

                      <div className="pt-4 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-[#B5A497]">
                        <span>Secret scanning: Vaultless</span>
                        <span>by FarukDev</span>
                      </div>
                    </div>

                    {/* Right real ClientReportView */}
                    <div className="lg:col-span-8 rounded-lg bg-[#FFFDF9] dark:bg-[#171210] text-[#2C1E18] dark:text-[#F5ECE2] p-3 sm:p-4 shadow-lg overflow-hidden">
                      <ClientReportView report={sampleReport} isSample />
                    </div>
                  </div>
                </div>
              </EditorialReveal>
            </div>
          </section>

          {/* 4. Interactive Numbered Lifecycle (Warm Sand Band) */}
          <LifecycleStepper />

          {/* 5. Access & Data Offset-Shadow Editorial Cards (Warm Cream Band) */}
          <AccessAndDataSection />

          {/* 6. Editorial FAQ (Warm Sand Band) */}
          <FaqSection />

          {/* 7. Full-Width Cobalt CTA Band */}
          <section className="relative bg-[#3D55C9] dark:bg-[#2C40A8] text-[#FFF4E8] py-20 md:py-24 overflow-hidden border-t border-[#2C1E18]/15">
            <pre
              aria-hidden="true"
              className="hidden lg:block absolute left-6 bottom-12 text-xs leading-tight font-mono text-[#FFF4E8]/45 select-none pointer-events-none"
            >
{`+
=
+ × =
÷ × + -
+ × × + = -
  ÷ + = × -`}
            </pre>
            <pre
              aria-hidden="true"
              className="hidden lg:block absolute right-6 top-20 text-xs leading-tight font-mono text-[#FFF4E8]/45 select-none pointer-events-none"
            >
{`    + - ÷
  + × ÷ + =
× + × + = ÷ +
  - + ×   = =`}
            </pre>

            <div className="max-w-3xl mx-auto px-6 relative z-10 text-center space-y-8">
              <EditorialReveal>
                <h2 className="font-serif text-4xl sm:text-5xl md:text-6xl font-light tracking-[-0.03em] leading-[1.04]">
                  Which client repo needs a checkup?
                </h2>
              </EditorialReveal>

              <EditorialReveal delay={0.12}>
                <div className="bg-[#FFF4E8] dark:bg-[#1A1513] text-[#2C1E18] dark:text-[#F5ECE2] p-6 sm:p-8 text-left shadow-[0_24px_50px_-20px_rgba(18,22,56,0.45)] space-y-6">
                  <p className="font-serif text-xl sm:text-2xl font-normal text-[#5E4B41] dark:text-[#B5A497]">
                    Connect your GitHub App for a real weekly fix list, or open the public demo with zero sign-in.
                  </p>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link
                        href="/demo"
                        className="px-3 py-1.5 text-xs border border-[#2C1E18]/25 dark:border-[#F5ECE2]/25 hover:border-[#2C1E18] dark:hover:border-[#F5ECE2] transition-colors"
                      >
                        Inspect sample fix list
                      </Link>
                      <Link
                        href="/demo"
                        className="px-3 py-1.5 text-xs border border-[#2C1E18]/25 dark:border-[#F5ECE2]/25 hover:border-[#2C1E18] dark:hover:border-[#F5ECE2] transition-colors"
                      >
                        Preview client report
                      </Link>
                    </div>

                    <Link
                      href="/login"
                      className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium bg-[#2C1E18] dark:bg-[#F5ECE2] text-[#FFF4E8] dark:text-[#171210] hover:bg-[#433027] dark:hover:bg-[#E9D9C9] active:scale-[0.98] transition-all shrink-0"
                    >
                      Connect GitHub →
                    </Link>
                  </div>
                </div>
              </EditorialReveal>
            </div>
          </section>
        </main>

        {/* 8. Editorial Footer */}
        <footer className="bg-[#FFF4E8] dark:bg-[#171210] paper-grain pt-16 pb-10 border-t border-[#2C1E18]/15 dark:border-[#F5ECE2]/15">
          <div className="max-w-6xl mx-auto px-6">
            <div className="grid md:grid-cols-12 gap-10 pb-12 border-b border-[#2C1E18]/15 dark:border-[#F5ECE2]/15">
              <div className="md:col-span-5 space-y-6">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 text-[#2C1E18] dark:text-[#F5ECE2]"
                >
                  <DevPulseLogoMark className="h-5 w-5" />
                  <span className="font-serif text-2xl font-medium tracking-tight">
                    DevPulse
                  </span>
                </Link>
                <InteractiveHoverLift className="inline-block">
                  <FooterEditorialGraphic className="w-56 sm:w-64 h-auto" />
                </InteractiveHoverLift>
              </div>

              <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm">
                <div className="space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6B574C] dark:text-[#B5A497]">
                    Product
                  </p>
                  <ul className="space-y-2 text-[#2C1E18] dark:text-[#F5ECE2]">
                    <li>
                      <Link href="/demo" className="hover:underline">
                        Interactive demo
                      </Link>
                    </li>
                    <li>
                      <Link href="/login" className="hover:underline">
                        Connect GitHub
                      </Link>
                    </li>
                    <li>
                      <a href="#workspace" className="hover:underline">
                        Weekly fix list
                      </a>
                    </li>
                    <li>
                      <a href="#report" className="hover:underline">
                        Client reports
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6B574C] dark:text-[#B5A497]">
                    Trust &amp; Data
                  </p>
                  <ul className="space-y-2 text-[#2C1E18] dark:text-[#F5ECE2]">
                    <li>
                      <a href="#security" className="hover:underline">
                        GitHub App scopes
                      </a>
                    </li>
                    <li>
                      <Link href="/privacy" className="hover:underline">
                        Privacy policy
                      </Link>
                    </li>
                    <li>
                      <Link href="/terms" className="hover:underline">
                        Terms of service
                      </Link>
                    </li>
                    <li>
                      <a href="#faq" className="hover:underline">
                        FAQ
                      </a>
                    </li>
                  </ul>
                </div>

                <div className="space-y-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#6B574C] dark:text-[#B5A497]">
                    Credits
                  </p>
                  <ul className="space-y-2 text-[#2C1E18] dark:text-[#F5ECE2]">
                    <li>
                      <a
                        href="https://github.com/1FarukDev/Vaultless"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        Vaultless by FarukDev
                      </a>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] font-mono text-[#6B574C] dark:text-[#B5A497]">
              <div className="flex items-center gap-4 flex-wrap">
                <span>DEVPULSE</span>
                <Link href="/privacy" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2]">
                  PRIVACY
                </Link>
                <Link href="/terms" className="hover:text-[#2C1E18] dark:hover:text-[#F5ECE2]">
                  TERMS
                </Link>
              </div>
              <div className="inline-flex items-center gap-2 px-2 py-0.5 bg-[#E9D9C9]/70 dark:bg-[#261E1A] border-l-2 border-[#E575A8] text-[#2C1E18] dark:text-[#F5ECE2]">
                Secret scanning by Vaultless (FarukDev)
              </div>
            </div>
          </div>
        </footer>
      </div>
    </LandingMotionProvider>
  )
}
