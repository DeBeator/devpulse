import type { SupabaseClient } from '@supabase/supabase-js'
import type { Octokit } from '@octokit/rest'
import {
  checkHasReadme,
  syncCommits,
  syncPullRequests,
  syncIssues,
  syncReleases,
  syncContributors,
} from './sync'

export interface SyncCounts {
  commits: number
  pull_requests: number
  issues: number
  releases: number
  contributors: number
  has_readme: boolean
}

/**
 * Syncs repository data from GitHub into Supabase and checks every write result.
 * Marks repository as `synced` ONLY when every write succeeds; otherwise records
 * `sync_status = 'error'` and `sync_error`.
 */
export async function syncRepositoryData(
  supabase: SupabaseClient,
  octokit: Octokit,
  repository: { id: string; full_name: string; last_synced_at?: string | null },
  options?: { incremental?: boolean }
): Promise<SyncCounts> {
  const [owner, repo] = repository.full_name.split('/')
  if (!owner || !repo) {
    throw new Error(`Invalid repository full_name: ${repository.full_name}`)
  }

  const { error: startErr } = await supabase
    .from('repositories')
    .update({ sync_status: 'syncing', sync_error: null })
    .eq('id', repository.id)

  if (startErr) {
    // Fallback if sync_error column does not exist yet
    const { error: fallbackErr } = await supabase
      .from('repositories')
      .update({ sync_status: 'syncing' })
      .eq('id', repository.id)
    if (fallbackErr) {
      throw new Error(`Failed to update sync status: ${fallbackErr.message}`)
    }
  }

  try {
    const sinceDate = new Date()
    if (options?.incremental && repository.last_synced_at) {
      // Overlap by 1 hour to avoid boundary misses
      const lastSync = new Date(repository.last_synced_at)
      sinceDate.setTime(lastSync.getTime() - 60 * 60 * 1000)
    } else {
      sinceDate.setDate(sinceDate.getDate() - 90)
    }
    const sinceIso = sinceDate.toISOString()

    const [commits, pullRequests, issues, releases, contributors, hasReadme] =
      await Promise.all([
        syncCommits(octokit, owner, repo, sinceIso),
        syncPullRequests(octokit, owner, repo),
        syncIssues(octokit, owner, repo, options?.incremental ? sinceIso : undefined),
        syncReleases(octokit, owner, repo),
        syncContributors(octokit, owner, repo),
        checkHasReadme(octokit, owner, repo),
      ])

    if (commits.length > 0) {
      const { error } = await supabase.from('commits').upsert(
        commits.map((c) => ({ ...c, repository_id: repository.id })),
        { onConflict: 'repository_id,sha' }
      )
      if (error) throw new Error(`Commits upsert failed: ${error.message}`)
    }

    if (pullRequests.length > 0) {
      const { error } = await supabase.from('pull_requests').upsert(
        pullRequests.map((pr) => ({ ...pr, repository_id: repository.id })),
        { onConflict: 'repository_id,github_id' }
      )
      if (error) throw new Error(`Pull requests upsert failed: ${error.message}`)
    }

    if (issues.length > 0) {
      const { error } = await supabase.from('issues').upsert(
        issues.map((issue) => ({
          ...issue,
          repository_id: repository.id,
          labels: issue.labels,
        })),
        { onConflict: 'repository_id,github_id' }
      )
      if (error) throw new Error(`Issues upsert failed: ${error.message}`)
    }

    if (releases.length > 0) {
      const { error } = await supabase.from('releases').upsert(
        releases.map((r) => ({ ...r, repository_id: repository.id })),
        { onConflict: 'repository_id,github_id' }
      )
      if (error) throw new Error(`Releases upsert failed: ${error.message}`)
    }

    if (contributors.length > 0) {
      const { error } = await supabase.from('contributors').upsert(
        contributors.map((c) => ({ ...c, repository_id: repository.id })),
        { onConflict: 'repository_id,github_login' }
      )
      if (error) throw new Error(`Contributors upsert failed: ${error.message}`)
    }

    const syncedAt = new Date().toISOString()
    const { error: finishErr } = await supabase
      .from('repositories')
      .update({
        sync_status: 'synced',
        sync_error: null,
        has_readme: hasReadme,
        last_synced_at: syncedAt,
      })
      .eq('id', repository.id)

    if (finishErr) {
      // Fallback if new columns haven't been migrated yet
      const { error: fallbackFinishErr } = await supabase
        .from('repositories')
        .update({
          sync_status: 'synced',
          last_synced_at: syncedAt,
        })
        .eq('id', repository.id)
      if (fallbackFinishErr) {
        throw new Error(`Failed to finalize sync status: ${fallbackFinishErr.message}`)
      }
    }

    return {
      commits: commits.length,
      pull_requests: pullRequests.length,
      issues: issues.length,
      releases: releases.length,
      contributors: contributors.length,
      has_readme: hasReadme,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed'
    const { error: errUpdate } = await supabase
      .from('repositories')
      .update({ sync_status: 'error', sync_error: message })
      .eq('id', repository.id)

    if (errUpdate) {
      await supabase
        .from('repositories')
        .update({ sync_status: 'error' })
        .eq('id', repository.id)
    }

    throw err
  }
}
