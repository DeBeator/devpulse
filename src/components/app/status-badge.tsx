import type { ReactNode } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  XCircle,
} from 'lucide-react'

export type SyncStatus = 'synced' | 'syncing' | 'queued' | 'error' | 'pending' | string

export function SyncStatusBadge({ status }: { status: SyncStatus }) {
  switch (status) {
    case 'synced':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border text-status-good bg-status-good-bg border-status-good-border">
          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          Synced
        </span>
      )
    case 'syncing':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border text-status-info bg-status-info-bg border-status-info-border">
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
          Syncing
        </span>
      )
    case 'queued':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border text-status-warn bg-status-warn-bg border-status-warn-border">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          Queued
        </span>
      )
    case 'error':
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border text-status-danger bg-status-danger-bg border-status-danger-border">
          <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Failed
        </span>
      )
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-mono border text-muted-foreground bg-muted/60 border-border">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          Pending
        </span>
      )
  }
}

export function SeverityBadge({ severity }: { severity: string }) {
  switch (severity) {
    case 'critical':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border text-status-danger bg-status-danger-bg border-status-danger-border">
          <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Critical
        </span>
      )
    case 'high':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border text-status-warn bg-status-warn-bg border-status-warn-border">
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          High
        </span>
      )
    case 'warning':
    case 'medium':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border text-status-warn bg-status-warn-bg border-status-warn-border">
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          {severity === 'warning' ? 'Warning' : 'Medium'}
        </span>
      )
    case 'good':
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border text-status-good bg-status-good-bg border-status-good-border">
          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
          Healthy
        </span>
      )
    case 'low':
    case 'info':
    default:
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-mono border text-status-info bg-status-info-bg border-status-info-border">
          <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
          {severity === 'low' ? 'Low' : 'Info'}
        </span>
      )
  }
}

export function getScoreMeta(score: number | null | undefined): {
  label: string
  textClass: string
  barClass: string
  badgeClass: string
} {
  if (score === null || score === undefined) {
    return {
      label: 'Not scored',
      textClass: 'text-muted-foreground',
      barClass: 'bg-muted-foreground/30',
      badgeClass: 'text-muted-foreground bg-muted/60 border-border',
    }
  }
  if (score >= 80) {
    return {
      label: 'Healthy',
      textClass: 'text-status-good',
      barClass: 'bg-status-good',
      badgeClass: 'text-status-good bg-status-good-bg border-status-good-border',
    }
  }
  if (score >= 60) {
    return {
      label: 'Needs attention',
      textClass: 'text-status-warn',
      barClass: 'bg-status-warn',
      badgeClass: 'text-status-warn bg-status-warn-bg border-status-warn-border',
    }
  }
  return {
    label: 'At risk',
    textClass: 'text-status-danger',
    barClass: 'bg-status-danger',
    badgeClass: 'text-status-danger bg-status-danger-bg border-status-danger-border',
  }
}

export function AppStatePanel({
  tone = 'neutral',
  icon,
  title,
  description,
  action,
}: {
  tone?: 'neutral' | 'warn' | 'danger' | 'info' | 'good'
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  const toneClass =
    tone === 'danger'
      ? 'border-status-danger-border bg-status-danger-bg'
      : tone === 'warn'
        ? 'border-status-warn-border bg-status-warn-bg'
        : tone === 'info'
          ? 'border-status-info-border bg-status-info-bg'
          : tone === 'good'
            ? 'border-status-good-border bg-status-good-bg'
            : 'border-border bg-card'

  return (
    <div className={`border p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${toneClass}`}>
      <div className="flex items-start gap-3 min-w-0">
        {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
        <div className="space-y-1 min-w-0">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
