'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
} from 'lucide-react'
import { APP_EASE } from './motion'
import {
  isJobActiveState,
  type JobDisplayState,
  type JobProgressPayload,
} from '@/lib/jobs/progress'
import { formatUtcDateTime } from '@/lib/utils'

const POLL_INTERVAL_MS = 2500
const JOB_STARTED_EVENT = 'devpulse:job-started'

export function notifyJobStarted(
  repositoryId: string,
  jobType: 'sync' | 'scan'
) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent(JOB_STARTED_EVENT, {
      detail: { repositoryId, jobType },
    })
  )
}

export interface JobProgressProps {
  repositoryId: string
  jobType: 'sync' | 'scan'
  /** Start checking immediately on mount (e.g. when server rendered queued/syncing) */
  initialActive?: boolean
  /** Increment to wake up polling immediately when user triggers a job */
  triggerCount?: number
  /** Listen for notifyJobStarted(repositoryId, jobType) events */
  listenToEvents?: boolean
  /** Compact layout for inline repository rows */
  compact?: boolean
  /** Called once when a job finishes (transitions from active to done) */
  onComplete?: () => void
  /** Optional custom retry handler */
  onRetry?: () => Promise<void> | void
}

function toneClasses(state: JobDisplayState): {
  container: string
  bar: string
  badge: string
} {
  if (state === 'done') {
    return {
      container: 'border-status-good-border bg-status-good-bg',
      bar: 'bg-status-good',
      badge: 'text-status-good',
    }
  }
  if (state === 'failed') {
    return {
      container: 'border-status-danger-border bg-status-danger-bg',
      bar: 'bg-status-danger',
      badge: 'text-status-danger',
    }
  }
  if (state === 'waiting_to_retry') {
    return {
      container: 'border-status-warn-border bg-status-warn-bg',
      bar: 'bg-status-warn',
      badge: 'text-status-warn',
    }
  }
  return {
    container: 'border-status-info-border bg-status-info-bg',
    bar: 'bg-status-info',
    badge: 'text-status-info',
  }
}

