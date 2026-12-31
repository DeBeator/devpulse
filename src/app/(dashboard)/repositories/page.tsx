'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ExternalLink,
  GitBranch,
  GitFork,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Star,
} from 'lucide-react'
import type { GitHubRepository, ConnectedRepository } from '@/types'
import DisconnectRepoButton from '@/app/(dashboard)/dashboard/[id]/disconnect-repo-button'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { SkeletonRows } from '@/components/app/skeleton-rows'
import { AppStatePanel, SyncStatusBadge } from '@/components/app/status-badge'
import { JobProgress } from '@/components/app/job-progress'
import { formatUtcDateTime } from '@/lib/utils'

export default function RepositoriesPage() {
  const [githubRepos, setGithubRepos] = useState<GitHubRepository[]>([])
  const [connectedRepos, setConnectedRepos] = useState<ConnectedRepository[]>([])
  const [installUrl, setInstallUrl] = useState<string | null>(null)
  const [needsInstall, setNeedsInstall] = useState(false)
  const [reauthRequired, setReauthRequired] = useState(false)
  const [appConfigured, setAppConfigured] = useState(true)
  const [loading, setLoading] = useState(true)
  const [connecting, setConnecting] = useState<number | null>(null)
  const [syncing, setSyncing] = useState<string | null>(null)
  const [syncTriggers, setSyncTriggers] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)

  const refreshConnectedRepos = useCallback(async () => {
    const connectedRes = await fetch('/api/repositories', { cache: 'no-store' })
    if (connectedRes.ok) {
      const connectedData = await connectedRes.json()
      setConnectedRepos(connectedData.repositories ?? [])
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    try {
      setLoading(true)
      setError(null)
      setReauthRequired(false)

      const [githubRes, connectedRes] = await Promise.all([
        fetch('/api/github/repositories'),
        fetch('/api/repositories'),
      ])

      if (connectedRes.ok) {
        const connectedData = await connectedRes.json()
        setConnectedRepos(connectedData.repositories ?? [])
      }

      if (!githubRes.ok) {
        const data = await githubRes.json()
        if (githubRes.status === 401 && data.reauth_required) {
          setReauthRequired(true)
          setInstallUrl(data.install_url ?? null)
          return
        }
        throw new Error(data.error ?? 'Failed to fetch repositories')
      }

      const githubData = await githubRes.json()
      setGithubRepos(githubData.repositories ?? [])
      setInstallUrl(githubData.install_url ?? null)
      setNeedsInstall(Boolean(githubData.needs_install))
      setAppConfigured(githubData.app_configured !== false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function connectRepository(repo: GitHubRepository) {
    try {
      setConnecting(repo.id)
      setError(null)

      const res = await fetch('/api/repositories/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repository_id: repo.id,
          installation_id: repo.installation_id,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        if (res.status === 401 && data.reauth_required) {
          setReauthRequired(true)
          return
        }
        throw new Error(data.error ?? 'Failed to connect repository')
      }

      setConnectedRepos((prev) => {
        const filtered = prev.filter((r) => r.id !== data.repository.id)
        return [data.repository, ...filtered]
      })
      setSyncTriggers((prev) => ({
        ...prev,
        [data.repository.id]: (prev[data.repository.id] ?? 0) + 1,
      }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect repository')
    } finally {
      setConnecting(null)
    }
  }

  async function syncRepository(repoId: string) {
    try {
      setSyncing(repoId)
      setError(null)

      const res = await fetch(`/api/repositories/${repoId}/sync`, {
        method: 'POST',
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'Sync failed')
      }

      setSyncTriggers((prev) => ({
        ...prev,
        [repoId]: (prev[repoId] ?? 0) + 1,
      }))
      await refreshConnectedRepos()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sync failed')
    } finally {
      setSyncing(null)
    }
  }

  const isConnected = (githubId: number) =>
    connectedRepos.some((r) => r.github_id === githubId && Boolean(r.installation_id))

  const hasLegacyRepos = connectedRepos.some((r) => !r.installation_id)

  if (loading) {
    return <SkeletonRows rows={5} withHeader />
  }

  return (
    <div className="space-y-10 sm:space-y-12">
      <PageHeader
        marker="GitHub App"
        title="Repositories"
        description="DevPulse uses a read-only GitHub App with short-lived installation tokens. You choose which repositories to connect."
        actions={
          installUrl ? (
            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Configure GitHub App
            </a>
          ) : undefined
        }
      />

      {reauthRequired && (
        <AppStatePanel
          tone="warn"
          icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
          title="GitHub session expired"
          description="Sign in again to verify your repository access with GitHub."
          action={
            <a
              href="/auth/login?next=%2Frepositories"
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Sign in again
            </a>
          }
        />
      )}

      {(needsInstall || hasLegacyRepos) && !reauthRequired && (
        <AppStatePanel
          tone="warn"
          icon={<AlertTriangle className="h-4 w-4 text-status-warn" aria-hidden="true" />}
          title={
            hasLegacyRepos
              ? 'Reinstall to continue'
              : 'Install the DevPulse GitHub App'
          }
          description={
            !appConfigured
              ? 'Server setup incomplete: GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY are not configured yet.'
              : hasLegacyRepos
                ? 'DevPulse has upgraded from legacy OAuth tokens to a read-only GitHub App. Install the GitHub App and reconnect your repositories to resume syncing and security scans.'
                : 'Install the read-only DevPulse GitHub App on your account or organization and choose which repositories to grant access to.'
          }
          action={
            installUrl ? (
              <a
                href={installUrl}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {hasLegacyRepos ? 'Reinstall GitHub App' : 'Install GitHub App'}
              </a>
            ) : undefined
          }
        />
      )}

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not load repositories"
          description={error}
          action={
            <button
              type="button"
              onClick={fetchData}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {/* Connected repositories */}
      <section aria-labelledby="connected-heading" className="space-y-3">
        <div className="space-y-1.5">
          <SectionMarker>Active connections</SectionMarker>
          <h2 id="connected-heading" className="font-serif text-2xl font-light">
            Connected ({connectedRepos.length})
          </h2>
        </div>

        {connectedRepos.length === 0 ? (
          <EmptyState
            icon={<GitBranch className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
            title="No connected repositories yet"
            description="Choose any repository from your GitHub App installation below to start syncing and scanning."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {connectedRepos.map((repo) => (
              <li key={repo.id} className="p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Link
                        href={`/dashboard/${repo.id}`}
                        className="font-mono text-sm font-medium text-foreground hover:text-status-info hover:underline truncate"
                      >
                        {repo.full_name}
                      </Link>
                      <SyncStatusBadge status={repo.sync_status} />
                    </div>
                    {repo.description && (
                      <p className="text-xs text-muted-foreground truncate">
                        {repo.description}
                      </p>
                    )}
                    <p className="text-xs font-mono text-muted-foreground">
                      {repo.last_synced_at
                        ? `Last synced ${formatUtcDateTime(repo.last_synced_at)}`
                        : 'Not synced yet'}
                    </p>
                    {!repo.installation_id && (
                      <p className="text-xs text-status-warn">
                        Reinstall GitHub App to continue syncing this repository.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      disabled={syncing === repo.id || !repo.installation_id}
                      onClick={() => syncRepository(repo.id)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${syncing === repo.id ? 'animate-spin motion-reduce:animate-none' : ''}`}
                        aria-hidden="true"
                      />
                      {syncing === repo.id ? 'Starting…' : 'Sync'}
                    </button>
                    <DisconnectRepoButton
                      repositoryId={repo.id}
                      repoFullName={repo.full_name}
                      onDisconnected={() =>
                        setConnectedRepos((prev) => prev.filter((r) => r.id !== repo.id))
                      }
                    />
                  </div>
                </div>

                <JobProgress
                  repositoryId={repo.id}
                  jobType="sync"
                  compact
                  initialActive={
                    repo.sync_status === 'queued' ||
                    repo.sync_status === 'syncing' ||
                    repo.sync_status === 'error'
                  }
                  triggerCount={syncTriggers[repo.id] ?? 0}
                  onComplete={refreshConnectedRepos}
                  onRetry={() => syncRepository(repo.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Available repositories */}
      {githubRepos.length > 0 && (
        <section aria-labelledby="available-heading" className="space-y-3">
          <div className="space-y-1.5">
            <SectionMarker>GitHub App scope</SectionMarker>
            <h2 id="available-heading" className="font-serif text-2xl font-light">
              Available via GitHub App ({githubRepos.length})
            </h2>
          </div>

          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {githubRepos.map((repo) => {
              const connected = isConnected(repo.id)
              return (
                <li
                  key={repo.id}
                  className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    connected ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {repo.private ? (
                      <Lock className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Globe className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0 space-y-1">
                      <p className="font-mono text-sm font-medium text-foreground truncate">
                        {repo.full_name}
                      </p>
                      {repo.description && (
                        <p className="text-xs text-muted-foreground truncate">
                          {repo.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground flex-wrap">
                        {repo.language && <span>{repo.language}</span>}
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          {repo.stargazers_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <GitFork className="h-3 w-3" aria-hidden="true" />
                          {repo.forks_count}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={connected || connecting === repo.id}
                    onClick={() => !connected && connectRepository(repo)}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium shrink-0 transition-colors self-start sm:self-auto ${
                      connected
                        ? 'border border-border bg-secondary text-muted-foreground'
                        : 'bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50'
                    }`}
                  >
                    {connected ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Connected
                      </>
                    ) : connecting === repo.id ? (
                      'Connecting…'
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Connect
                      </>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
