'use client'

import { useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Clock,
  RefreshCw,
  Shield,
  ShieldCheck,
} from 'lucide-react'
import { AppStatePanel, SeverityBadge } from '@/components/app/status-badge'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { formatUtcDateTime } from '@/lib/utils'

interface Finding {
  id: string
  file_path: string
  line_number: number | null
  secret_type: string
  severity: 'critical' | 'high' | 'medium' | 'low'
}

interface Scan {
  id: string
  status: string
  files_scanned: number
  findings_count: number
  completed_at: string | null
  is_capped?: boolean | null
  cap_reason?: string | null
}

interface SecurityPanelProps {
  repositoryId: string
  initialFindings: Finding[]
  initialScans: Scan[]
}

export default function SecurityPanel({
  repositoryId,
  initialFindings,
  initialScans,
}: SecurityPanelProps) {
  const [findings, setFindings] = useState<Finding[]>(initialFindings)
  const [scans, setScans] = useState<Scan[]>(initialScans)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastResult, setLastResult] = useState<{
    files_scanned: number
    findings_count: number
    security_score: number
    is_capped: boolean
    is_partial: boolean
    cap_reason: string | null
  } | null>(null)
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null)

  async function runScan() {
    try {
      setScanning(true)
      setError(null)
      setQueuedNotice(null)

      const res = await fetch(
        `/api/repositories/${repositoryId}/security/scan`,
        { method: 'POST' }
      )

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'Scan failed')
      }

      if (data.queued) {
        setQueuedNotice(
          data.already_queued
            ? 'A security scan is already queued or running for this repository.'
            : 'Security scan queued. Results will appear once the background worker completes.'
        )
      } else {
        setLastResult({
          files_scanned: data.files_scanned,
          findings_count: data.findings_count,
          security_score: data.security_score,
          is_capped: Boolean(data.is_capped),
          is_partial: Boolean(data.is_partial),
          cap_reason: data.cap_reason ?? null,
        })
      }

      const findingsRes = await fetch(
        `/api/repositories/${repositoryId}/security/findings`
      )
      if (findingsRes.ok) {
        const findingsData = await findingsRes.json()
        setFindings(findingsData.findings)
        setScans(findingsData.scans)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed')
    } finally {
      setScanning(false)
    }
  }

  const lastScan = scans[0]
  const showCappedBanner =
    lastResult?.is_partial || lastScan?.is_capped || lastScan?.status === 'partial'
  const capReason = lastResult?.cap_reason ?? lastScan?.cap_reason

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <SectionMarker>Vaultless secret scan</SectionMarker>
          <h2 className="font-serif text-2xl font-light tracking-[-0.015em]">
            {findings.length === 0
              ? 'No open secret findings'
              : `${findings.length} open secret finding${findings.length > 1 ? 's' : ''}`}
          </h2>
          {lastScan && !lastResult && (
            <p className="text-xs font-mono text-muted-foreground">
              Last scan:{' '}
              {lastScan.completed_at
                ? formatUtcDateTime(lastScan.completed_at)
                : lastScan.status === 'failed'
                  ? 'Failed'
                  : 'In progress'}{' '}
              · {lastScan.files_scanned ?? 0} files · {lastScan.findings_count ?? 0} findings
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={runScan}
          disabled={scanning}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} aria-hidden="true" />
          {scanning ? 'Scanning…' : 'Run Scan'}
        </button>
      </div>

      {showCappedBanner && (
        <AppStatePanel
          tone="warn"
          icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
          title="Partial scan — coverage was capped"
          description={`${capReason ?? 'Some files were skipped due to file count or size limits.'} Existing open findings were preserved until a complete scan runs.`}
        />
      )}

      {queuedNotice && (
        <AppStatePanel
          tone="info"
          icon={<Clock className="h-4 w-4 text-status-info" aria-hidden="true" />}
          title="Scan queued"
          description={queuedNotice}
        />
      )}

      {lastResult && (
        <AppStatePanel
          tone={lastResult.is_partial ? 'warn' : 'good'}
          icon={<ShieldCheck className="h-4 w-4 text-status-good" aria-hidden="true" />}
          title={lastResult.is_partial ? 'Partial scan finished' : 'Scan complete'}
          description={`${lastResult.files_scanned} files scanned · ${lastResult.findings_count} finding${lastResult.findings_count !== 1 ? 's' : ''} · Security score: ${lastResult.security_score}/100`}
        />
      )}

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Scan could not be started"
          description={error}
          action={
            <button
              type="button"
              onClick={runScan}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {findings.length === 0 && !scanning ? (
        <EmptyState
          tone={scans.length === 0 ? 'neutral' : 'good'}
          icon={
            scans.length === 0 ? (
              <Shield className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-status-good" aria-hidden="true" />
            )
          }
          title={scans.length === 0 ? 'Not scanned yet' : 'No exposed secrets detected'}
          description={
            scans.length === 0
              ? 'Run a Vaultless scan to check repository files in memory for exposed keys and credentials.'
              : 'Your latest completed Vaultless scan found no open secret findings.'
          }
          action={
            scans.length === 0 ? (
              <button
                type="button"
                onClick={runScan}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                Run first scan
              </button>
            ) : undefined
          }
        />
      ) : (
        <ul className="border-t border-b border-border divide-y divide-border bg-card">
          {findings.map((finding, i) => (
            <li
              key={finding.id ?? i}
              className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-medium text-foreground">
                  {finding.secret_type}
                </p>
                <p className="text-xs text-muted-foreground font-mono break-all">
                  {finding.file_path}
                  {finding.line_number ? `:${finding.line_number}` : ''}
                </p>
              </div>
              <div className="shrink-0">
                <SeverityBadge severity={finding.severity} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="text-xs text-muted-foreground pt-1">
        Secret scanning powered by{' '}
        <a
          href="https://github.com/1FarukDev/Vaultless"
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-foreground hover:text-status-info"
        >
          Vaultless
        </a>{' '}
        by FarukDev. Repository files are read in memory and source lines are never stored or displayed.
      </p>
    </div>
  )
}
