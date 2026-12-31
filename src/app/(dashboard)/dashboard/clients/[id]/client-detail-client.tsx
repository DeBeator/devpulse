'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck2,
  Link2,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { SectionMarker } from '@/components/app/section-marker'
import { ConfirmPanel } from '@/components/app/confirm-panel'
import { EmptyState } from '@/components/app/empty-state'
import { AppStatePanel } from '@/components/app/status-badge'
import { MonthlyReportSheet } from '@/components/app/monthly-report-sheet'
import type { MonthlyClientReportSnapshot } from '@/lib/reports/monthly-client-report'
import { formatUtcDate } from '@/lib/utils'

interface RepoOption {
  id: string
  full_name: string
  client_id: string | null
  otherClientName?: string | null
}

interface MonthlyReportRecord {
  id: string
  period_month: string
  status: 'draft' | 'approved' | 'revoked'
  maintainer_note: string
  token: string | null
  approved_at: string | null
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  snapshot_json?: MonthlyClientReportSnapshot | null
}

export default function ClientDetailClient({
  client,
  allRepos,
  initialReports,
  initialPeriod,
  initialPreview,
  initialPreviewError,
}: {
  client: { id: string; name: string }
  allRepos: RepoOption[]
  initialReports: MonthlyReportRecord[]
  initialPeriod: string
  initialPreview: MonthlyClientReportSnapshot | null
  initialPreviewError: string | null
}) {
  const router = useRouter()

  // Rename & delete state
  const [name, setName] = useState(client.name)
  const [savingName, setSavingName] = useState(false)
  const [deletingClient, setDeletingClient] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [clientNotice, setClientNotice] = useState<string | null>(null)

  // Repo assignment state
  const [selectedRepoIds, setSelectedRepoIds] = useState<string[]>(
    allRepos.filter((r) => r.client_id === client.id).map((r) => r.id)
  )
  const [savingRepos, setSavingRepos] = useState(false)

  // Monthly report workflow state (draft -> note -> preview -> refresh on demand -> approve exact preview)
  const [reports, setReports] = useState<MonthlyReportRecord[]>(initialReports)
  const existingDraft = initialReports.find((r) => r.status === 'draft') ?? null
  const [activeDraftId, setActiveDraftId] = useState<string | null>(
    existingDraft?.id ?? null
  )
  const [periodMonth, setPeriodMonth] = useState(
    existingDraft?.period_month ?? initialPeriod
  )
  const [note, setNote] = useState(existingDraft?.maintainer_note ?? '')
  const [preview, setPreview] = useState<MonthlyClientReportSnapshot | null>(
    initialPreview
  )
  const [refreshingData, setRefreshingData] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [approving, setApproving] = useState(false)
  const [reportError, setReportError] = useState<string | null>(
    initialPreviewError
  )
  const [copiedId, setCopiedId] = useState<string | null>(null)

  async function handleRename(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      setSavingName(true)
      setClientError(null)
      setClientNotice(null)
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to rename client')
      setName(data.client.name)
      setClientNotice('Client renamed.')
      router.refresh()
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Failed to rename client')
    } finally {
      setSavingName(false)
    }
  }

  async function handleDeleteClient() {
    try {
      setDeletingClient(true)
      setClientError(null)
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to delete client')
      router.push('/dashboard/clients')
      router.refresh()
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Failed to delete client')
      setDeletingClient(false)
    }
  }

  function toggleRepo(repoId: string) {
    setSelectedRepoIds((prev) =>
      prev.includes(repoId)
        ? prev.filter((id) => id !== repoId)
        : [...prev, repoId]
    )
  }

  async function handleSaveAssignments() {
    try {
      setSavingRepos(true)
      setClientError(null)
      setClientNotice(null)
      const res = await fetch(`/api/clients/${client.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repository_ids: selectedRepoIds }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to save assignments')
      setClientNotice(
        'Repository assignments saved. Click "Refresh data" on your draft to pull updated repositories into the preview.'
      )
      router.refresh()
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Failed to save assignments')
    } finally {
      setSavingRepos(false)
    }
  }

  async function handleRefreshData(nextPeriod = periodMonth) {
    try {
      setRefreshingData(true)
      setReportError(null)

      if (activeDraftId) {
        const res = await fetch(
          `/api/clients/${client.id}/reports/${activeDraftId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              period_month: nextPeriod,
              maintainer_note: note,
              refresh: true,
            }),
          }
        )
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Failed to refresh draft data')
        setReports((prev) =>
          prev.map((r) => (r.id === activeDraftId ? data.report : r))
        )
        setPreview(data.preview ?? data.report.snapshot_json ?? null)
      } else {
        const qs = new URLSearchParams({
          period: nextPeriod,
          note,
        })
        const res = await fetch(`/api/clients/${client.id}/reports?${qs.toString()}`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Failed to load preview')
        setPreview(data.preview ?? null)
      }
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Failed to refresh data')
    } finally {
      setRefreshingData(false)
    }
  }

  async function handleSaveDraft(): Promise<string | null> {
    try {
      setSavingDraft(true)
      setReportError(null)

      if (activeDraftId) {
        const res = await fetch(
          `/api/clients/${client.id}/reports/${activeDraftId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              period_month: periodMonth,
              maintainer_note: note,
              refresh: false,
            }),
          }
        )
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Failed to save draft')
        setReports((prev) =>
          prev.map((r) => (r.id === activeDraftId ? data.report : r))
        )
        if (data.preview) setPreview(data.preview)
        return activeDraftId
      } else {
        const res = await fetch(`/api/clients/${client.id}/reports`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            period_month: periodMonth,
            maintainer_note: note,
          }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Failed to create draft')
        setActiveDraftId(data.report.id)
        setReports((prev) => [data.report, ...prev])
        if (data.preview) setPreview(data.preview)
        return data.report.id as string
      }
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Failed to save draft')
      return null
    } finally {
      setSavingDraft(false)
    }
  }

  async function handleApprove() {
    try {
      setApproving(true)
      setReportError(null)

      const draftId = activeDraftId ?? (await handleSaveDraft())
      if (!draftId) return

      const res = await fetch(
        `/api/clients/${client.id}/reports/${draftId}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            expires_in_days: 30,
            maintainer_note: note,
          }),
        }
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to approve report')

      setReports((prev) => [
        data.report,
        ...prev.filter((r) => r.id !== draftId),
      ])
      setActiveDraftId(null)
      setNote('')
      router.refresh()
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Failed to approve report')
    } finally {
      setApproving(false)
    }
  }

  async function handleRevoke(reportId: string) {
    try {
      setReportError(null)
      const res = await fetch(
        `/api/clients/${client.id}/reports/${reportId}`,
        { method: 'DELETE' }
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to revoke report')
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? { ...r, status: 'revoked', revoked_at: new Date().toISOString() }
            : r
        )
      )
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Failed to revoke report')
    }
  }

  function copyShareLink(report: MonthlyReportRecord) {
    if (!report.token) return
    const url = `${window.location.origin}/report/client/${report.token}`
    navigator.clipboard.writeText(url)
    setCopiedId(report.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const approvedReports = reports.filter((r) => r.status === 'approved')

  return (
    <div className="space-y-10">
      {clientError && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Update failed"
          description={clientError}
        />
      )}

      {clientNotice && (
        <AppStatePanel
          tone="good"
          icon={<CheckCircle2 className="h-4 w-4 text-status-good" aria-hidden="true" />}
          title={clientNotice}
          description="Changes have been saved."
        />
      )}

      {/* 1. Monthly Report Workflow (Draft -> Note -> Preview -> Refresh on demand -> Approve exact preview) */}
      <section aria-labelledby="monthly-report-heading" className="space-y-5">
        <div className="space-y-1.5">
          <SectionMarker>Monthly report workflow</SectionMarker>
          <h2
            id="monthly-report-heading"
            className="font-serif text-2xl sm:text-3xl font-light tracking-[-0.015em]"
          >
            Draft, review &amp; approve monthly report
          </h2>
          <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
            Your draft saves the exact previewed data below and only refreshes when you click <strong>Refresh data</strong>. Approving freezes that exact preview into an immutable <code className="font-mono">noindex</code> client link.
          </p>
        </div>

        <div className="border border-border bg-card p-5 space-y-4">
          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4 space-y-1.5">
              <label
                htmlFor="period-month"
                className="block text-xs font-mono text-muted-foreground"
              >
                Reporting month (YYYY-MM)
              </label>
              <input
                id="period-month"
                type="month"
                value={periodMonth}
                onChange={(e) => {
                  const val = e.target.value
                  setPeriodMonth(val)
                  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(val)) {
                    handleRefreshData(val)
                  }
                }}
                className="w-full min-h-[44px] text-sm font-mono bg-background border border-border px-3 py-2 text-foreground"
              />
            </div>

            <div className="sm:col-span-8 space-y-1.5">
              <label
                htmlFor="maintainer-note"
                className="block text-xs font-mono text-muted-foreground"
              >
                Maintainer note (shown at top of client report)
              </label>
              <textarea
                id="maintainer-note"
                rows={3}
                maxLength={2000}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value)
                  setPreview((prev) =>
                    prev
                      ? { ...prev, maintainerNote: e.target.value.trim() }
                      : prev
                  )
                }}
                placeholder="Summary of this month's maintenance, priorities for next month, or context for the client…"
                className="w-full text-sm bg-background border border-border px-3 py-2 text-foreground placeholder:text-muted-foreground"
              />
            </div>
          </div>

          {reportError && (
            <AppStatePanel
              tone="danger"
              icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
              title="Report data error"
              description={reportError}
              action={
                <button
                  type="button"
                  onClick={() => handleRefreshData(periodMonth)}
                  className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
                >
                  Retry
                </button>
              }
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <span className="text-xs font-mono text-muted-foreground">
              {refreshingData
                ? 'Refreshing snapshot from latest syncs…'
                : activeDraftId
                  ? 'Draft snapshot saved — approving freezes this exact preview'
                  : 'Save draft or approve to freeze this preview'}
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={refreshingData || savingDraft || approving}
                onClick={() => handleRefreshData(periodMonth)}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingData ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {refreshingData ? 'Refreshing…' : 'Refresh data'}
              </button>
              <button
                type="button"
                disabled={savingDraft || approving || refreshingData}
                onClick={handleSaveDraft}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                {savingDraft ? 'Saving draft…' : 'Save draft'}
              </button>
              <button
                type="button"
                disabled={
                  approving ||
                  savingDraft ||
                  refreshingData ||
                  !preview ||
                  selectedRepoIds.length === 0
                }
                onClick={handleApprove}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                {approving ? 'Approving snapshot…' : 'Approve & create share link'}
              </button>
            </div>
          </div>
        </div>

        {/* Exact Client Preview */}
        {preview ? (
          <MonthlyReportSheet snapshot={preview} isDraft />
        ) : (
          <EmptyState
            tone="danger"
            icon={<AlertCircle className="h-5 w-5 text-status-danger" aria-hidden="true" />}
            title="Preview unavailable"
            description={
              reportError ??
              'Click Refresh data to load the monthly report preview for this client.'
            }
            action={
              <button
                type="button"
                onClick={() => handleRefreshData(periodMonth)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Refresh data
              </button>
            }
          />
        )}
      </section>

      {/* 2. Approved & Shared Snapshots */}
      <section aria-labelledby="approved-reports-heading" className="space-y-3">
        <div className="space-y-1.5">
          <SectionMarker>Frozen snapshots</SectionMarker>
          <h2 id="approved-reports-heading" className="font-serif text-2xl font-light">
            Approved client links ({approvedReports.length})
          </h2>
        </div>

        {approvedReports.length === 0 ? (
          <EmptyState
            icon={<Link2 className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
            title="No approved monthly links yet"
            description="Approve a draft above to freeze a snapshot and generate an expiring, revocable client URL."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {approvedReports.map((report) => (
              <li
                key={report.id}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-sm text-foreground">
                    {report.period_month}
                    {report.token ? ` · /report/client/${report.token.slice(0, 12)}…` : ''}
                  </p>
                  <p className="font-mono text-muted-foreground">
                    {report.approved_at ? `Approved ${formatUtcDate(report.approved_at)}` : ''}
                    {report.expires_at ? ` · Expires ${formatUtcDate(report.expires_at)}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  {report.token && (
                    <a
                      href={`/report/client/${report.token}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 border border-border bg-background hover:bg-accent/70 transition-colors"
                    >
                      Open
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => copyShareLink(report)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 border border-border bg-background hover:bg-accent/70 transition-colors"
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
                    onClick={() => handleRevoke(report.id)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 border border-status-danger-border text-status-danger bg-background hover:bg-status-danger-bg transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Assigned Repositories */}
      <section aria-labelledby="assign-repos-heading" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1.5">
            <SectionMarker>Repository assignments</SectionMarker>
            <h2 id="assign-repos-heading" className="font-serif text-2xl font-light">
              Assigned repositories ({selectedRepoIds.length})
            </h2>
          </div>
          <button
            type="button"
            disabled={savingRepos}
            onClick={handleSaveAssignments}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity self-start sm:self-auto"
          >
            {savingRepos ? 'Saving…' : 'Save assignments'}
          </button>
        </div>

        {allRepos.length === 0 ? (
          <EmptyState
            title="No connected repositories"
            description="Connect repositories first so you can assign them to this client."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {allRepos.map((repo) => {
              const checked = selectedRepoIds.includes(repo.id)
              return (
                <li key={repo.id}>
                  <label className="px-4 py-3 min-h-[44px] flex items-center justify-between gap-3 cursor-pointer hover:bg-accent/30 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRepo(repo.id)}
                        className="h-4 w-4 accent-foreground shrink-0"
                      />
                      <span className="font-mono text-sm text-foreground truncate">
                        {repo.full_name}
                      </span>
                    </div>
                    {repo.otherClientName && !checked && (
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        Currently: {repo.otherClientName}
                      </span>
                    )}
                  </label>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* 4. Rename & Delete Client */}
      <section className="grid md:grid-cols-2 gap-6">
        <div className="border border-border bg-card p-5 space-y-4">
          <div className="space-y-1">
            <SectionMarker>Details</SectionMarker>
            <h2 className="font-serif text-xl font-light">Rename client</h2>
          </div>
          <form onSubmit={handleRename} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              aria-label="Client name"
              className="flex-1 min-h-[44px] text-sm bg-background border border-border px-3 py-2 text-foreground"
            />
            <button
              type="submit"
              disabled={savingName || !name.trim()}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-background hover:bg-accent/70 disabled:opacity-50 transition-colors"
            >
              {savingName ? 'Saving…' : 'Rename'}
            </button>
          </form>
        </div>

        <div className="border border-status-danger-border bg-card p-5 space-y-4">
          <div className="space-y-1">
            <SectionMarker>Danger zone</SectionMarker>
            <h2 className="font-serif text-xl font-light text-status-danger">
              Delete client
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Deleting this client removes its monthly report drafts and links, while keeping all connected repositories intact and unassigned.
            </p>
          </div>
          <ConfirmPanel
            triggerLabel="Delete client"
            confirmTitle={`Delete ${client.name}?`}
            confirmDescription="This deletes this client and its monthly reports. Your connected repositories will remain intact."
            confirmActionLabel="Confirm delete"
            busyLabel="Deleting…"
            onConfirm={handleDeleteClient}
            busy={deletingClient}
          />
        </div>
      </section>
    </div>
  )
}
