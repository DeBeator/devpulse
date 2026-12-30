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
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { SkeletonRows } from '@/components/app/skeleton-rows'
import { EmptyState } from '@/components/app/empty-state'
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
    return <SkeletonRows rows={4} withHeader />
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <EmptyState
          tone="danger"
          icon={<AlertCircle className="h-5 w-5 text-status-danger" aria-hidden="true" />}
          title="Could not load repository analytics"
          description={error}
          action={
            <button
              type="button"
              onClick={handleRetry}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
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
      <PageHeader
        marker="12-week activity"
        title={repository?.full_name ?? 'Repository analytics'}
        description="Commits, pull requests, issues, and contributor distribution over the last 12 weeks."
        backLink={
          <Link
            href={`/dashboard/${id}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] -my-2 text-xs font-mono text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to repository
          </Link>
        }
      />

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
            <p className="font-serif text-3xl font-light tabular-nums mt-1">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Commit activity */}
      <section className="border border-border bg-card p-5 space-y-4">
        <div className="space-y-1">
          <SectionMarker>Commits</SectionMarker>
          <h2 className="font-serif text-xl font-light">Commit activity</h2>
        </div>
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
                  borderRadius: '0px',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="commits" fill="var(--chart-1)" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </section>

      {/* Pull request activity */}
      <section className="border border-border bg-card p-5 space-y-4">
        <div className="space-y-1">
          <SectionMarker>Pull requests</SectionMarker>
          <h2 className="font-serif text-xl font-light">Pull request activity</h2>
        </div>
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
                  borderRadius: '0px',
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
        <div className="space-y-1">
          <SectionMarker>Issues</SectionMarker>
          <h2 className="font-serif text-xl font-light">Issue activity</h2>
        </div>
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
                  borderRadius: '0px',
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
          <div className="space-y-1">
            <SectionMarker>Authors</SectionMarker>
            <h2 className="font-serif text-xl font-light">Contributors</h2>
          </div>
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
                    <div className="h-full bg-status-info" style={{ width: `${pct}%` }} />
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
