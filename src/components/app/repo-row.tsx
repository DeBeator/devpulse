'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowRight, ShieldAlert } from 'lucide-react'
import { ScoreNumeral } from './score-numeral'
import { SyncStatusBadge } from './status-badge'
import { formatUtcDateTime } from '@/lib/utils'

interface RepoRowProps {
  id: string
  fullName: string
  description?: string | null
  score?: number | null
  openFixCount: number
  openFindingCount: number
  syncStatus: string
  lastSyncedAt?: string | null
  scoreFallback?: ReactNode
}

export function RepoRow({
  id,
  fullName,
  description,
  score,
  openFixCount,
  openFindingCount,
  syncStatus,
  lastSyncedAt,
  scoreFallback,
}: RepoRowProps) {
  return (
    <div className="group editorial-row px-4 py-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center hover:bg-accent/35">
      {/* Name & description */}
      <div className="md:col-span-4 min-w-0">
        <Link
          href={`/dashboard/${id}`}
          className="font-mono text-sm font-medium text-foreground hover:text-status-info hover:underline block truncate"
        >
          {fullName}
        </Link>
        {description && (
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            {description}
          </p>
        )}
      </div>

      {/* Score */}
      <div className="md:col-span-2">
        {score !== null && score !== undefined ? (
          <ScoreNumeral score={score} size="sm" />
        ) : (
          scoreFallback ?? (
            <span className="text-xs font-mono text-muted-foreground">
              Not scored
            </span>
          )
        )}
      </div>

      {/* Open fixes & findings */}
      <div className="md:col-span-2 flex items-center gap-3 text-xs">
        <Link
          href={`/dashboard/${id}?tab=fix-list`}
          className="font-mono text-foreground hover:text-status-info hover:underline"
        >
          {openFixCount} {openFixCount === 1 ? 'fix' : 'fixes'}
        </Link>
        {openFindingCount > 0 && (
          <Link
            href={`/dashboard/${id}?tab=security`}
            className="inline-flex items-center gap-1 font-mono text-status-danger hover:underline"
          >
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            {openFindingCount}
          </Link>
        )}
      </div>

      {/* Sync status */}
      <div className="md:col-span-2">
        <SyncStatusBadge status={syncStatus} />
      </div>

      {/* Last sync + open link */}
      <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2 text-xs text-muted-foreground">
        <span className="font-mono">
          {lastSyncedAt ? formatUtcDateTime(lastSyncedAt) : 'Not synced'}
        </span>
        <Link
          href={`/dashboard/${id}`}
          aria-label={`Open ${fullName}`}
          className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center text-foreground hover:text-status-info transition-colors shrink-0"
        >
          <ArrowRight
            className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
        </Link>
      </div>
    </div>
  )
}
