import type { JobType } from './queue'

export type JobDisplayState =
  | 'waiting'
  | 'running'
  | 'waiting_to_retry'
  | 'done'
  | 'failed'

export interface SyncStepInfo {
  key: 'commits' | 'pull_requests' | 'issues' | 'releases_and_meta'
  index: number // 1..4
  label: string
}

export const SYNC_STEPS: SyncStepInfo[] = [
  { key: 'commits', index: 1, label: 'Syncing commits' },
  { key: 'pull_requests', index: 2, label: 'Syncing pull requests' },
  { key: 'issues', index: 3, label: 'Syncing issues' },
  { key: 'releases_and_meta', index: 4, label: 'Syncing releases & README' },
]

export const TOTAL_SYNC_STEPS = SYNC_STEPS.length

export interface RawSyncJobRow {
  id: string
  repository_id: string
  job_type: JobType
  status: 'pending' | 'running' | 'completed' | 'failed'
  attempts: number
  max_attempts: number
  next_run_at: string
  cursor: Record<string, unknown> | null
  error: string | null
  created_at: string
  started_at?: string | null
  completed_at?: string | null
}

export interface JobProgressPayload {
  id: string
  jobType: JobType
  state: JobDisplayState
  stateLabel: string
  stepIndex: number | null
  totalSteps: number | null
  stepLabel: string
  percent: number | null
  indeterminate: boolean
  attempts: number
  maxAttempts: number
  nextRunAt: string | null
  error: string | null
  completedAt: string | null
  filesScanned: number | null
}

const STATE_LABELS: Record<JobDisplayState, string> = {
  waiting: 'Waiting',
  running: 'Running',
  waiting_to_retry: 'Waiting to retry',
  done: 'Done',
  failed: 'Failed',
}

function findSyncStep(cursor: Record<string, unknown> | null): SyncStepInfo {
  const stepKey = typeof cursor?.step === 'string' ? cursor.step : 'commits'
  return SYNC_STEPS.find((s) => s.key === stepKey) ?? SYNC_STEPS[0]
}

/**
 * Derive truthful, non-faked progress metadata from a real `sync_jobs` row.
 */
export function buildJobProgress(
  job: RawSyncJobRow | null,
  options?: {
    now?: Date
    latestScanFilesScanned?: number | null
  }
): JobProgressPayload | null {
  if (!job) return null

  const now = options?.now ?? new Date()
  const isSync = job.job_type === 'sync'
  const syncStep = isSync ? findSyncStep(job.cursor) : null

  let state: JobDisplayState
  if (job.status === 'completed') {
    state = 'done'
  } else if (job.status === 'failed') {
    state = 'failed'
  } else if (job.status === 'running') {
    state = 'running'
  } else {
    // status === 'pending'
    const nextRunMs = new Date(job.next_run_at).getTime()
    const isDeferredRetry =
      job.attempts > 0 ||
      Boolean(job.error) ||
      (!Number.isNaN(nextRunMs) && nextRunMs > now.getTime() + 5_000)

    if (isDeferredRetry) {
      state = 'waiting_to_retry'
    } else if (isSync && syncStep && syncStep.index > 1) {
      // Mid-sync handoff between cursor steps (step 2, 3, or 4 queued immediately)
      state = 'running'
    } else {
      state = 'waiting'
    }
  }

  if (isSync && syncStep) {
    let percent: number
    let stepIndex: number
    let stepLabel: string

    if (state === 'done') {
      percent = 100
      stepIndex = TOTAL_SYNC_STEPS
      stepLabel = 'Sync complete'
    } else if (state === 'waiting') {
      percent = 0
      stepIndex = 0
      stepLabel = 'Waiting to start sync'
    } else if (state === 'failed') {
      percent = Math.round(((syncStep.index - 1) / TOTAL_SYNC_STEPS) * 100)
      stepIndex = syncStep.index
      stepLabel = `Failed during ${syncStep.label.toLowerCase()}`
    } else if (state === 'waiting_to_retry') {
      percent = Math.round(((syncStep.index - 1) / TOTAL_SYNC_STEPS) * 100)
      stepIndex = syncStep.index
      stepLabel = `Retry pending: ${syncStep.label}`
    } else {
      // Running: step 1 => 25%, step 2 => 50%, step 3 => 75%, step 4 => 90% until complete
      percent =
        syncStep.index === TOTAL_SYNC_STEPS
          ? 90
          : Math.round((syncStep.index / TOTAL_SYNC_STEPS) * 100)
      stepIndex = syncStep.index
      stepLabel = syncStep.label
    }

    return {
      id: job.id,
      jobType: 'sync',
      state,
      stateLabel: STATE_LABELS[state],
      stepIndex,
      totalSteps: TOTAL_SYNC_STEPS,
      stepLabel,
      percent,
      indeterminate: false,
      attempts: job.attempts,
      maxAttempts: job.max_attempts,
      nextRunAt: state === 'waiting_to_retry' ? job.next_run_at : null,
      error: job.error,
      completedAt: job.completed_at ?? null,
      filesScanned: null,
    }
  }

  // Scan job: indeterminate while active unless real file counts exist
  const filesScanned =
    typeof options?.latestScanFilesScanned === 'number'
      ? options.latestScanFilesScanned
      : null

  let scanLabel: string
  let percent: number | null = null
  let indeterminate = false

  if (state === 'done') {
    percent = 100
    scanLabel =
      filesScanned !== null
        ? `Scan complete (${filesScanned} file${filesScanned === 1 ? '' : 's'} scanned)`
        : 'Scan complete'
  } else if (state === 'failed') {
    percent = 0
    scanLabel = 'Security scan failed'
  } else if (state === 'waiting_to_retry') {
    indeterminate = true
    scanLabel = 'Waiting to retry security scan'
  } else if (state === 'waiting') {
    indeterminate = true
    scanLabel = 'Waiting to start security scan'
  } else {
    indeterminate = true
    scanLabel = 'Scanning repository files with Vaultless'
  }

  return {
    id: job.id,
    jobType: 'scan',
    state,
    stateLabel: STATE_LABELS[state],
    stepIndex: null,
    totalSteps: null,
    stepLabel: scanLabel,
    percent,
    indeterminate,
    attempts: job.attempts,
    maxAttempts: job.max_attempts,
    nextRunAt: state === 'waiting_to_retry' ? job.next_run_at : null,
    error: job.error,
    completedAt: job.completed_at ?? null,
    filesScanned,
  }
}

export function isJobActiveState(state: JobDisplayState | undefined | null): boolean {
  return state === 'waiting' || state === 'running' || state === 'waiting_to_retry'
}
