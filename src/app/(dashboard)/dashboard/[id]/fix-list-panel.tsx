'use client'

import { useState } from 'react'
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react'
import { AppStatePanel } from '@/components/app/status-badge'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { TaskRow } from '@/components/app/task-row'
import { EvidenceDrawer, type DrawerTask } from '@/components/app/evidence-drawer'
import type { FixTaskItem } from '@/lib/tasks/builder'

interface FixListPanelProps {
  repositoryId: string
  repoFullName: string
  initialTasks: FixTaskItem[]
}

export default function FixListPanel({
  repositoryId,
  repoFullName,
  initialTasks,
}: FixListPanelProps) {
  const [tasks, setTasks] = useState<FixTaskItem[]>(initialTasks)
  const [selectedTask, setSelectedTask] = useState<DrawerTask | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openTasks = tasks.filter((t) => t.status === 'open')
  const closedTasks = tasks.filter((t) => t.status !== 'open')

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
    task: DrawerTask,
    status: 'done' | 'dismissed' | 'open'
  ) {
    if (!task.id) return
    try {
      setBusyKey(task.task_key)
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
        throw new Error(data.error ?? 'Failed to update task')
      }
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? { ...item, status } : item))
      )
      setSelectedTask((prev) =>
        prev && prev.id === task.id ? { ...prev, status } : prev
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task')
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <SectionMarker>Prioritized maintenance</SectionMarker>
          <h2 className="font-serif text-2xl font-light tracking-[-0.015em]">
            Weekly fix list
          </h2>
          <p className="text-xs text-muted-foreground">
            Select any task to open evidence, score impact, and its GitHub link.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshTasks}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors self-start sm:self-auto shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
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
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {openTasks.length === 0 ? (
        <EmptyState
          tone="good"
          icon={<CheckCircle2 className="h-5 w-5 text-status-good" aria-hidden="true" />}
          title="No open fixes right now"
          description="Nothing needs fixing this week, or the fix list has not been refreshed since the latest sync."
          action={
            <button
              type="button"
              onClick={refreshTasks}
              disabled={loading}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? 'Updating…' : 'Update Fix List'}
            </button>
          }
        />
      ) : (
        <ul className="border-t border-b border-border divide-y divide-border bg-card">
          {openTasks.map((task) => (
            <TaskRow
              key={task.id ?? task.task_key}
              task={{
                ...task,
                repository_id: repositoryId,
                repository_name: repoFullName,
              }}
              onInspect={setSelectedTask}
              onUpdateStatus={updateStatus}
              busy={busyKey === task.task_key}
            />
          ))}
        </ul>
      )}

      {closedTasks.length > 0 && (
        <div className="space-y-2 pt-2">
          <p className="text-xs font-mono text-muted-foreground">
            Completed or dismissed ({closedTasks.length})
          </p>
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {closedTasks.map((task) => (
              <li
                key={task.id ?? task.task_key}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-muted-foreground"
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedTask({
                      ...task,
                      repository_id: repositoryId,
                      repository_name: repoFullName,
                    })
                  }
                  className="line-through truncate text-left hover:text-foreground transition-colors"
                >
                  {task.title}
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono">{task.status}</span>
                  <button
                    type="button"
                    disabled={busyKey === task.task_key}
                    onClick={() =>
                      updateStatus(
                        {
                          ...task,
                          repository_id: repositoryId,
                          repository_name: repoFullName,
                        },
                        'open'
                      )
                    }
                    className="min-h-[44px] px-2 underline hover:text-foreground disabled:opacity-50"
                  >
                    Reopen
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <EvidenceDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdateStatus={updateStatus}
        busy={Boolean(selectedTask && busyKey === selectedTask.task_key)}
      />
    </div>
  )
}
