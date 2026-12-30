'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { AlertCircle, ArrowLeft } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { AppStatePanel } from '@/components/app/status-badge'
import {
  groupCommitsByWeek,
  groupPRsByWeek,
  groupIssuesByWeek,
} from '@/lib/analytics/transforms'

interface Contributor {
  github_login: string
  contributions: number
  avatar_url: string | null
}

export default function AnalyticsPage() {
  const params = useParams()
  const id = params.id as string

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [repository, setRepository] = useState<{ full_name: string; language: string | null } | null>(null)
  const [commitData, setCommitData] = useState<ReturnType<typeof groupCommitsByWeek>>([])
  const [prData, setPrData] = useState<ReturnType<typeof groupPRsByWeek>>([])
  const [issueData, setIssueData] = useState<ReturnType<typeof groupIssuesByWeek>>([])
  const [contributors, setContributors] = useState<Contributor[]>([])
  const [stats, setStats] = useState({
    totalCommits: 0,
    openPRs: 0,
    mergedPRs: 0,
    openIssues: 0,
    closedIssues: 0,
  })

  useEffect(() => {
    let ignore = false

    async function load() {
      try {
        const res = await fetch(`/api/repositories/${id}/analytics`)
        const data = await res.json()

        if (ignore) return
        if (!res.ok) throw new Error(data.error ?? 'Failed to fetch analytics')

        setRepository(data.repository)
        setCommitData(groupCommitsByWeek(data.commits))
        setPrData(groupPRsByWeek(data.pull_requests))
        setIssueData(groupIssuesByWeek(data.issues))
        setContributors(data.contributors)
        setStats({
          totalCommits: data.commits.length,
          openPRs: data.pull_requests.filter((pr: { state: string }) => pr.state === 'open').length,
          mergedPRs: data.pull_requests.filter((pr: { merged: boolean }) => pr.merged).length,
          openIssues: data.issues.filter((i: { state: string }) => i.state === 'open').length,
          closedIssues: data.issues.filter((i: { state: string }) => i.state === 'closed').length,
        })
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : 'Failed to fetch analytics')
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    load()
    return () => {
      ignore = true
    }
  }, [id, reloadKey])

  function handleRetry() {
    setLoading(true)
    setError(null)
    setReloadKey((k) => k + 1)
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not load repository analytics"
          description={error}
          action={
            <button
              type="button"
              onClick={handleRetry}
              className="px-3 py-1.5 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div>
          <Link
            href={`/dashboard/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to repository
          </Link>
          <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em] break-all">
            {repository?.full_name}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Activity over the last 12 weeks
          </p>
        </div>
      </div>

      {/* Metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border-t border-b border-border divide-y sm:divide-y-0 sm:divide-x divide-border bg-card">
        {[
          { label: 'Commits', value: stats.totalCommits },
          { label: 'Open PRs', value: stats.openPRs },
          { label: 'Merged PRs', value: stats.mergedPRs },
          { label: 'Open issues', value: stats.openIssues },
          { label: 'Closed issues', value: stats.closedIssues },
        ].map((stat) => (
          <div key={stat.label} className="p-4">
            <p className="text-[11px] font-mono text-muted-foreground">{stat.label}</p>
            <p className="font-serif text-3xl font-normal tabular-nums mt-1">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Commit activity */}
      <section className="border border-border bg-card p-5 space-y-4">
        <h2 className="font-serif text-xl font-normal">Commit activity</h2>
        {commitData.every((d) => d.commits === 0) ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No commits in the last 12 weeks.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={commitData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '2px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="commits" fill="var(--chart-1)" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      {/* Pull request activity */}
      <section className="border border-border bg-card p-5 space-y-4">
        <h2 className="font-serif text-xl font-normal">Pull request activity</h2>
        {prData.every((d) => d.opened === 0 && d.merged === 0) ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No pull request activity in the last 12 weeks.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={prData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '2px',
                  fontSize: '12px',
                }}
              />
              <Legend />
              <Line type="monotone" dataKey="opened" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="merged" stroke="var(--chart-2)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="closed" stroke="var(--chart-4)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {/* Issue activity */}
      <section className="border border-border bg-card p-5 space-y-4">
        <h2 className="font-serif text-xl font-normal">Issue activity</h2>
        {issueData.every((d) => d.opened === 0 && d.closed === 0) ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No issue activity in the last 12 weeks.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={issueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: '2px',
                  fontSize: '12px',
                }}
              />
              <Legend />
              <Line type="monotone" dataKey="opened" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="closed" stroke="var(--chart-2)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {/* Contributors */}
      {contributors.length > 0 && (
        <section className="border border-border bg-card p-5 space-y-4">
          <h2 className="font-serif text-xl font-normal">Contributors</h2>
          <ul className="divide-y divide-border border-t border-b border-border">
            {contributors.map((contributor) => {
              const max = contributors[0].contributions
              const pct = Math.round((contributor.contributions / max) * 100)
              return (
                <li key={contributor.github_login} className="py-2.5 flex items-center gap-3">
                  <span className="text-xs font-mono w-32 truncate text-foreground">
                    {contributor.github_login}
                  </span>
                  <div className="flex-1 h-1.5 bg-secondary overflow-hidden">
                    <div
                      className="h-full bg-status-info"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono w-12 text-right tabular-nums text-muted-foreground">
                    {contributor.contributions}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
