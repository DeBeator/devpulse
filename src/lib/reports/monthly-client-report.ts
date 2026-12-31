import type { ReportBranding } from '@/lib/branding/logo'

export const MAX_RELEASES_SHOWN = 5
export const MAX_DONE_TASKS_SHOWN = 12
export const MAX_OPEN_ITEMS_SHOWN = 12

export interface MonthlyConfirmedFix {
  kind: 'security_scan'
  count: number
  summary: string
  detail: string
}

export interface MonthlyWorkCompleted {
  kind: 'pull_request' | 'issue' | 'release'
  count: number
  summary: string
  detail: string
}

export interface MonthlyMarkedDoneTask {
  category: string
  title: string
}

export interface MonthlyOpenItem {
  severity: 'critical' | 'high' | 'medium' | 'low'
  category: string
  summary: string
  deferred?: boolean
}

export interface MonthlyRepoCounts {
  resolvedFindings: number
  mergedPrs: number
  closedIssues: number
  releases: number
  workCompleted: number
  markedDoneTasks: number
  openFindings: number
  openTasks: number
  openItems: number
}

export interface MonthlyRepoSnapshot {
  repositoryId: string
  repositoryName: string
  currentScore: number | null
  previousScore: number | null
  scoreDelta: number | null
  scoreChangeLabel: string
  securityScore: number | null
  counts: MonthlyRepoCounts
  moreCounts: {
    releases: number
    markedDoneTasks: number
    openTasks: number
  }
  confirmedFixes: MonthlyConfirmedFix[]
  workCompleted: MonthlyWorkCompleted[]
  markedDoneTasks: MonthlyMarkedDoneTask[]
  openItems: MonthlyOpenItem[]
}

export interface MonthlyClientReportSnapshot {
  clientName: string
  periodMonth: string
  generatedAt: string
  expiresAt?: string
  branding?: ReportBranding
  maintainerNote: string
  summary: {
    repositoryCount: number
    averageScore: number | null
    previousAverageScore: number | null
    comparableRepoCount: number
    averageChangeLabel: string
    confirmedFixCount: number
    workCompletedCount: number
    markedDoneCount: number
    openItemCount: number
  }
  repositories: MonthlyRepoSnapshot[]
}

export interface RepoMonthlySourceData {
  id: string
  full_name: string
  scores: Array<{
    overall: number
    security: number | null
    calculated_at: string
  }>
  openTasks: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
    category: string
    title: string
    deferred?: boolean
  }>
  doneTasksInPeriod: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
    category: string
    title: string
    resolved_at: string
  }>
  openFindings: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
  }>
  resolvedFindings: Array<{
    severity: 'critical' | 'high' | 'medium' | 'low'
    resolved_at?: string | null
  }>
  mergedPrCount: number
  closedIssueCount: number
  releases: Array<{
    tag_name: string
    published_at?: string | null
  }>
}

export function isValidPeriodMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
}

export function getPeriodBounds(periodMonth: string): {
  startIso: string
  endIso: string
} {
  const [yearStr, monthStr] = periodMonth.split('-')
  const year = Number(yearStr)
  const month = Number(monthStr)
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0))
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0))
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  }
}

export function formatScoreChangeLabel(
  current: number | null,
  previous: number | null
): string {
  if (current === null || previous === null) {
    return 'No earlier data'
  }
  const delta = current - previous
  if (delta > 0) return `Up ${delta} point${delta === 1 ? '' : 's'}`
  if (delta < 0) return `Down ${Math.abs(delta)} point${Math.abs(delta) === 1 ? '' : 's'}`
  return 'Unchanged (0 points)'
}

