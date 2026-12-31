'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence } from 'framer-motion'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { TaskRow } from '@/components/app/task-row'
import { EvidenceDrawer, type DrawerTask } from '@/components/app/evidence-drawer'
import { AppStatePanel } from '@/components/app/status-badge'
import { EmptyState } from '@/components/app/empty-state'

export default function OverviewFixList({
  initialTasks,
}: {
  initialTasks: DrawerTask[]
}) {
  const [tasks, setTasks] = useState<DrawerTask[]>(initialTasks)
  const [selectedTask, setSelectedTask] = useState<DrawerTask | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const openTasks = tasks.filter((t) => t.status === 'open')

  async function updateStatus(
    task: DrawerTask,
    status: 'done' | 'dismissed' | 'open'
  ) {
    if (!task.id || !task.repository_id) return
    try {
      setBusyKey(task.task_key)
      setError(null)
      const res = await fetch(
        `/api/repositories/${task.repository_id}/tasks/${task.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to update task')
      }
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? { ...item, status, snoozed_until: null, snooze_reason: null }
            : item
        )
      )
      setSelectedTask((prev) =>
        prev && prev.id === task.id
          ? { ...prev, status, snoozed_until: null, snooze_reason: null }
          : prev
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task')
    } finally {
      setBusyKey(null)
    }
  }

  async function snoozeTask(
    task: DrawerTask,
    snoozedUntil: string,
    snoozeReason: string
  ) {
    if (!task.id || !task.repository_id) return
    try {
      setBusyKey(task.task_key)
      setError(null)
      const res = await fetch(
        `/api/repositories/${task.repository_id}/tasks/${task.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: 'snoozed',
            snoozed_until: snoozedUntil,
            snooze_reason: snoozeReason,
          }),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to snooze task')
      }
      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? {
                ...item,
                status: 'snoozed',
                snoozed_until: data.task?.snoozed_until ?? snoozedUntil,
                snooze_reason: data.task?.snooze_reason ?? snoozeReason,
              }
            : item
        )
      )
      setSelectedTask((prev) =>
        prev && prev.id === task.id
          ? {
              ...prev,
              status: 'snoozed',
              snoozed_until: data.task?.snoozed_until ?? snoozedUntil,
              snooze_reason: data.task?.snooze_reason ?? snoozeReason,
            }
          : prev
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to snooze task')
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not update fix task"
          description={error}
        />
      )}

      {openTasks.length === 0 ? (
        <EmptyState
          tone="good"
          icon={<CheckCircle2 className="h-5 w-5 text-status-good" aria-hidden="true" />}
          title="No open fixes right now"
          description="Nothing urgent across your connected repositories. Open any repository below to recalculate its score or refresh its fix list."
        />
      ) : (
        <ul className="border-t border-b border-border divide-y divide-border bg-card overflow-hidden">
          <AnimatePresence initial={false} mode="popLayout">
            {openTasks.map((task) => (
              <TaskRow
                key={task.id ?? `${task.repository_id}-${task.task_key}`}
                task={task}
                showRepo
                onInspect={setSelectedTask}
                onUpdateStatus={updateStatus}
                busy={busyKey === task.task_key}
              />
            ))}
          </AnimatePresence>
        </ul>
      )}

      <EvidenceDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onUpdateStatus={updateStatus}
        onSnooze={snoozeTask}
        busy={Boolean(selectedTask && busyKey === selectedTask.task_key)}
      />
    </div>
  )
}
