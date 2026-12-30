'use client'

import { Check, ChevronRight, ExternalLink, X } from 'lucide-react'
import type { DrawerTask } from './evidence-drawer'
import { SeverityBadge } from './status-badge'

interface TaskRowProps {
  task: DrawerTask
  showRepo?: boolean
  onInspect: (task: DrawerTask) => void
  onUpdateStatus?: (
    task: DrawerTask,
    status: 'done' | 'dismissed' | 'open'
  ) => Promise<void> | void
  busy?: boolean
}

export function TaskRow({
  task,
  showRepo = false,
  onInspect,
  onUpdateStatus,
  busy = false,
}: TaskRowProps) {
  return (
    <li className="px-4 py-3.5 hover:bg-accent/30 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <SeverityBadge severity={task.severity} />
            {showRepo && task.repository_name && (
              <span className="text-xs font-mono text-muted-foreground">
                {task.repository_name}
              </span>
            )}
            <span className="text-xs font-mono text-muted-foreground">
              {task.category.replace('_', ' ')}
            </span>
            {task.target_url && task.target_label && (
              <a
                href={task.target_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-mono text-status-info hover:underline"
              >
                {task.target_label}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={() => onInspect(task)}
            className="text-left group inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:text-status-info transition-colors"
          >
            <span className="group-hover:underline underline-offset-4">
              {task.title}
            </span>
            <ChevronRight
              className="h-3.5 w-3.5 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
          </button>

          <p className="text-xs font-mono text-muted-foreground">
            {task.score_impact}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onInspect(task)}
            className="inline-flex items-center justify-center min-h-[44px] px-3 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors"
          >
            Evidence
          </button>
          {onUpdateStatus && task.status === 'open' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => onUpdateStatus(task, 'done')}
                aria-label={`Mark "${task.title}" done`}
                className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                <Check className="h-3.5 w-3.5 text-status-good" aria-hidden="true" />
                Done
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onUpdateStatus(task, 'dismissed')}
                aria-label={`Dismiss "${task.title}"`}
                className="inline-flex items-center justify-center gap-1 min-h-[44px] px-3 py-2 text-xs font-medium border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Dismiss
              </button>
            </>
          )}
        </div>
      </div>
    </li>
  )
}