export function computeSummaryFromRepos(
  repositories: MonthlyRepoSnapshot[]
): MonthlyClientReportSnapshot['summary'] {
  const scoredCurrent = repositories
    .map((r) => r.currentScore)
    .filter((s): s is number => s !== null)

  const averageScore =
    scoredCurrent.length > 0
      ? Math.round(scoredCurrent.reduce((a, b) => a + b, 0) / scoredCurrent.length)
      : null

  // Compare averages ONLY across repositories that have BOTH current and previous scores
  const comparable = repositories.filter(
    (r): r is MonthlyRepoSnapshot & { currentScore: number; previousScore: number } =>
      r.currentScore !== null && r.previousScore !== null
  )

  const comparableCurrentAvg =
    comparable.length > 0
      ? Math.round(
          comparable.reduce((sum, r) => sum + r.currentScore, 0) / comparable.length
        )
      : null

  const previousAverageScore =
    comparable.length > 0
      ? Math.round(
          comparable.reduce((sum, r) => sum + r.previousScore, 0) / comparable.length
        )
      : null

  const confirmedFixCount = repositories.reduce((sum, r) => {
    if (r.counts) return sum + r.counts.resolvedFindings
    return (
      sum +
      r.confirmedFixes.reduce((acc, f) => acc + (typeof f.count === 'number' ? f.count : 1), 0)
    )
  }, 0)

  const workCompletedCount = repositories.reduce((sum, r) => {
    if (r.counts) return sum + r.counts.workCompleted
    return (
      sum +
      (r.workCompleted ?? []).reduce(
        (acc, w) => acc + (typeof w.count === 'number' ? w.count : 1),
        0
      )
    )
  }, 0)

  const markedDoneCount = repositories.reduce((sum, r) => {
    if (r.counts) return sum + r.counts.markedDoneTasks
    return sum + r.markedDoneTasks.length
  }, 0)

  const openItemCount = repositories.reduce((sum, r) => {
    if (r.counts) return sum + r.counts.openItems
    return sum + r.openItems.length
  }, 0)

  return {
    repositoryCount: repositories.length,
    averageScore,
    previousAverageScore,
    comparableRepoCount: comparable.length,
    averageChangeLabel: formatScoreChangeLabel(
      comparableCurrentAvg,
      previousAverageScore
    ),
    confirmedFixCount,
    workCompletedCount,
    markedDoneCount,
    openItemCount,
  }
}

/**
 * Builds a strictly redacted monthly client report snapshot across a client's
 * repositories. Totals always count real underlying items even when displayed
 * lists are shortened. Never includes secret values, finding file paths,
 * commit messages, or contributor emails.
 */
