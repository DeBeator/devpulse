'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

export default function SyncRepoButton({
  repositoryId,
  disabled = false,
}: {
  repositoryId: string
  disabled?: boolean
}) {
  const [syncing, setSyncing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function triggerSync() {
    try {
      setSyncing(true)
      setError(null)
      setNotice(null)

      const res = await fetch(`/api/repositories/${repositoryId}/sync`, {
        method: 'POST',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to queue sync')
      }

      setNotice(
        data.queued
          ? 'Sync queued in background.'
          : 'Sync completed.'
      )
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to queue sync')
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
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {syncing ? 'Syncing…' : 'Sync now'}
      </button>
      {notice && <span className="text-[11px] font-mono text-status-info">{notice}</span>}
      {error && <span className="text-[11px] text-status-danger">{error}</span>}
    </div>
  )
}
