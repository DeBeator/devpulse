'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react'
import { SectionMarker } from './section-marker'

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

  if (dismissed) return null

  const completedCount = steps.filter((s) => s.completed).length
  const allComplete = completedCount === steps.length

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
    <section
      aria-labelledby="first-run-checklist-heading"
      className="border border-border bg-card"
    >
      <div className="paper-grain px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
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

      <ul className="divide-y divide-border">
        {steps.map((step) => (
          <li
            key={step.id}
            className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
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
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="text-[11px] font-mono text-status-good shrink-0">
                Done
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
