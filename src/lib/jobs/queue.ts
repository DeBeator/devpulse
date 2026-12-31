import type { Octokit } from '@octokit/rest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getInstallationOctokit, isGitHubAppConfigured } from '@/lib/github/app'
import {
  checkHasReadme,
  syncCommits,
  syncPullRequests,
  syncIssues,
  syncReleases,
  syncContributors,
} from '@/lib/github/sync'
import { scanRepository } from '@/lib/security/scanner'
import {
  createCriticalFindingAlerts,
  findingFingerprint,
  type InsertedFindingForAlert,
} from '@/lib/alerts/critical-findings'

export type JobType = 'sync' | 'scan'

export const DEFAULT_LOCK_TIMEOUT_SECONDS = 120
export const DEFAULT_BATCH_MAX_STEPS = 8
export const DEFAULT_BATCH_MAX_DURATION_MS = 45_000

export interface SyncJobRecord {
  id: string
  repository_id: string
  job_type: JobType
  status: 'pending' | 'running' | 'completed' | 'failed'
  attempts: number
  max_attempts: number
  next_run_at: string
  locked_at: string | null
  locked_by: string | null
  cursor: Record<string, unknown>
  error: string | null
}

/**
 * Returns true if a job is currently eligible to be claimed by a worker:
 * either pending and due (`next_run_at <= now`), or running with a stale lock.
 */
export function isJobClaimable(
  job: {
    status: string
    next_run_at?: string | null
    locked_at?: string | null
  } | null,
  nowMs: number = Date.now(),
  lockTimeoutSeconds: number = DEFAULT_LOCK_TIMEOUT_SECONDS
): boolean {
  if (!job) return false
  if (job.status === 'pending') {
    if (!job.next_run_at) return true
    const nextRunMs = new Date(job.next_run_at).getTime()
    return Number.isNaN(nextRunMs) || nextRunMs <= nowMs
  }
  if (job.status === 'running' && job.locked_at) {
    const lockedMs = new Date(job.locked_at).getTime()
    if (!Number.isNaN(lockedMs)) {
      return lockedMs < nowMs - lockTimeoutSeconds * 1000
    }
  }
  return false
}

/**
 * Exponential backoff in seconds: 30s, 60s, 120s, 240s, ... capped at 1 hour.
 */
export function computeBackoffSeconds(attempt: number): number {
  const safeAttempt = Math.max(1, attempt)
  return Math.min(3600, 30 * Math.pow(2, safeAttempt - 1))
}

/**
 * Determine whether a GitHub API error is a rate-limit response and return
 * the epoch seconds to wait until (if available).
 */
export function extractRateLimitReset(err: unknown): number | null {
  const e = err as {
    status?: number
    response?: { headers?: Record<string, string | undefined> }
  }
  if (e?.status !== 403 && e?.status !== 429) return null
  const remaining = e?.response?.headers?.['x-ratelimit-remaining']
  const reset = e?.response?.headers?.['x-ratelimit-reset']
  if (remaining === '0' && reset) {
    const parsed = Number(reset)
    if (!Number.isNaN(parsed)) return parsed
  }
  return null
}

function logJobStep(payload: {
  jobId: string
  repositoryId: string
  jobType: JobType
  step: string
  outcome: 'completed' | 'next_step' | 'rate_limited' | 'retry' | 'failed'
  durationMs: number
  attempts: number
  error?: string | null
}) {
  // Never log secrets, tokens, or authorization headers
  console.info(
    JSON.stringify({
      event: 'sync_job_step',
      ...payload,
      error: payload.error ? payload.error.slice(0, 200) : undefined,
    })
  )
}

/**
 * Enqueue a sync or security scan job. Deduplicates against any existing
 * pending/running job of the same type for the repository.
 */
