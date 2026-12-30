'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
} from 'framer-motion'
import { SCORE_WEIGHTS } from '@/lib/health/scoring'
import { EDITORIAL_EASE, EditorialReveal } from './motion-primitives'

type StepId = 'connect' | 'scan' | 'fix' | 'report'

const STEPS: Array<{
  num: string
  id: StepId
  label: string
  headline: string
  summary: string
}> = [
  {
    num: '01',
    id: 'connect',
    label: 'Connect',
    headline: 'Install the read-only GitHub App on client repositories.',
    summary:
      'Pick only the repositories you maintain. DevPulse mints short-lived installation tokens on the server and never stores user OAuth access tokens.',
  },
  {
    num: '02',
    id: 'scan',
    label: 'Scan',
    headline: 'Sync activity incrementally and scan for leaked secrets with Vaultless.',
    summary:
      'A background job queue syncs commits, PR reviews, issues, and releases within rate limits. Vaultless scans files in memory without storing source lines.',
  },
  {
    num: '03',
    id: 'fix',
    label: 'Fix',
    headline: 'Work through a deterministic score and prioritized weekly fix list.',
    summary:
      'Every deduction maps to a concrete task with a plain reason and a direct link to the PR, issue, or file. Mark items done or dismissed as you ship.',
  },
  {
    num: '04',
    id: 'report',
    label: 'Report',
    headline: 'Send a redacted maintenance report link straight to the client.',
    summary:
      'Generate an expiring, revocable, noindex URL showing the health score, 5-week trend, completed work, and open items — with zero secrets or commit logs.',
  },
]

const SCORE_ROWS: Array<{
  key: keyof typeof SCORE_WEIGHTS
  label: string
  detail: string
}> = [
  {
    key: 'activity',
    label: 'Activity',
    detail: '30-day commit cadence and days since the last commit.',
  },
  {
    key: 'pull_requests',
    label: 'Pull Requests',
    detail: 'Stale PRs (>14 days), merge rate, merge speed, and real review/approval activity.',
  },
  {
    key: 'security',
    label: 'Security',
    detail: 'Open Vaultless findings. Unscanned repos show "Not scanned" and reweight the other 6 categories.',
  },
  {
    key: 'issues',
    label: 'Issues',
    detail: 'Resolution rate and open issues older than 30 days.',
  },
  {
    key: 'releases',
    label: 'Releases',
    detail: 'Days since the latest non-prerelease tag and release cadence.',
  },
  {
    key: 'contributors',
    label: 'Contributors',
    detail: 'Active contributor count and single-author concentration (>90%).',
  },
  {
    key: 'documentation',
    label: 'Documentation',
    detail: 'Verified via the GitHub API to confirm a README exists.',
  },
]