export function buildMonthlyClientReportSnapshot(input: {
  clientName: string
  periodMonth: string
  maintainerNote: string
  generatedAt?: string
  expiresAt?: string
  repositories: RepoMonthlySourceData[]
}): MonthlyClientReportSnapshot {
  const repoSnapshots: MonthlyRepoSnapshot[] = input.repositories.map((repo) => {
    const orderedScores = [...repo.scores].sort(
      (a, b) => new Date(b.calculated_at).getTime() - new Date(a.calculated_at).getTime()
    )
    const latest = orderedScores[0] ?? null
    const earlier = orderedScores.length > 1 ? orderedScores[orderedScores.length - 1] : null

    const currentScore = latest ? latest.overall : null
    const previousScore = earlier ? earlier.overall : null
    const scoreDelta =
      currentScore !== null && previousScore !== null
        ? currentScore - previousScore
        : null

    const resolvedFindingsCount = repo.resolvedFindings.length
    const mergedPrsCount = repo.mergedPrCount
    const closedIssuesCount = repo.closedIssueCount
    const releasesCount = repo.releases.length
    const doneTasksCount = repo.doneTasksInPeriod.length
    const openFindingsCount = repo.openFindings.length
    const nonSecurityOpenTasks = repo.openTasks.filter((t) => t.category !== 'security')
    const openTasksCount = nonSecurityOpenTasks.length

    // 1. Confirmed fixes (verified by a completed scan)
    const confirmedFixes: MonthlyConfirmedFix[] = []
    if (resolvedFindingsCount > 0) {
      confirmedFixes.push({
        kind: 'security_scan',
        count: resolvedFindingsCount,
        summary: `Resolved ${resolvedFindingsCount} security finding${resolvedFindingsCount === 1 ? '' : 's'}`,
        detail: 'Confirmed by completed Vaultless scan',
      })
    }

    // 2. Work completed (merged PRs, closed issues, published releases — distinct from fixes)
    const workCompleted: MonthlyWorkCompleted[] = []
    if (mergedPrsCount > 0) {
      workCompleted.push({
        kind: 'pull_request',
        count: mergedPrsCount,
        summary: `Merged ${mergedPrsCount} pull request${mergedPrsCount === 1 ? '' : 's'}`,
        detail: 'Synced from GitHub',
      })
    }
    if (closedIssuesCount > 0) {
      workCompleted.push({
        kind: 'issue',
        count: closedIssuesCount,
        summary: `Closed ${closedIssuesCount} issue${closedIssuesCount === 1 ? '' : 's'}`,
        detail: 'Synced from GitHub',
      })
    }
    const shownReleases = repo.releases.slice(0, MAX_RELEASES_SHOWN)
    for (const rel of shownReleases) {
      workCompleted.push({
        kind: 'release',
        count: 1,
        summary: `Published release ${rel.tag_name}`,
        detail: 'Synced from GitHub',
      })
    }
    const hiddenReleases = Math.max(0, releasesCount - shownReleases.length)

    // 3. Tasks marked done by maintainer within the report month
    const shownDoneTasks = repo.doneTasksInPeriod.slice(0, MAX_DONE_TASKS_SHOWN)
    const markedDoneTasks: MonthlyMarkedDoneTask[] = shownDoneTasks.map((t) => ({
      category: t.category.replace('_', ' '),
      title:
        t.category === 'security'
          ? 'Marked security task done'
          : t.title,
    }))
    const hiddenMarkedDoneTasks = Math.max(0, doneTasksCount - shownDoneTasks.length)

    // 4. Open items (strictly redacted — never include file paths or secret values)
    const openItems: MonthlyOpenItem[] = []
    if (openFindingsCount > 0) {
      const hasCritical = repo.openFindings.some((f) => f.severity === 'critical')
      openItems.push({
        severity: hasCritical ? 'critical' : 'high',
        category: 'security',
        summary: `${openFindingsCount} open security finding${openFindingsCount === 1 ? '' : 's'} under review`,
      })
    }

    const taskSlotLimit = Math.max(0, MAX_OPEN_ITEMS_SHOWN - openItems.length)
    const shownOpenTasks = nonSecurityOpenTasks.slice(0, taskSlotLimit)
    for (const task of shownOpenTasks) {
      openItems.push({
        severity: task.severity,
        category: task.category.replace('_', ' '),
        summary: task.title,
        ...(task.deferred ? { deferred: true } : {}),
      })
    }
    const hiddenOpenTasks = Math.max(0, openTasksCount - shownOpenTasks.length)

    return {
      repositoryId: repo.id,
      repositoryName: repo.full_name,
      currentScore,
      previousScore,
      scoreDelta,
      scoreChangeLabel: formatScoreChangeLabel(currentScore, previousScore),
      securityScore: latest ? latest.security : null,
      counts: {
        resolvedFindings: resolvedFindingsCount,
        mergedPrs: mergedPrsCount,
        closedIssues: closedIssuesCount,
        releases: releasesCount,
        workCompleted: mergedPrsCount + closedIssuesCount + releasesCount,
        markedDoneTasks: doneTasksCount,
        openFindings: openFindingsCount,
        openTasks: openTasksCount,
        openItems: openFindingsCount + openTasksCount,
      },
      moreCounts: {
        releases: hiddenReleases,
        markedDoneTasks: hiddenMarkedDoneTasks,
        openTasks: hiddenOpenTasks,
      },
      confirmedFixes,
      workCompleted,
      markedDoneTasks,
      openItems,
    }
  })

  return {
    clientName: input.clientName,
    periodMonth: input.periodMonth,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    expiresAt: input.expiresAt,
    maintainerNote: input.maintainerNote.trim(),
    summary: computeSummaryFromRepos(repoSnapshots),
    repositories: repoSnapshots,
  }
}

/**
 * Removes any repositories whose access has been revoked or disconnected from
 * an approved snapshot and recomputes the aggregate summary.
 */
export function filterSnapshotForActiveRepos(
  snapshot: MonthlyClientReportSnapshot,
  activeRepoIds: Set<string>
): MonthlyClientReportSnapshot {
  const filteredRepos = snapshot.repositories.filter((r) =>
    activeRepoIds.has(r.repositoryId)
  )

  return {
    ...snapshot,
    summary: computeSummaryFromRepos(filteredRepos),
    repositories: filteredRepos,
  }
}