export async function enqueueJob(
  supabase: SupabaseClient,
  repositoryId: string,
  jobType: JobType
): Promise<{ id: string; alreadyQueued: boolean }> {
  const { data: existing } = await supabase
    .from('sync_jobs')
    .select('id')
    .eq('repository_id', repositoryId)
    .eq('job_type', jobType)
    .in('status', ['pending', 'running'])
    .limit(1)
    .maybeSingle()

  if (existing) {
    return { id: existing.id, alreadyQueued: true }
  }

  const { data: job, error } = await supabase
    .from('sync_jobs')
    .insert({
      repository_id: repositoryId,
      job_type: jobType,
      status: 'pending',
      next_run_at: new Date().toISOString(),
      cursor: { step: jobType === 'sync' ? 'commits' : 'scan' },
    })
    .select('id')
    .single()

  if (error || !job) {
    throw new Error(`Failed to enqueue ${jobType} job: ${error?.message ?? 'unknown'}`)
  }

  if (jobType === 'sync') {
    await supabase
      .from('repositories')
      .update({ sync_status: 'queued', sync_error: null })
      .eq('id', repositoryId)
  }

  return { id: job.id, alreadyQueued: false }
}

type SyncStep = 'commits' | 'pull_requests' | 'issues' | 'releases_and_meta'

interface BatchCache {
  octokitByInstallation: Map<number, Octokit>
  rateLimitChecked: Set<number>
}

/**
 * Execute one resumable step of a claimed job. Returns `done: false` if more
 * steps remain and should be resumed on the next loop iteration or worker tick.
 */
