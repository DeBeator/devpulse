'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Lock,
  Globe,
  Star,
  GitFork,
  Plus,
  Check,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react'
import type { GitHubRepository, ConnectedRepository } from '@/types'
import DisconnectRepoButton from '@/app/(dashboard)/dashboard/[id]/disconnect-repo-button'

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
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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

      // Send only repository_id and installation_id — server verifies ownership
      // and fetches all authoritative metadata from GitHub.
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect repository')
    } finally {
      setConnecting(null)
    }
  }

  async function syncRepository(repoId: string) {
    try {
      setSyncing(repoId)
      setSyncNotice(null)
      setError(null)

      const res = await fetch(`/api/repositories/${repoId}/sync`, {
        method: 'POST',
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'Sync failed')
      }

      const connectedRes = await fetch('/api/repositories')
      if (connectedRes.ok) {
        const connectedData = await connectedRes.json()
        setConnectedRepos(connectedData.repositories ?? [])
      }

      if (data.queued) {
        setSyncNotice('Sync job queued. Status will update as batches complete.')
      } else if (data.synced) {
        setSyncNotice(
          `Synced ${data.synced.commits} commits, ${data.synced.pull_requests} PRs, ${data.synced.issues} issues, ${data.synced.releases} releases.`
        )
      }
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
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">Repositories</h1>
          <p className="text-muted-foreground mt-1">
            Select a GitHub repository to monitor with DevPulse.
          </p>
        </div>
        <div className="grid gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Repositories</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            DevPulse uses a read-only GitHub App with short-lived installation tokens.
          </p>
        </div>
        {installUrl && (
          <Button asChild variant="outline" size="sm">
            <a href={installUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5 mr-2" />
              Configure GitHub App
            </a>
          </Button>
        )}
      </div>

      {reauthRequired && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="pt-5 pb-5 flex items-center justify-between gap-4 flex-wrap">
            <div className="space-y-1">
              <p className="text-sm font-semibold">GitHub session expired</p>
              <p className="text-xs text-muted-foreground">
                Sign in again to verify your repository access with GitHub.
              </p>
            </div>
            <Button asChild size="sm">
              <a href="/auth/login?next=%2Frepositories">Sign in again</a>
            </Button>
          </CardContent>
        </Card>
      )}

      {(needsInstall || hasLegacyRepos) && !reauthRequired && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="pt-5 pb-5 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold">
                  {hasLegacyRepos
                    ? 'Reinstall to continue'
                    : 'Install the DevPulse GitHub App'}
                </h2>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {hasLegacyRepos
                    ? 'DevPulse has upgraded from legacy OAuth tokens to a read-only GitHub App. Install the GitHub App and reconnect your repositories to resume syncing and security scans.'
                    : 'Install the read-only DevPulse GitHub App on your account or organization and choose which repositories to grant access to.'}
                </p>
                {!appConfigured && (
                  <p className="text-xs text-destructive">
                    Server setup incomplete: GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY are not configured yet.
                  </p>
                )}
                {installUrl ? (
                  <div className="pt-1">
                    <Button asChild size="sm">
                      <a href={installUrl}>
                        <ExternalLink className="h-3.5 w-3.5 mr-2" />
                        {hasLegacyRepos
                          ? 'Reinstall GitHub App'
                          : 'Install GitHub App'}
                      </a>
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Set NEXT_PUBLIC_GITHUB_APP_SLUG to enable the one-click install button.
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive flex items-center justify-between gap-2">
          <span>{error}</span>
          <Button onClick={fetchData} variant="outline" size="sm">
            Retry
          </Button>
        </div>
      )}

      {connectedRepos.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            Connected ({connectedRepos.length})
          </h2>
          <div className="grid gap-3">
            {connectedRepos.map((repo) => (
              <Card key={repo.id} className="border-primary/20 bg-primary/5">
                <CardContent className="py-4 px-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <Check className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{repo.full_name}</p>
                      {repo.description && (
                        <p className="text-xs text-muted-foreground truncate">
                          {repo.description}
                        </p>
                      )}
                      {repo.last_synced_at && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Last synced: {new Date(repo.last_synced_at).toLocaleString()}
                        </p>
                      )}
                      {!repo.installation_id && (
                        <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                          Reinstall GitHub App to continue syncing this repository.
                        </p>
                      )}
                      {repo.sync_status === 'error' && repo.sync_error && (
                        <p className="text-xs text-destructive mt-0.5">
                          Sync error: {repo.sync_error}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="secondary">{repo.sync_status}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={syncing === repo.id || !repo.installation_id}
                      onClick={() => syncRepository(repo.id)}
                    >
                      {syncing === repo.id ? 'Syncing...' : 'Sync'}
                    </Button>
                    <DisconnectRepoButton
                      repositoryId={repo.id}
                      repoFullName={repo.full_name}
                      onDisconnected={() =>
                        setConnectedRepos((prev) => prev.filter((r) => r.id !== repo.id))
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {syncNotice && (
            <div className="rounded-md bg-primary/5 border border-primary/20 p-3 text-sm text-muted-foreground">
              {syncNotice}
            </div>
          )}
        </div>
      )}

      {githubRepos.length > 0 && (
        <div>
          <h2 className="text-sm font-medium text-muted-foreground mb-3">
            Available via GitHub App ({githubRepos.length})
          </h2>
          <div className="grid gap-3">
            {githubRepos.map((repo) => {
              const connected = isConnected(repo.id)
              return (
                <Card key={repo.id} className={connected ? 'opacity-60' : ''}>
                  <CardContent className="py-4 px-5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      {repo.private ? (
                        <Lock className="h-4 w-4 text-muted-foreground shrink-0" />
                      ) : (
                        <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{repo.full_name}</p>
                        {repo.description && (
                          <p className="text-xs text-muted-foreground truncate">
                            {repo.description}
                          </p>
                        )}
                        <div className="flex items-center gap-3 mt-1">
                          {repo.language && (
                            <span className="text-xs text-muted-foreground">
                              {repo.language}
                            </span>
                          )}
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Star className="h-3 w-3" />
                            {repo.stargazers_count}
                          </span>
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <GitFork className="h-3 w-3" />
                            {repo.forks_count}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={connected ? 'secondary' : 'default'}
                      disabled={connected || connecting === repo.id}
                      onClick={() => !connected && connectRepository(repo)}
                    >
                      {connected ? (
                        <>
                          <Check className="h-3 w-3 mr-1" /> Connected
                        </>
                      ) : connecting === repo.id ? (
                        'Connecting...'
                      ) : (
                        <>
                          <Plus className="h-3 w-3 mr-1" /> Connect
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
