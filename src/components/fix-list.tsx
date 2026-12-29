'use client'

import { useState } from 'react'
import type { FixTaskItem, TaskSeverity } from '@/lib/tasks/builder'
import { ExternalLink, Check, X } from 'lucide-react'

interface FixListProps {
  tasks: FixTaskItem[]
  onUpdateStatus?: (task: FixTaskItem, status: 'done' | 'dismissed' | 'open') => Promise<void> | void
  interactiveSelection?: boolean
  readOnly?: boolean
}

const SEVERITY_STYLE: Record<TaskSeverity, string> = {
  critical: 'text-[#C2362B] dark:text-[#F07067] border-[#C2362B]/40 bg-[#C2362B]/8',
  high: 'text-[#A86400] dark:text-[#E5A54B] border-[#A86400]/40 bg-[#A86400]/8',
  medium: 'text-[#A86400] dark:text-[#E5A54B] border-[#A86400]/30 bg-[#A86400]/5',
  low: 'text-muted-foreground border-border bg-muted/40',
}

export default function FixList({
  tasks,
  onUpdateStatus,
  interactiveSelection = false,
  readOnly = false,
}: FixListProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(
    tasks[0]?.task_key ?? null
  )
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const openTasks = tasks.filter((t) => t.status === 'open')
  const closedTasks = tasks.filter((t) => t.status !== 'open')
  const selectedTask =
    tasks.find((t) => t.task_key === selectedKey) ?? openTasks[0] ?? tasks[0] ?? null

  async function handleStatus(task: FixTaskItem, nextStatus: 'done' | 'dismissed' | 'open') {
    if (!onUpdateStatus || readOnly) return
    try {
      setBusyKey(task.task_key)
      await onUpdateStatus(task, nextStatus)
    } finally {
      setBusyKey(null)
    }
  }

  if (tasks.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-4">
        Nothing needs fixing this week. All monitored checks look healthy.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border border-t border-b border-border">
        {openTasks.map((task) => {
          const isSelected = interactiveSelection && selectedTask?.task_key === task.task_key
          const isBusy = busyKey === task.task_key
          return (
            <li
              key={task.task_key}
              className={`py-3.5 px-3 transition-colors ${
                isSelected ? 'bg-muted/60' : 'hover:bg-muted/30'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium border rounded-sm ${SEVERITY_STYLE[task.severity]}`}
                    >
                      {task.severity}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {task.category.replace('_', ' ')}
                    </span>
                    {task.target_url && task.target_label && (
                      <a
                        href={task.target_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono text-[#2447D8] dark:text-[#7B9BFF] hover:underline"
                      >
                        {task.target_label}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {interactiveSelection ? (
                    <button
                      type="button"
                      onClick={() => setSelectedKey(task.task_key)}
                      className="text-left text-sm font-medium text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8]"
                    >
                      {task.title}
                    </button>
                  ) : (
                    <p className="text-sm font-medium text-foreground">{task.title}</p>
                  )}

                  {!interactiveSelection && (
                    <>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {task.reason}
                      </p>
                      <p className="text-xs font-medium text-muted-foreground">
                        {task.score_impact}
                      </p>
                    </>
                  )}
                </div>

                {!readOnly && onUpdateStatus && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(task, 'done')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-border rounded-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
                      aria-label={`Mark "${task.title}" done`}
                    >
                      <Check className="h-3 w-3 text-[#1D7A4C] dark:text-[#4CC38A]" />
                      Done
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(task, 'dismissed')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-border rounded-sm text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2447D8] disabled:opacity-50"
                      aria-label={`Dismiss "${task.title}"`}
                    >
                      <X className="h-3 w-3" />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {interactiveSelection && selectedTask && (
        <div className="border-l-2 border-[#2447D8] dark:border-[#7B9BFF] pl-3.5 py-1 space-y-1">
          <p className="text-xs font-medium text-foreground">
            Why this affects the score
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {selectedTask.reason}
          </p>
          <p className="text-xs font-medium text-foreground">
            {selectedTask.score_impact}
          </p>
        </div>
      )}

      {closedTasks.length > 0 && !interactiveSelection && (
        <div className="space-y-2 pt-2">
          <p className="text-xs font-medium text-muted-foreground">
            Completed or dismissed ({closedTasks.length})
          </p>
          <ul className="divide-y divide-border/60 border-t border-border/60">
            {closedTasks.map((task) => (
              <li
                key={task.task_key}
                className="py-2 flex items-center justify-between gap-2 text-xs text-muted-foreground"
              >
                <span className="line-through truncate">{task.title}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span>{task.status}</span>
                  {!readOnly && onUpdateStatus && (
                    <button
                      type="button"
                      onClick={() => handleStatus(task, 'open')}
                      className="underline hover:text-foreground"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