async function executeJobStep(
  supabase: SupabaseClient,
  job: SyncJobRecord,
  cache: BatchCache
): Promise<{ done: boolean; nextCursor?: Record<string, unknown>; rateLimited?: boolean }> {
  const { data: repository, error: repoErr } = await supabase
    .from('repositories')
    .select('id, user_id, full_name, installation_id, last_synced_at')
    .eq('id', job.repository_id)
    .maybeSingle()

  if (repoErr || !repository) {
    throw new Error('Repository not found')
  }

  if (!repository.installation_id) {
    throw new Error('GitHub App installation missing. Reinstall to continue.')
  }

  if (!isGitHubAppConfigured()) {
    throw new Error('GitHub App is not configured on the server')
  }

  const [owner, repo] = repository.full_name.split('/')
  if (!owner || !repo) {
    throw new Error(`Invalid repository full_name: ${repository.full_name}`)
  }

  let octokit = cache.octokitByInstallation.get(repository.installation_id)
  if (!octokit) {
    octokit = await getInstallationOctokit(repository.installation_id)
    cache.octokitByInstallation.set(repository.installation_id, octokit)
  }

  // Check rate limit once per installation per batch
  if (!cache.rateLimitChecked.has(repository.installation_id)) {
    const rateLimit = await octokit.rateLimit.get().catch(() => null)
    cache.rateLimitChecked.add(repository.installation_id)
    const remaining = rateLimit?.data?.resources?.core?.remaining ?? 5000
    if (remaining < 50) {
      const resetAt = rateLimit?.data?.resources?.core?.reset
      const waitMs = resetAt ? Math.max(60_000, resetAt * 1000 - Date.now() + 10_000) : 300_000
      await supabase
        .from('sync_jobs')
        .update({
          status: 'pending',
          locked_at: null,
          locked_by: null,
          next_run_at: new Date(Date.now() + waitMs).toISOString(),
          error: 'Deferred due to GitHub rate limit',
        })
        .eq('id', job.id)
      return { done: false, rateLimited: true }
    }
  }

  if (job.job_type === 'scan') {
    const { data: scan, error: scanErr } = await supabase
      .from('security_scans')
      .insert({
        repository_id: repository.id,
        status: 'running',
        started_at: new Date().toISOString(),
      })
      .select('id')
      .single()

    if (scanErr || !scan) {
      throw new Error(`Failed to create security scan: ${scanErr?.message}`)
    }

    try {
      const { data: prevOpenFindings } = await supabase
        .from('security_findings')
        .select('file_path, line_number, secret_type')
        .eq('repository_id', repository.id)
        .eq('status', 'open')

      const previouslyOpenFingerprints = new Set(
        (prevOpenFindings ?? []).map((f) => findingFingerprint(f))
      )

      const result = await scanRepository(octokit, owner, repo, 'quick')

      if (!result.is_partial) {
        const { error: resolveErr } = await supabase
          .from('security_findings')
          .update({
            status: 'resolved',
            resolved_at: new Date().toISOString(),
          })
          .eq('repository_id', repository.id)
          .eq('status', 'open')
        if (resolveErr) throw new Error(resolveErr.message)
      }

      if (result.findings.length > 0) {
        const { data: insertedFindings, error: insertErr } = await supabase
          .from('security_findings')
          .insert(
            result.findings.map((f) => ({
              scan_id: scan.id,
              repository_id: repository.id,
              file_path: f.file_path,
              line_number: f.line_number,
              secret_type: f.secret_type,
              severity: f.severity,
              status: 'open',
            }))
          )
          .select('id, file_path, line_number, secret_type, severity')
        if (insertErr) throw new Error(insertErr.message)

        if (repository.user_id && insertedFindings && insertedFindings.length > 0) {
          await createCriticalFindingAlerts(supabase, {
            userId: repository.user_id,
            repositoryId: repository.id,
            repoFullName: repository.full_name,
            insertedFindings: insertedFindings as InsertedFindingForAlert[],
            previouslyOpenFingerprints,
          })
        }
      }

      const { error: updateErr } = await supabase
        .from('security_scans')
        .update({
          status: result.is_partial ? 'partial' : 'completed',
          completed_at: new Date().toISOString(),
          files_scanned: result.files_scanned,
          findings_count: result.findings.length,
          is_capped: result.is_capped,
          cap_reason: result.cap_reason,
        })
        .eq('id', scan.id)

      if (updateErr) throw new Error(updateErr.message)
      return { done: true }
    } catch (err) {
      await supabase
        .from('security_scans')
        .update({ status: 'failed', completed_at: new Date().toISOString() })
        .eq('id', scan.id)
      throw err
    }
  }

  // Resumable incremental sync steps
  const step = ((job.cursor?.step as SyncStep) || 'commits') as SyncStep
  const isFirstSync = !repository.last_synced_at

  await supabase
    .from('repositories')
    .update({ sync_status: 'syncing', sync_error: null })
    .eq('id', repository.id)

  const sinceDate = new Date()
  if (repository.last_synced_at) {
    sinceDate.setTime(new Date(repository.last_synced_at).getTime() - 60 * 60 * 1000)
  } else {
    sinceDate.setDate(sinceDate.getDate() - 90)
  }
  const sinceIso = sinceDate.toISOString()

  if (step === 'commits') {
    const commits = await syncCommits(
      octokit,
      owner,
      repo,
      sinceIso,
      isFirstSync ? 2 : 3
    )
    if (commits.length > 0) {
      const { error } = await supabase.from('commits').upsert(
        commits.map((c) => ({ ...c, repository_id: repository.id })),
        { onConflict: 'repository_id,sha' }
      )
      if (error) throw new Error(`Commits upsert failed: ${error.message}`)
    }
    return { done: false, nextCursor: { step: 'pull_requests' } }
  }

  if (step === 'pull_requests') {
    // Use smaller page sizes on first sync so GraphQL stays fast and avoids timeouts
    const prs = await syncPullRequests(
      octokit,
      owner,
      repo,
      isFirstSync ? 2 : 3,
      isFirstSync ? 30 : 40
    )
    if (prs.length > 0) {
      const { error } = await supabase.from('pull_requests').upsert(
        prs.map((pr) => ({ ...pr, repository_id: repository.id })),
        { onConflict: 'repository_id,github_id' }
      )
      if (error) throw new Error(`PRs upsert failed: ${error.message}`)
    }
    return { done: false, nextCursor: { step: 'issues' } }
  }

  if (step === 'issues') {
    const issues = await syncIssues(
      octokit,
      owner,
      repo,
      repository.last_synced_at ? sinceIso : undefined,
      isFirstSync ? 2 : 3
    )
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
    return { done: false, nextCursor: { step: 'releases_and_meta' } }
  }

  // Final step: fetch releases, contributors, and README check in parallel
  const [releases, contributors, hasReadme] = await Promise.all([
    syncReleases(octokit, owner, repo, isFirstSync ? 2 : 3),
    syncContributors(octokit, owner, repo),
    checkHasReadme(octokit, owner, repo),
  ])

  // Upsert releases and contributors in parallel
  const [releasesErr, contributorsErr] = await Promise.all([
    releases.length > 0
      ? supabase
          .from('releases')
          .upsert(
            releases.map((r) => ({ ...r, repository_id: repository.id })),
            { onConflict: 'repository_id,github_id' }
          )
          .then((r) => r.error)
      : Promise.resolve(null),
    contributors.length > 0
      ? supabase
          .from('contributors')
          .upsert(
            contributors.map((c) => ({ ...c, repository_id: repository.id })),
            { onConflict: 'repository_id,github_login' }
          )
          .then((r) => r.error)
      : Promise.resolve(null),
  ])

  if (releasesErr) throw new Error(`Releases upsert failed: ${releasesErr.message}`)
  if (contributorsErr) {
    throw new Error(`Contributors upsert failed: ${contributorsErr.message}`)
  }

  const { error: finishErr } = await supabase
    .from('repositories')
    .update({
      sync_status: 'synced',
      sync_error: null,
      has_readme: hasReadme,
      last_synced_at: new Date().toISOString(),
    })
    .eq('id', repository.id)

  if (finishErr) {
    throw new Error(`Failed to mark repository synced: ${finishErr.message}`)
  }

  return { done: true }
}

