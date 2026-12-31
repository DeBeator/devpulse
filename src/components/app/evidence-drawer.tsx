'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Clock, ExternalLink, RotateCcw, X } from 'lucide-react'
import type { FixTaskItem } from '@/lib/tasks/builder'
import { formatUtcDate } from '@/lib/utils'
import { SeverityBadge } from './status-badge'
import { SectionMarker } from './section-marker'

export interface DrawerTask extends FixTaskItem {
  repository_id?: string
  repository_name?: string
}

interface EvidenceDrawerProps {
  task: DrawerTask | null
  onClose: () => void
  onUpdateStatus?: (
    task: DrawerTask,
    status: 'done' | 'dismissed' | 'open'
  ) => Promise<void> | void
  onSnooze?: (
    task: DrawerTask,
    snoozedUntil: string,
    snoozeReason: string
  ) => Promise<void> | void
  busy?: boolean
}

function defaultSnoozeDate(): string {
  const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

function minSnoozeDate(): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

export function EvidenceDrawer({
  task,
  onClose,
  onUpdateStatus,
  onSnooze,
  busy = false,
}: EvidenceDrawerProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const currentTab = searchParams.get('tab')
  const isAlreadyOnRepoFixList = Boolean(
    task?.repository_id &&
      pathname === `/dashboard/${task.repository_id}` &&
      (!currentTab || currentTab === 'fix-list')
  )

  const [snoozeForKey, setSnoozeForKey] = useState<string | null>(null)
  const [snoozeDate, setSnoozeDate] = useState(defaultSnoozeDate)
  const [snoozeReason, setSnoozeReason] = useState('')
  const [snoozeError, setSnoozeError] = useState<string | null>(null)

  const showSnoozeForm = Boolean(task && snoozeForKey === task.task_key)

  useEffect(() => {
    if (!task) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [task, onClose])

  async function handleSnoozeSubmit(e: FormEvent) {
    e.preventDefault()
    if (!task || !onSnooze) return
    const trimmed = snoozeReason.trim()
    if (!trimmed) {
      setSnoozeError('Add a brief reason for snoozing this task.')
      return
    }
    if (!snoozeDate) {
      setSnoozeError('Pick a wake-up date.')
      return
    }
    setSnoozeError(null)
    await onSnooze(task, snoozeDate, trimmed)
    setSnoozeForKey(null)
  }

  return (
    <AnimatePresence>
      {task && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="evidence-drawer-title"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 bg-foreground/35 backdrop-blur-[1px]"
          />

          {/* Panel: bottom sheet on mobile (< sm), right slide-over on sm+ */}
          <motion.div
            initial={{ opacity: 0, x: 28, y: 12 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: 24, y: 12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:max-w-lg max-h-[86dvh] sm:max-h-none sm:h-full bg-card border-t sm:border-t-0 sm:border-l border-border flex flex-col overflow-hidden"
          >
            {/* Mobile drag handle visual cue */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <span className="h-1 w-10 bg-border" aria-hidden="true" />
            </div>

            {/* Header */}
            <div className="paper-grain px-5 py-4 border-b border-border flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <SeverityBadge severity={task.severity} />
                  <span className="text-xs font-mono text-muted-foreground">
                    {task.category.replace('_', ' ')}
                  </span>
                  {task.repository_name && (
                    <span className="text-xs font-mono text-muted-foreground truncate">
                      · {task.repository_name}
                    </span>
                  )}
                </div>
                <h2
                  id="evidence-drawer-title"
                  className="font-serif text-2xl font-light tracking-[-0.02em] leading-snug text-foreground"
                >
                  {task.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close details"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 inline-flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors shrink-0"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
              <section className="space-y-2">
                <SectionMarker>Why it matters</SectionMarker>
                <p className="text-sm text-foreground leading-relaxed">
                  {task.reason}
                </p>
              </section>

              <section className="space-y-2.5">
                <SectionMarker>Evidence &amp; score impact</SectionMarker>
                <dl className="border-t border-b border-border divide-y divide-border text-xs">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-muted-foreground">Score impact</dt>
                    <dd className="font-mono text-foreground text-right">
                      {task.score_impact}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-muted-foreground">Category</dt>
                    <dd className="font-mono text-foreground capitalize">
                      {task.category.replace('_', ' ')}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="font-mono text-muted-foreground">Status</dt>
                    <dd className="font-mono text-foreground capitalize">
                      {task.status}
                    </dd>
                  </div>
                  {task.status === 'snoozed' && task.snoozed_until && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="font-mono text-muted-foreground">Snoozed until</dt>
                      <dd className="font-mono text-status-warn text-right">
                        {formatUtcDate(task.snoozed_until)}
                      </dd>
                    </div>
                  )}
                  {task.status === 'snoozed' && task.snooze_reason && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="font-mono text-muted-foreground">Snooze reason</dt>
                      <dd className="text-foreground text-right">
                        {task.snooze_reason}
                      </dd>
                    </div>
                  )}
                  {task.target_label && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="font-mono text-muted-foreground">Reference</dt>
                      <dd className="font-mono text-foreground break-all text-right">
                        {task.target_label}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>

              {showSnoozeForm && task.status === 'open' && onSnooze && (
                <form
                  onSubmit={handleSnoozeSubmit}
                  className="border border-border bg-background/70 p-4 space-y-3"
                >
                  <SectionMarker>Snooze task</SectionMarker>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="snooze-date"
                      className="block text-xs font-mono text-muted-foreground"
                    >
                      Snooze until
                    </label>
                    <input
                      id="snooze-date"
                      type="date"
                      min={minSnoozeDate()}
                      value={snoozeDate}
                      onChange={(e) => setSnoozeDate(e.target.value)}
                      required
                      className="w-full min-h-[40px] px-2.5 text-xs font-mono border border-input bg-card text-foreground"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="snooze-reason"
                      className="block text-xs font-mono text-muted-foreground"
                    >
                      Reason
                    </label>
                    <input
                      id="snooze-reason"
                      type="text"
                      maxLength={300}
                      value={snoozeReason}
                      onChange={(e) => setSnoozeReason(e.target.value)}
                      placeholder="e.g. Waiting for client sign-off next sprint"
                      required
                      className="w-full min-h-[40px] px-2.5 text-xs border border-input bg-card text-foreground placeholder:text-muted-foreground"
                    />
                  </div>
                  {snoozeError && (
                    <p className="text-xs text-status-danger">{snoozeError}</p>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm snooze
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSnoozeForKey(null)
                        setSnoozeError(null)
                      }}
                      className="inline-flex items-center justify-center min-h-[40px] px-3 text-xs font-medium border border-border bg-card text-muted-foreground hover:text-foreground"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {task.repository_id && !isAlreadyOnRepoFixList && (
                <div className="pt-1">
                  <Link
                    href={`/dashboard/${task.repository_id}?tab=fix-list`}
                    onClick={onClose}
                    className="inline-flex items-center min-h-[44px] text-xs font-medium text-status-info hover:underline underline-offset-4"
                  >
                    Open repository fix list →
                  </Link>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-4 border-t border-border bg-background/70 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                {onUpdateStatus && task.status === 'open' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateStatus(task, 'done')}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Mark done
                    </button>
                    {onSnooze && !showSnoozeForm && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setSnoozeDate(defaultSnoozeDate())
                          setSnoozeReason('')
                          setSnoozeError(null)
                          setSnoozeForKey(task.task_key)
                        }}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Snooze
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateStatus(task, 'dismissed')}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Dismiss
                    </button>
                  </>
                )}

                {onUpdateStatus && task.status !== 'open' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateStatus(task, 'open')}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reopen task
                  </button>
                )}
              </div>

              {task.target_url && (
                <a
                  href={task.target_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
                >
                  Open on GitHub
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
