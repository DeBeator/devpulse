'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { notifyJobStarted } from '@/components/app/job-progress'

export default function SyncRepoButton({
  repositoryId,
  disabled = false,
}: {
  repositoryId: string
  disabled?: boolean
}) {
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function triggerSync() {
    try {
      setSyncing(true)
      setError(null)

      const res = await fetch(`/api/repositories/${repositoryId}/sync`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to start sync')
      }

      notifyJobStarted(repositoryId, 'sync')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start sync')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="inline-flex flex-col items-start sm:items-end gap-1">
      <button
        type="button"
        disabled={syncing || disabled}
        onClick={triggerSync}
        className="group inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 transition-transform duration-300 ${
            syncing
              ? 'animate-spin motion-reduce:animate-none'
              : 'group-hover:rotate-45'
          }`}
          aria-hidden="true"
        />
        {syncing ? 'Starting…' : 'Sync now'}
      </button>
      {error && <span className="text-[11px] text-status-danger">{error}</span>}
    </div>
  )
}
