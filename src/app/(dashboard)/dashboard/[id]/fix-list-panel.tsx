'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react'
import FixList from '@/components/fix-list'
import { AppStatePanel } from '@/components/app/status-badge'
import type { FixTaskItem } from '@/lib/tasks/builder'

interface FixListPanelProps {
  repositoryId: string
  initialTasks: FixTaskItem[]
}

export default function FixListPanel({
  repositoryId,
  initialTasks,
}: FixListPanelProps) {
  const [tasks, setTasks] = useState<FixTaskItem[]>(initialTasks)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function refreshTasks() {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`/api/repositories/${repositoryId}/tasks`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to build fix list')
      setTasks(data.tasks ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build fix list')
    } finally {
      setLoading(false)
    }
  }

  async function updateStatus(
    task: FixTaskItem,
    status: 'done' | 'dismissed' | 'open'
  ) {
    if (!task.id) return
    setError(null)
    const res = await fetch(
      `/api/repositories/${repositoryId}/tasks/${task.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      }
    )
    const data = await res.json()
    if (!res.ok) {
      setError(data.error ?? 'Failed to update task')
      return
    }
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, status } : item))
    )
  }

  return (
    <div className="border border-border bg-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div>
          <h2 className="font-serif text-xl font-normal">Weekly fix list</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Prioritized tasks built from score deductions, open security findings, and stale PRs or issues.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshTasks}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Updating…' : 'Update Fix List'}
        </button>
      </div>

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not update fix list"
          description={error}
          action={
            <button
              type="button"
              onClick={refreshTasks}
              className="px-3 py-1.5 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {tasks.length === 0 ? (
        <AppStatePanel
          tone="good"
          icon={<CheckCircle2 className="h-4 w-4 text-status-good" aria-hidden="true" />}
          title="No open fixes right now"
          description="Nothing needs fixing this week, or the fix list has not been generated since the latest sync."
          action={
            <button
              type="button"
              onClick={refreshTasks}
              disabled={loading}
              className="px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? 'Updating…' : 'Update Fix List'}
            </button>
          }
        />
      ) : (
        <FixList tasks={tasks} onUpdateStatus={updateStatus} />
      )}
    </div>
  )
}
