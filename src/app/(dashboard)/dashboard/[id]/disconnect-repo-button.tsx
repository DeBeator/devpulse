'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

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
      <Button
        size="sm"
        variant="outline"
        className="text-destructive border-destructive/40 hover:bg-destructive/10"
        onClick={() => setConfirming(true)}
      >
        Disconnect
      </Button>
    )
  }

  return (
    <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-2 text-xs">
      <p className="font-medium text-destructive">
        Disconnect {repoFullName}?
      </p>
      <p className="text-muted-foreground">
        This permanently deletes all synced commits, pull requests, issues, health scores, security findings, fix tasks, and shared client reports for this repository.
      </p>
      {error && <p className="text-destructive">{error}</p>}
      <div className="flex items-center gap-2 pt-1">
        <Button
          size="sm"
          variant="destructive"
          disabled={deleting}
          onClick={handleDisconnect}
        >
          {deleting ? 'Deleting...' : 'Confirm disconnect'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={deleting}
          onClick={() => setConfirming(false)}
        >
          Cancel
        </Button>
      </div>
    </div>
  )
}