export function JobProgress({
  repositoryId,
  jobType,
  initialActive = false,
  triggerCount = 0,
  listenToEvents = false,
  compact = false,
  onComplete,
  onRetry,
}: JobProgressProps) {
  const [progress, setProgress] = useState<JobProgressPayload | null>(null)
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState<string | null>(null)
  const [visible, setVisible] = useState(initialActive || triggerCount > 0)
  const [pollEpoch, setPollEpoch] = useState(0)

  const wasActiveRef = useRef(initialActive || triggerCount > 0)
  const completedJobIdRef = useRef<string | null>(null)
  const onCompleteRef = useRef(onComplete)
  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  const fetchStatus = useCallback(async (): Promise<JobProgressPayload | null> => {
    try {
      const res = await fetch(`/api/repositories/${repositoryId}/jobs`, {
        cache: 'no-store',
      })
      if (!res.ok) return null
      const data = (await res.json()) as {
        sync: JobProgressPayload | null
        scan: JobProgressPayload | null
      }
      return jobType === 'sync' ? data.sync : data.scan
    } catch {
      return null
    }
  }, [repositoryId, jobType])

  // Listen for cross-component job start events (e.g. SyncRepoButton -> repo banner)
  useEffect(() => {
    if (!listenToEvents) return
    function onStarted(e: Event) {
      const detail = (e as CustomEvent<{ repositoryId: string; jobType: string }>).detail
      if (detail?.repositoryId === repositoryId && detail?.jobType === jobType) {
        wasActiveRef.current = true
        setVisible(true)
        setRetryError(null)
        setPollEpoch((n) => n + 1)
      }
    }
    window.addEventListener(JOB_STARTED_EVENT, onStarted)
    return () => window.removeEventListener(JOB_STARTED_EVENT, onStarted)
  }, [listenToEvents, repositoryId, jobType])

  // Poll loop: checks immediately on mount/trigger, polls every 2.5s while active,
  // stops on done/failed/unmount, and pauses when tab is hidden.
  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null

    if (triggerCount > 0) {
      wasActiveRef.current = true
    }

    async function tick() {
      if (cancelled) return
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return
      }

      const next = await fetchStatus()
      if (cancelled) return

      if (!next) {
        if (wasActiveRef.current) {
          timer = setTimeout(tick, POLL_INTERVAL_MS)
        }
        return
      }

      const active = isJobActiveState(next.state)

      if (active) {
        wasActiveRef.current = true
        setVisible(true)
        setProgress(next)
        timer = setTimeout(tick, POLL_INTERVAL_MS)
        return
      }

      if (next.state === 'done') {
        if (wasActiveRef.current) {
          setVisible(true)
          setProgress(next)
          wasActiveRef.current = false
          if (completedJobIdRef.current !== next.id) {
            completedJobIdRef.current = next.id
            onCompleteRef.current?.()
          }
        }
        return
      }

      if (next.state === 'failed') {
        if (wasActiveRef.current || initialActive) {
          setVisible(true)
          setProgress(next)
          wasActiveRef.current = false
        }
      }
    }

    function onVisibilityChange() {
      if (
        document.visibilityState === 'visible' &&
        wasActiveRef.current &&
        !cancelled
      ) {
        if (timer) clearTimeout(timer)
        tick()
      }
    }

    // Always check once on mount to restore active jobs after reload
    tick()

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }

    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    }
  }, [fetchStatus, initialActive, triggerCount, pollEpoch])

  async function handleRetry() {
    try {
      setRetrying(true)
      setRetryError(null)
      if (onRetry) {
        await onRetry()
      } else {
        const endpoint =
          jobType === 'sync'
            ? `/api/repositories/${repositoryId}/sync`
            : `/api/repositories/${repositoryId}/security/scan`
        const res = await fetch(endpoint, { method: 'POST' })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(data.error ?? 'Retry failed')
        }
      }
      wasActiveRef.current = true
      setVisible(true)
      setPollEpoch((n) => n + 1)
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : 'Retry failed')
    } finally {
      setRetrying(false)
    }
  }

  if (!visible || !progress) {
    return null
  }

  const tones = toneClasses(progress.state)
  const titlePrefix = jobType === 'sync' ? 'Sync' : 'Security scan'
  const stepText =
    progress.stepIndex !== null &&
    progress.totalSteps !== null &&
    progress.state !== 'done' &&
    progress.state !== 'waiting'
      ? `Step ${progress.stepIndex} of ${progress.totalSteps} · ${progress.stepLabel}`
      : progress.stepLabel

  const ariaValueText = `${progress.stateLabel}: ${stepText}`

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: APP_EASE }}
      className={`border ${tones.container} ${compact ? 'p-3 space-y-2' : 'p-4 space-y-2.5'}`}
      aria-live="polite"
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {progress.state === 'running' && (
            <Loader2
              className={`h-3.5 w-3.5 shrink-0 ${tones.badge} animate-spin motion-reduce:animate-none`}
              aria-hidden="true"
            />
          )}
          {(progress.state === 'waiting' || progress.state === 'waiting_to_retry') && (
            <Clock
              className={`h-3.5 w-3.5 shrink-0 ${tones.badge}`}
              aria-hidden="true"
            />
          )}
          {progress.state === 'done' && (
            <CheckCircle2
              className={`h-3.5 w-3.5 shrink-0 ${tones.badge}`}
              aria-hidden="true"
            />
          )}
          {progress.state === 'failed' && (
            <AlertCircle
              className={`h-3.5 w-3.5 shrink-0 ${tones.badge}`}
              aria-hidden="true"
            />
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-foreground">
                {titlePrefix}
              </span>
              <span className={`text-[11px] font-mono ${tones.badge}`}>
                {progress.stateLabel}
              </span>
            </div>
            <p className="text-xs font-mono text-muted-foreground truncate">
              {stepText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!progress.indeterminate && progress.percent !== null && (
            <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
              {progress.percent}%
            </span>
          )}
          {progress.state === 'failed' && (
            <button
              type="button"
              disabled={retrying}
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${retrying ? 'animate-spin motion-reduce:animate-none' : ''}`}
                aria-hidden="true"
              />
              {retrying ? 'Retrying…' : 'Retry'}
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div
        role="progressbar"
        aria-label={
          jobType === 'sync'
            ? 'Repository sync progress'
            : 'Security scan progress'
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={
          progress.indeterminate ? undefined : (progress.percent ?? 0)
        }
        aria-valuetext={ariaValueText}
        className="w-full h-1.5 bg-background/80 border border-border/60 overflow-hidden"
      >
        {progress.indeterminate ? (
          <div className={`h-full ${tones.bar} progress-indeterminate`} />
        ) : (
          <motion.div
            className={`h-full ${tones.bar}`}
            initial={false}
            animate={{
              width: `${Math.max(0, Math.min(100, progress.percent ?? 0))}%`,
            }}
            transition={{ duration: 0.45, ease: APP_EASE }}
          />
        )}
      </div>

      {progress.state === 'waiting_to_retry' && progress.nextRunAt && (
        <p className="text-[11px] font-mono text-muted-foreground">
          Next retry {formatUtcDateTime(progress.nextRunAt)}
          {progress.error ? ` · ${progress.error}` : ''}
        </p>
      )}

      {progress.state === 'failed' && (retryError || progress.error) && (
        <p className="text-xs text-status-danger">
          {retryError ?? progress.error}
        </p>
      )}
    </motion.div>
  )
}
