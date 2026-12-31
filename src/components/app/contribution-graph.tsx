'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, AlertTriangle, Calendar, RefreshCw } from 'lucide-react'
import type {
  ContributionDay,
  ContributionLevel,
  GitHubActivitySummary,
} from '@/lib/github/activity'
import { SectionMarker } from './section-marker'
import { AppStatePanel } from './status-badge'

const LEVEL_META: Record<
  ContributionLevel,
  { label: string; cellClass: string }
> = {
  NONE: {
    label: 'None',
    cellClass: 'bg-secondary/80 border-border/60',
  },
  FIRST_QUARTILE: {
    label: 'Low',
    cellClass: 'bg-status-good/25 border-status-good/30',
  },
  SECOND_QUARTILE: {
    label: 'Med',
    cellClass: 'bg-status-good/50 border-status-good/50',
  },
  THIRD_QUARTILE: {
    label: 'High',
    cellClass: 'bg-status-good/75 border-status-good/75',
  },
  FOURTH_QUARTILE: {
    label: 'Peak',
    cellClass: 'bg-status-good border-status-good',
  },
}

const LEGEND_LEVELS: ContributionLevel[] = [
  'NONE',
  'FIRST_QUARTILE',
  'SECOND_QUARTILE',
  'THIRD_QUARTILE',
  'FOURTH_QUARTILE',
]

