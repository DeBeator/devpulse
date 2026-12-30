'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'

export default function CalculateHealthButton({
  repositoryId,
}: {
  repositoryId: string
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function calculate() {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch(`/api/repositories/${repositoryId}/health`, {
        method: 'POST',
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? 'Failed to calculate score')
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate score')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={loading}
        onClick={calculate}
        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
      >
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
        {loading ? 'Calculating…' : 'Calculate score'}
      </button>
      {error && <span className="text-[11px] text-status-danger">{error}</span>}
    </div>
  )
}