export default function LifecycleStepper() {
  const sectionRef = useRef<HTMLElement>(null)
  const [activeId, setActiveId] = useState<StepId>('connect')
  const activeStep = STEPS.find((s) => s.id === activeId) ?? STEPS[0]

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  })

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  })

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return
    const idx = Math.min(STEPS.length - 1, Math.max(0, Math.floor(latest * STEPS.length)))
    const nextId = STEPS[idx]?.id
    if (nextId && nextId !== activeId) {
      setActiveId(nextId)
    }
  })

  function handleStepClick(stepId: StepId, index: number) {
    setActiveId(stepId)
    if (typeof window === 'undefined' || window.innerWidth < 1024 || !sectionRef.current) {
      return
    }
    const rect = sectionRef.current.getBoundingClientRect()
    const sectionTop = window.scrollY + rect.top
    const scrollable = Math.max(1, sectionRef.current.offsetHeight - window.innerHeight)
    const targetY = sectionTop + ((index + 0.12) / STEPS.length) * scrollable
    window.scrollTo({ top: targetY, behavior: 'smooth' })
  }

  return (
    <section
      ref={sectionRef}
      id="workflow"
      className="relative bg-[#E9D9C9] dark:bg-[#211A17] paper-grain border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12 lg:h-[320vh]"
    >
      <div className="py-20 lg:py-0 lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] lg:flex lg:items-center">
        <div className="w-full max-w-6xl mx-auto px-6">
          <EditorialReveal className="max-w-2xl mb-10">
            <h2 className="font-serif text-4xl sm:text-5xl font-light tracking-[-0.025em] leading-[1.06] text-[#2C1E18] dark:text-[#F5ECE2]">
              One workflow for every client repo you maintain.
            </h2>
            <p className="text-base text-[#5E4B41] dark:text-[#B5A497] mt-3 leading-relaxed">
              From connecting a repository to handing the client a clean weekly update, every step is transparent and verifiable.
            </p>
          </EditorialReveal>

          <div className="grid lg:grid-cols-12 gap-10 items-start">
            {/* Left numbered vertical stepper with scroll-linked progress & sliding ink bar */}
            <div className="lg:col-span-4">
              <div
                className="relative space-y-1 border-l border-[#2C1E18]/20 dark:border-[#F5ECE2]/20"
                role="tablist"
                aria-label="DevPulse workflow steps"
              >
                {/* Continuous scroll progress indicator along the rail */}
                <motion.span
                  aria-hidden="true"
                  style={{ scaleY: smoothProgress, transformOrigin: 'top' }}
                  className="hidden lg:block absolute left-[-1px] top-0 bottom-0 w-[1.5px] bg-[#2C1E18]/45 dark:bg-[#F5ECE2]/45 pointer-events-none"
                />

                {STEPS.map((step, index) => {
                  const active = step.id === activeId
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleStepClick(step.id, index)}
                      className={`relative w-full text-left pl-5 py-3 transition-colors flex items-baseline gap-3 ${
                        active
                          ? 'text-[#2C1E18] dark:text-[#F5ECE2]'
                          : 'text-[#2C1E18]/45 dark:text-[#F5ECE2]/40 hover:text-[#2C1E18]/75 dark:hover:text-[#F5ECE2]/75'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="lifecycle-active-bar"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          aria-hidden="true"
                          className="absolute left-[-1.5px] top-1 bottom-1 w-[3px] bg-[#2C1E18] dark:bg-[#F5ECE2]"
                        />
                      )}
                      <span className="text-xs font-mono tabular-nums">{step.num}</span>
                      <span className="font-serif text-2xl sm:text-3xl font-normal tracking-tight">
                        {step.label}
                      </span>
                    </button>
                  )
                })}
              </div>

              <p className="hidden lg:block mt-5 pl-5 text-[11px] font-mono text-[#6B574C] dark:text-[#B5A497]">
                Scroll or click to step through
              </p>

              <pre
                aria-hidden="true"
                className="hidden lg:block pt-6 pl-5 text-[11px] leading-tight font-mono text-[#2C1E18]/30 dark:text-[#F5ECE2]/25 select-none"
              >
{`  + -
  ÷ × +
    = + - ÷
    × + = - + ×`}
              </pre>
            </div>

            {/* Right live detail panel */}
            <div className="lg:col-span-8 space-y-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStep.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <p className="text-base font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                      {activeStep.headline}
                    </p>
                    <p className="text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                      {activeStep.summary}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#2C1E18]/15 dark:border-[#F5ECE2]/15 bg-[#FFFDF9] dark:bg-[#171210] shadow-[0_18px_45px_-22px_rgba(44,30,24,0.22)] p-5 sm:p-6">
                    {activeId === 'connect' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 pb-3">
                          <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                            GitHub App · Read-only permissions
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-[#117A37]/15 text-[#117A37] dark:text-[#4CC38A]">
                            No write access
                          </span>
                        </div>
                        <ul className="divide-y divide-[#2C1E18]/10 dark:divide-[#F5ECE2]/10 text-sm">
                          {[
                            ['Metadata', 'Read-only', 'Repository name, default branch, and visibility'],
                            ['Contents', 'Read-only', 'README check and in-memory Vaultless scan'],
                            ['Pull requests', 'Read-only', 'Stale PRs, merge time, reviews, and approvals'],
                            ['Issues', 'Read-only', 'Resolution rate and stale issue detection'],
                            ['Email addresses', 'Read-only', 'Account sign-in via GitHub'],
                          ].map(([scope, access, desc]) => (
                            <li
                              key={scope}
                              className="py-2.5 grid sm:grid-cols-12 gap-1 sm:gap-3 items-baseline"
                            >
                              <span className="sm:col-span-3 font-mono text-xs font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                                {scope}
                              </span>
                              <span className="sm:col-span-2 text-xs font-mono text-[#117A37] dark:text-[#4CC38A]">
                                {access}
                              </span>
                              <span className="sm:col-span-7 text-xs text-[#5E4B41] dark:text-[#B5A497]">
                                {desc}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeId === 'scan' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 pb-3">
                          <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                            Background job queue + Vaultless
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-[#E9673B]/15 text-[#B5421B] dark:text-[#F39675]">
                            In-memory scan
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-4 text-sm">
                          <div className="p-4 border border-[#2C1E18]/12 dark:border-[#F5ECE2]/12 bg-[#FBF4EC] dark:bg-[#1E1815] space-y-1.5">
                            <p className="font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                              Vaultless by FarukDev
                            </p>
                            <p className="text-xs text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                              Files are streamed and scanned in memory, then discarded. DevPulse stores only file path, line number, secret type, and severity — never the source line or secret value.
                            </p>
                          </div>
                          <div className="p-4 border border-[#2C1E18]/12 dark:border-[#F5ECE2]/12 bg-[#FBF4EC] dark:bg-[#1E1815] space-y-1.5">
                            <p className="font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                              Honest partial scan handling
                            </p>
                            <p className="text-xs text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                              If a scan hits file or size limits, DevPulse flags it as capped and never auto-resolves previously open findings until a full scan completes.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeId === 'fix' && (
                      <div className="space-y-3" id="score">
                        <div className="flex items-center justify-between border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 pb-3">
                          <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                            Deterministic health score weights (100%)
                          </span>
                          <span className="text-[11px] font-mono text-[#6B574C] dark:text-[#B5A497]">
                            From scoring engine
                          </span>
                        </div>
                        <div className="divide-y divide-[#2C1E18]/10 dark:divide-[#F5ECE2]/10">
                          {SCORE_ROWS.map((row, i) => {
                            const pct = Math.round(SCORE_WEIGHTS[row.key] * 100)
                            return (
                              <div
                                key={row.key}
                                className="py-2 grid sm:grid-cols-12 gap-1.5 sm:gap-4 items-center"
                              >
                                <div className="sm:col-span-4 space-y-1">
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-sm font-medium text-[#2C1E18] dark:text-[#F5ECE2]">
                                      {row.label}
                                    </span>
                                    <span className="text-xs font-mono tabular-nums text-[#3D55C9] dark:text-[#7B9BFF]">
                                      {pct}%
                                    </span>
                                  </div>
                                  <div className="h-1 bg-[#E9D9C9]/70 dark:bg-[#2C231E] overflow-hidden">
                                    <motion.div
                                      initial={{ scaleX: 0 }}
                                      animate={{ scaleX: 1 }}
                                      transition={{
                                        duration: 0.45,
                                        delay: i * 0.045,
                                        ease: EDITORIAL_EASE,
                                      }}
                                      style={{
                                        width: `${pct * 4}%`,
                                        transformOrigin: 'left center',
                                      }}
                                      className="h-full bg-[#3D55C9] dark:bg-[#7B9BFF]"
                                    />
                                  </div>
                                </div>
                                <p className="sm:col-span-8 text-xs text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                                  {row.detail}
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {activeId === 'report' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 pb-3">
                          <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                            Redacted client link + optional weekly email
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-[#3D55C9]/15 text-[#3D55C9] dark:text-[#7B9BFF]">
                            noindex · revocable
                          </span>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-4 text-xs">
                          <div className="p-4 border border-[#2C1E18]/12 dark:border-[#F5ECE2]/12 bg-[#FBF4EC] dark:bg-[#1E1815] space-y-2">
                            <p className="font-mono font-medium text-[#117A37] dark:text-[#4CC38A]">
                              Included in client report
                            </p>
                            <ul className="space-y-1 text-[#5E4B41] dark:text-[#B5A497]">
                              <li>• Overall score and 5-week trend</li>
                              <li>• Category scores (or &ldquo;Not scanned&rdquo;)</li>
                              <li>• Completed maintenance tasks</li>
                              <li>• High-level open items by severity</li>
                            </ul>
                          </div>
                          <div className="p-4 border border-[#2C1E18]/12 dark:border-[#F5ECE2]/12 bg-[#FBF4EC] dark:bg-[#1E1815] space-y-2">
                            <p className="font-mono font-medium text-[#C2362B] dark:text-[#F07067]">
                              Always redacted
                            </p>
                            <ul className="space-y-1 text-[#5E4B41] dark:text-[#B5A497]">
                              <li>• Secret values or source previews</li>
                              <li>• File paths of security findings</li>
                              <li>• Internal commit messages</li>
                              <li>• Contributor email addresses</li>
                            </ul>
                          </div>
                        </div>
                        <div className="pt-1 flex items-center justify-between gap-3 flex-wrap">
                          <p className="text-xs text-[#5E4B41] dark:text-[#B5A497]">
                            Opt-in weekly digest emails include one-click unsubscribe.
                          </p>
                          <Link
                            href="/demo"
                            className="text-xs font-medium text-[#2C1E18] dark:text-[#F5ECE2] underline underline-offset-4 hover:text-[#3D55C9] dark:hover:text-[#7B9BFF]"
                          >
                            Inspect a sample report →
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
