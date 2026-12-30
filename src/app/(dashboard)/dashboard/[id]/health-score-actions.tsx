'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'

export default function HealthScoreActions({
  repositoryId,
  compact = false,
}: {
  repositoryId: string
  compact?: boolean
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function calculateScore() {
    try {
      setLoading(true)
      setError(null)

      const res = await fetch(`/api/repositories/${repositoryId}/health`, {
        method: 'POST',
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to calculate health score')
      }

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate health score')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={compact ? 'inline-flex flex-col items-start sm:items-end gap-1' : 'space-y-2'}>
      <button
        type="button"
        onClick={calculateScore}
        disabled={loading}
        className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity ${
          compact ? '' : 'w-full'
        }`}
      >
        <RefreshCw
          className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        {loading ? 'Calculating…' : 'Recalculate Score'}
      </button>
      {error && <p className="text-xs text-status-danger">{error}</p>}
    </div>
  )
}