async function claimNextJob(
  supabase: SupabaseClient,
  workerId: string,
  lockTimeoutSeconds: number,
  repositoryId?: string,
  onlyRepository?: boolean
): Promise<SyncJobRecord | undefined> {
  const args: Record<string, unknown> = {
    p_worker_id: workerId,
    p_lock_timeout_seconds: lockTimeoutSeconds,
  }
  if (repositoryId) {
    args.p_repository_id = repositoryId
    args.p_only_repository = Boolean(onlyRepository)
  }

  let { data: claimed, error: claimErr } = await supabase.rpc(
    'claim_next_sync_job',
    args
  )

  // Backward compatibility if migration 016 (4-arg RPC) has not been applied yet
  if (
    claimErr &&
    repositoryId &&
    /function.*claim_next_sync_job|PGRST202|42883/i.test(
      `${claimErr.code ?? ''} ${claimErr.message ?? ''}`
    )
  ) {
    const fallback = await supabase.rpc('claim_next_sync_job', {
      p_worker_id: workerId,
      p_lock_timeout_seconds: lockTimeoutSeconds,
    })
    claimed = fallback.data
    claimErr = fallback.error
  }

  if (claimErr) {
    throw new Error(`Failed to claim sync job: ${claimErr.message}`)
  }

  return Array.isArray(claimed) ? (claimed[0] as SyncJobRecord | undefined) : undefined
}

/**
 * Claim and process a bounded batch of jobs within serverless function limits.
 * When `repositoryId` is provided, prioritizes (or restricts to) that repository
 * and continues until its job completes or the time budget is reached.
 */