function getMonthLabels(
  weeks: GitHubActivitySummary['weeks']
): Array<{ index: number; label: string }> {
  const labels: Array<{ index: number; label: string }> = []
  let lastMonth = -1
  weeks.forEach((week, idx) => {
    const firstDay = week.days[0]
    if (!firstDay) return
    const date = new Date(`${firstDay.date}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return
    const month = date.getUTCMonth()
    if (month !== lastMonth) {
      lastMonth = month
      labels.push({
        index: idx,
        label: date.toLocaleDateString('en-US', {
          month: 'short',
          timeZone: 'UTC',
        }),
      })
    }
  })
  return labels
}

function formatDayLabel(day: ContributionDay): string {
  const meta = LEVEL_META[day.level] ?? LEVEL_META.NONE
  return `${day.date}: ${day.count} contribution${day.count === 1 ? '' : 's'} (${meta.label})`
}

export function ContributionGraph() {
  const [activity, setActivity] = useState<GitHubActivitySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [reauthRequired, setReauthRequired] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState<ContributionDay | null>(null)

  const loadActivity = useCallback(async (forceRefresh = false) => {
    try {
      setLoading(true)
      setError(null)
      setReauthRequired(false)
      const url = forceRefresh
        ? '/api/profile/activity?refresh=1'
        : '/api/profile/activity'
      const res = await fetch(url, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (res.status === 401 && data.reauth_required) {
          setReauthRequired(true)
          return
        }
        throw new Error(data.error ?? 'Could not load GitHub activity')
      }
      setActivity(data.activity ?? null)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not load GitHub activity'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/profile/activity', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!active) return
        if (!res.ok) {
          if (res.status === 401 && data.reauth_required) {
            setReauthRequired(true)
            return
          }
          throw new Error(data.error ?? 'Could not load GitHub activity')
        }
        setActivity(data.activity ?? null)
      })
      .catch((err) => {
        if (!active) return
        setError(
          err instanceof Error ? err.message : 'Could not load GitHub activity'
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const weeks = activity?.weeks ?? []
  const monthLabels = getMonthLabels(weeks)

  return (
    <section
      aria-labelledby="github-activity-heading"
      className="border border-border bg-card p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <SectionMarker>Private GitHub activity · Last 12 months</SectionMarker>
          <h2
            id="github-activity-heading"
            className="font-serif text-2xl font-light"
          >
            {activity
              ? `${activity.totalContributions.toLocaleString()} contributions`
              : 'GitHub contributions'}
          </h2>
          <p className="text-xs text-muted-foreground">
            Fetched live from GitHub for your account only. Never stored in the database or shown in client reports.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => loadActivity(true)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors self-start sm:self-auto shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
            aria-hidden="true"
          />
          {loading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {/* Loading state */}
      {loading && !activity && (
        <div className="space-y-4" aria-busy="true" aria-label="Loading GitHub activity">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-16 border border-border bg-secondary/40 animate-pulse motion-reduce:animate-none"
              />
            ))}
          </div>
          <div className="h-32 border border-border bg-secondary/40 animate-pulse motion-reduce:animate-none" />
        </div>
      )}

      {/* Sign in again state */}
      {!loading && reauthRequired && (
        <AppStatePanel
          tone="warn"
          icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
          title="GitHub session expired"
          description="Sign in again with GitHub to load your last 12 months of contribution activity."
          action={
            <a
              href="/auth/login?next=%2Fdashboard%2Fprofile"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Sign in again
            </a>
          }
        />
      )}

      {/* Error state */}
      {!loading && error && !reauthRequired && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not load GitHub activity"
          description={error}
          action={
            <button
              type="button"
              onClick={() => loadActivity(true)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {/* Loaded data (empty or populated) */}
      {!reauthRequired && !error && activity && (
        <div className="space-y-5">
          {/* Summary breakdown */}
          <dl className="grid grid-cols-2 sm:grid-cols-5 border border-border divide-y sm:divide-y-0 sm:divide-x divide-border bg-background/50">
            {[
              { label: 'Total', value: activity.totalContributions },
              { label: 'Commits', value: activity.commits },
              { label: 'Pull requests', value: activity.pullRequests },
              { label: 'Reviews', value: activity.reviews },
              { label: 'Issues', value: activity.issues },
            ].map((stat) => (
              <div key={stat.label} className="px-4 py-3 space-y-0.5">
                <dt className="text-[11px] font-mono text-muted-foreground">
                  {stat.label}
                </dt>
                <dd className="font-serif text-2xl font-light tabular-nums text-foreground">
                  {stat.value.toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>

          {activity.totalContributions === 0 ? (
            <div className="border border-dashed border-border bg-background/40 p-6 text-center space-y-1.5">
              <Calendar
                className="h-5 w-5 mx-auto text-muted-foreground"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-foreground">
                No GitHub contributions recorded in the last 12 months
              </p>
              <p className="text-xs text-muted-foreground">
                Activity appears here once commits, pull requests, reviews, or issues are recorded on your GitHub account.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Self-contained horizontal scroll container so phones never scroll the whole page */}
              <div
                className="w-full overflow-x-auto pb-2 border border-border bg-background/40 p-3"
                tabIndex={0}
                aria-label="12-month GitHub contribution graph"
              >
                <div className="inline-block min-w-max">
                  {/* Month headers */}
                  <div className="flex items-center pl-8 mb-1.5 text-[10px] font-mono text-muted-foreground">
                    {weeks.map((_, weekIdx) => {
                      const found = monthLabels.find((m) => m.index === weekIdx)
                      return (
                        <div
                          key={weekIdx}
                          className="w-[14px] mr-[3px] shrink-0 overflow-visible whitespace-nowrap"
                        >
                          {found ? found.label : ''}
                        </div>
                      )
                    })}
                  </div>

                  {/* Weekday labels + 52-week grid */}
                  <div className="flex">
                    <div
                      aria-hidden="true"
                      className="w-8 pr-2 flex flex-col justify-between text-[10px] font-mono text-muted-foreground py-0.5 shrink-0"
                    >
                      <span>&nbsp;</span>
                      <span>Mon</span>
                      <span>&nbsp;</span>
                      <span>Wed</span>
                      <span>&nbsp;</span>
                      <span>Fri</span>
                      <span>&nbsp;</span>
                    </div>

                    <div className="flex gap-[3px]" role="grid" aria-label="Daily contribution counts">
                      {weeks.map((week, weekIdx) => (
                        <div
                          key={weekIdx}
                          className="flex flex-col gap-[3px]"
                          role="row"
                        >
                          {week.days.map((day) => {
                            const meta = LEVEL_META[day.level] ?? LEVEL_META.NONE
                            const label = formatDayLabel(day)
                            const isSelected = selectedDay?.date === day.date
                            return (
                              <button
                                key={day.date}
                                type="button"
                                role="gridcell"
                                title={label}
                                aria-label={label}
                                onMouseEnter={() => setSelectedDay(day)}
                                onFocus={() => setSelectedDay(day)}
                                onClick={() => setSelectedDay(day)}
                                className={`h-[11px] w-[11px] border ${meta.cellClass} ${
                                  isSelected ? 'ring-1 ring-foreground' : ''
                                }`}
                              />
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Accessible text legend + live selected-day readout */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
                <p aria-live="polite">
                  {selectedDay
                    ? formatDayLabel(selectedDay)
                    : 'Hover or focus any day square to inspect its exact count.'}
                </p>

                <div className="flex items-center gap-2 flex-wrap">
                  <span>Activity level:</span>
                  {LEGEND_LEVELS.map((level) => (
                    <span
                      key={level}
                      className="inline-flex items-center gap-1"
                    >
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2.5 w-2.5 border ${LEVEL_META[level].cellClass}`}
                      />
                      <span>{LEVEL_META[level].label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
