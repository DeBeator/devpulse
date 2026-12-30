'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ConfirmPanel } from '@/components/app/confirm-panel'

export default function DisconnectRepoButton({
  repositoryId,
  repoFullName,
  onDisconnected,
}: {
  repositoryId: string
  repoFullName: string
  onDisconnected?: () => void
}) {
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

  return (
    <ConfirmPanel
      triggerLabel="Disconnect"
      confirmTitle={`Disconnect ${repoFullName}?`}
      confirmDescription="This permanently deletes all synced commits, pull requests, issues, health scores, security findings, fix tasks, and shared client reports for this repository."
      confirmActionLabel="Confirm disconnect"
      busyLabel="Deleting…"
      onConfirm={handleDisconnect}
      busy={deleting}
      error={error}
    />
  )
}