export async function processJobBatch(
  supabase: SupabaseClient,
  workerId: string,
  options?: {
    repositoryId?: string
    onlyRepository?: boolean
    maxSteps?: number
    maxDurationMs?: number
    lockTimeoutSeconds?: number
  }
): Promise<{ processed: number; completed: number; requeued: number; failed: number }> {
  const maxSteps = options?.maxSteps ?? DEFAULT_BATCH_MAX_STEPS
  const maxDurationMs = options?.maxDurationMs ?? DEFAULT_BATCH_MAX_DURATION_MS
  const lockTimeoutSeconds =
    options?.lockTimeoutSeconds ?? DEFAULT_LOCK_TIMEOUT_SECONDS
  const startedAt = Date.now()

  const cache: BatchCache = {
    octokitByInstallation: new Map(),
    rateLimitChecked: new Set(),
  }

  let processed = 0
  let completed = 0
  let requeued = 0
  let failed = 0

  while (processed < maxSteps && Date.now() - startedAt < maxDurationMs) {
    const job = await claimNextJob(
      supabase,
      workerId,
      lockTimeoutSeconds,
      options?.repositoryId,
      options?.onlyRepository
    )
    if (!job) break

    processed++
    const stepStartedAt = Date.now()
    const stepName =
      typeof job.cursor?.step === 'string' ? job.cursor.step : job.job_type

    try {
      const outcome = await executeJobStep(supabase, job, cache)
      const durationMs = Date.now() - stepStartedAt

      if (outcome.done) {
        await supabase
          .from('sync_jobs')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
            locked_at: null,
            locked_by: null,
            error: null,
          })
          .eq('id', job.id)
        completed++
        logJobStep({
          jobId: job.id,
          repositoryId: job.repository_id,
          jobType: job.job_type,
          step: stepName,
          outcome: 'completed',
          durationMs,
          attempts: job.attempts,
        })
      } else if (outcome.nextCursor) {
        // Re-queue immediately for the next step without counting as a retry failure
        await supabase
          .from('sync_jobs')
          .update({
            status: 'pending',
            attempts: Math.max(0, job.attempts - 1),
            cursor: outcome.nextCursor,
            locked_at: null,
            locked_by: null,
            next_run_at: new Date().toISOString(),
          })
          .eq('id', job.id)
        requeued++
        logJobStep({
          jobId: job.id,
          repositoryId: job.repository_id,
          jobType: job.job_type,
          step: stepName,
          outcome: 'next_step',
          durationMs,
          attempts: job.attempts,
        })
      } else {
        requeued++
        logJobStep({
          jobId: job.id,
          repositoryId: job.repository_id,
          jobType: job.job_type,
          step: stepName,
          outcome: outcome.rateLimited ? 'rate_limited' : 'next_step',
          durationMs,
          attempts: job.attempts,
        })
      }
    } catch (err) {
      const durationMs = Date.now() - stepStartedAt
      const message = err instanceof Error ? err.message : 'Job failed'
      const rateLimitReset = extractRateLimitReset(err)
      const exhausted = job.attempts >= job.max_attempts

      if (exhausted && !rateLimitReset) {
        await supabase
          .from('sync_jobs')
          .update({
            status: 'failed',
            completed_at: new Date().toISOString(),
            locked_at: null,
            locked_by: null,
            error: message,
          })
          .eq('id', job.id)

        if (job.job_type === 'sync') {
          await supabase
            .from('repositories')
            .update({ sync_status: 'error', sync_error: message })
            .eq('id', job.repository_id)
        }
        failed++
        logJobStep({
          jobId: job.id,
          repositoryId: job.repository_id,
          jobType: job.job_type,
          step: stepName,
          outcome: 'failed',
          durationMs,
          attempts: job.attempts,
          error: message,
        })
      } else {
        const nextRunMs = rateLimitReset
          ? Math.max(60_000, rateLimitReset * 1000 - Date.now() + 10_000)
          : computeBackoffSeconds(job.attempts) * 1000

        await supabase
          .from('sync_jobs')
          .update({
            status: 'pending',
            locked_at: null,
            locked_by: null,
            next_run_at: new Date(Date.now() + nextRunMs).toISOString(),
            error: message,
          })
          .eq('id', job.id)
        requeued++
        logJobStep({
          jobId: job.id,
          repositoryId: job.repository_id,
          jobType: job.job_type,
          step: stepName,
          outcome: rateLimitReset ? 'rate_limited' : 'retry',
          durationMs,
          attempts: job.attempts,
          error: message,
        })
      }
    }
  }

  return { processed, completed, requeued, failed }
}
