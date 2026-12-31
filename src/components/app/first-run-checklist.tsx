'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react'
import { SectionMarker } from './section-marker'
import { APP_EASE } from './motion'

export interface ChecklistStep {
  id: string
  label: string
  detail: string
  completed: boolean
  href: string
  actionLabel: string
}

export function FirstRunChecklist({
  steps,
}: {
  steps: ChecklistStep[]
}) {
  const [dismissed, setDismissed] = useState(false)
  const [saving, setSaving] = useState(false)

  const completedCount = steps.filter((s) => s.completed).length
  const allComplete = completedCount === steps.length
  const pct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0

  async function handleDismiss() {
    setDismissed(true)
    try {
      setSaving(true)
      await fetch('/api/settings/checklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dismissed: true }),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {!dismissed && (
        <motion.section
          aria-labelledby="first-run-checklist-heading"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
          transition={{ duration: 0.3, ease: APP_EASE }}
          className="border border-border bg-card overflow-hidden"
        >
          <div className="paper-grain px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <SectionMarker>First-run checklist</SectionMarker>
                <span className="text-xs font-mono text-muted-foreground tabular-nums">
                  {completedCount} of {steps.length} complete
                </span>
              </div>
              <h2
                id="first-run-checklist-heading"
                className="font-serif text-xl sm:text-2xl font-light tracking-[-0.015em]"
              >
                {allComplete
                  ? 'Setup complete — ready for client reporting'
                  : 'Get your first client repository live'}
              </h2>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleDismiss}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent/70 transition-colors self-start sm:self-auto shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Dismiss
            </button>
          </div>

          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-border/60 overflow-hidden"
          >
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.65, delay: 0.12, ease: APP_EASE }}
              className="h-full bg-status-good"
            />
          </div>

          <ul className="divide-y divide-border">
            {steps.map((step) => (
              <li
                key={step.id}
                className="group editorial-row px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-accent/25"
              >
                <div className="flex items-start gap-3 min-w-0">
                  {step.completed ? (
                    <CheckCircle2
                      className="h-4 w-4 text-status-good shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-medium ${
                        step.completed
                          ? 'line-through text-muted-foreground'
                          : 'text-foreground'
                      }`}
                    >
                      {step.label}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {step.detail}
                    </p>
                  </div>
                </div>

                {!step.completed ? (
                  <Link
                    href={step.href}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors self-start sm:self-auto shrink-0"
                  >
                    {step.actionLabel}
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                ) : (
                  <span className="text-[11px] font-mono text-status-good shrink-0">
                    Done
                  </span>
                )}
              </li>
            ))}
          </ul>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
