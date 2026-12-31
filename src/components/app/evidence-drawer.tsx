'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ExternalLink, RotateCcw, X } from 'lucide-react'
import type { FixTaskItem } from '@/lib/tasks/builder'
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
  busy?: boolean
}

export function EvidenceDrawer({
  task,
  onClose,
  onUpdateStatus,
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

  useEffect(() => {
    if (!task) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [task, onClose])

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
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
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
