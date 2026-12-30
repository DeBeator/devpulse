'use client'

import { useState } from 'react'
import { AlertCircle, Check, Copy, Link2, Trash2 } from 'lucide-react'
import { AppStatePanel } from '@/components/app/status-badge'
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
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
        <div className="max-w-2xl">
          <h2 className="font-serif text-xl font-normal">Shareable client report</h2>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
            Create an expiring, revocable, <code className="font-mono">noindex</code> link showing the score, 5-week trend, completed work, and open items. Secret details, finding file paths, commit messages, and emails are never included.
          </p>
        </div>
        <button
          type="button"
          onClick={createLink}
          disabled={creating}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity self-start sm:self-auto shrink-0"
        >
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          {creating ? 'Creating…' : 'Create 14-day Client Link'}
        </button>
      </div>

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Report link error"
          description={error}
        />
      )}

      {reports.length === 0 ? (
        <AppStatePanel
          icon={<Link2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
          title="No active client report links"
          description="Generate a 14-day share link when you are ready to send a weekly maintenance update to the client."
        />
      ) : (
        <ul className="divide-y divide-border border-t border-b border-border">
          {reports.map((report) => (
            <li
              key={report.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="font-mono text-foreground truncate">
                  /report/{report.token.slice(0, 14)}…
                </p>
                <p className="text-muted-foreground font-mono">
                  Expires {formatUtcDate(report.expires_at)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyLink(report)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-border bg-background hover:bg-accent/70 transition-colors"
                >
                  {copiedId === report.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-status-good" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => revokeLink(report.id)}
                  aria-label="Revoke client report link"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-status-danger-border text-status-danger hover:bg-status-danger-bg transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Revoke
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
