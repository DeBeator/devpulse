'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function DisconnectRepoButton({
  repositoryId,
  repoFullName,
  onDisconnected,
}: {
  repositoryId: string
  repoFullName: string
  onDisconnected?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleDisconnect() {
    try {
      setDeleting(true)
      setError(null)
      const res = await fetch(`/api/repositories/${repositoryId}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to disconnect')
      if (onDisconnected) {
        onDisconnected()
      } else {
        router.push('/repositories')
        router.refresh()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect')
      setDeleting(false)
    }
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex items-center px-3 py-1.5 text-xs font-medium border border-status-danger-border text-status-danger bg-card hover:bg-status-danger-bg transition-colors"
      >
        Disconnect
      </button>
    )
  }

  return (
    <div className="border border-status-danger-border bg-status-danger-bg p-3.5 space-y-2 text-xs">
      <p className="font-medium text-status-danger">
        Disconnect {repoFullName}?
      </p>
      <p className="text-muted-foreground leading-relaxed">
        This permanently deletes all synced commits, pull requests, issues, health scores, security findings, fix tasks, and shared client reports for this repository.
      </p>
      {error && <p className="text-status-danger">{error}</p>}
      <div className="flex items-center gap-2 pt-1 flex-wrap">
        <button
          type="button"
          disabled={deleting}
          onClick={handleDisconnect}
          className="px-3 py-1.5 font-medium bg-status-danger text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {deleting ? 'Deleting…' : 'Confirm disconnect'}
        </button>
        <button
          type="button"
          disabled={deleting}
          onClick={() => setConfirming(false)}
          className="px-3 py-1.5 font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
