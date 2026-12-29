'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Copy, Check, Link2, Trash2 } from 'lucide-react'
import { formatUtcDate } from '@/lib/utils'

interface ReportLink {
  id: string
  token: string
  title: string | null
  expires_at: string
  created_at: string
}

export default function ClientReportPanel({
  repositoryId,
  initialReports,
}: {
  repositoryId: string
  initialReports: ReportLink[]
}) {
  const [reports, setReports] = useState<ReportLink[]>(initialReports)
  const [creating, setCreating] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function createLink() {
    try {
      setCreating(true)
      setError(null)
      const res = await fetch(`/api/repositories/${repositoryId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expires_in_days: 14 }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to create report link')
      setReports((prev) => [data.report, ...prev])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create link')
    } finally {
      setCreating(false)
    }
  }

  async function revokeLink(reportId: string) {
    setError(null)
    const res = await fetch(
      `/api/repositories/${repositoryId}/report/${reportId}`,
      { method: 'DELETE' }
    )
    if (!res.ok) {
      setError('Failed to revoke report link')
      return
    }
    setReports((prev) => prev.filter((r) => r.id !== reportId))
  }

  function copyLink(report: ReportLink) {
    const url = `${window.location.origin}/report/${report.token}`
    navigator.clipboard.writeText(url)
    setCopiedId(report.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <p className="text-xs text-muted-foreground">
          Create an expiring, revocable link to share a redacted maintenance summary with your client. Links are marked noindex and exclude secrets, finding file paths, commit messages, and emails.
        </p>
        <Button size="sm" variant="outline" onClick={createLink} disabled={creating}>
          <Link2 className="h-3.5 w-3.5 mr-2" />
          {creating ? 'Creating...' : 'Create 14-day Client Link'}
        </Button>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {reports.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No active share links for this repository.
        </p>
      ) : (
        <ul className="divide-y divide-border border-t border-b border-border">
          {reports.map((report) => (
            <li
              key={report.id}
              className="py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs"
            >
              <div className="min-w-0">
                <p className="font-mono truncate">/report/{report.token.slice(0, 14)}…</p>
                <p className="text-muted-foreground">
                  Expires {formatUtcDate(report.expires_at)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyLink(report)}
                >
                  {copiedId === report.id ? (
                    <>
                      <Check className="h-3 w-3 mr-1" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 mr-1" /> Copy link
                    </>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => revokeLink(report.id)}
                  aria-label="Revoke client report link"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
