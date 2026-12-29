'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { RefreshCw } from 'lucide-react'
import FixList from '@/components/fix-list'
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
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Prioritized tasks generated from score deductions, security findings, and stale PRs/issues.
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={refreshTasks}
          disabled={loading}
        >
          <RefreshCw className={`h-3 w-3 mr-2 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Updating...' : 'Update Fix List'}
        </Button>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <FixList tasks={tasks} onUpdateStatus={updateStatus} />
    </div>
  )
}
