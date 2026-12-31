export interface MonthlyConfirmedFix {
  kind: 'security_scan'
  summary: string
  detail: string
}

export interface MonthlyWorkCompleted {
  kind: 'pull_request' | 'issue' | 'release'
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
}

export interface MonthlyRepoSnapshot {
  repositoryId: string
  repositoryName: string
  currentScore: number | null
  previousScore: number | null
  scoreDelta: number | null
  scoreChangeLabel: string
  securityScore: number | null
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

  return {
    repositoryCount: repositories.length,
    averageScore,
    previousAverageScore,
    comparableRepoCount: comparable.length,
    averageChangeLabel: formatScoreChangeLabel(
      comparableCurrentAvg,
      previousAverageScore
    ),
    confirmedFixCount: repositories.reduce((sum, r) => sum + r.confirmedFixes.length, 0),
    workCompletedCount: repositories.reduce(
      (sum, r) => sum + (r.workCompleted?.length ?? 0),
      0
    ),
    markedDoneCount: repositories.reduce((sum, r) => sum + r.markedDoneTasks.length, 0),
    openItemCount: repositories.reduce((sum, r) => sum + r.openItems.length, 0),
  }
}

/**
 * Builds a strictly redacted monthly client report snapshot across a client's
 * repositories. Never includes secret values, finding file paths, commit
 * messages, or contributor emails.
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

    // 1. Confirmed fixes (verified by a completed scan)
    const confirmedFixes: MonthlyConfirmedFix[] = []
    if (repo.resolvedFindings.length > 0) {
      confirmedFixes.push({
        kind: 'security_scan',
        summary: `Resolved ${repo.resolvedFindings.length} security finding${repo.resolvedFindings.length === 1 ? '' : 's'}`,
        detail: 'Confirmed by completed Vaultless scan',
      })
    }

    // 2. Work completed (merged PRs, closed issues, published releases — distinct from fixes)
    const workCompleted: MonthlyWorkCompleted[] = []
    if (repo.mergedPrCount > 0) {
      workCompleted.push({
        kind: 'pull_request',
        summary: `Merged ${repo.mergedPrCount} pull request${repo.mergedPrCount === 1 ? '' : 's'}`,
        detail: 'Synced from GitHub',
      })
    }
    if (repo.closedIssueCount > 0) {
      workCompleted.push({
        kind: 'issue',
        summary: `Closed ${repo.closedIssueCount} issue${repo.closedIssueCount === 1 ? '' : 's'}`,
        detail: 'Synced from GitHub',
      })
    }
    for (const rel of repo.releases.slice(0, 5)) {
      workCompleted.push({
        kind: 'release',
        summary: `Published release ${rel.tag_name}`,
        detail: 'Synced from GitHub',
      })
    }

    // 3. Tasks marked done by maintainer within the report month
    const markedDoneTasks: MonthlyMarkedDoneTask[] = repo.doneTasksInPeriod
      .slice(0, 12)
      .map((t) => ({
        category: t.category.replace('_', ' '),
        title:
          t.category === 'security'
            ? 'Marked security task done'
            : t.title,
      }))

    // 4. Open items (strictly redacted — never include file paths or secret values)
    const openItems: MonthlyOpenItem[] = []
    if (repo.openFindings.length > 0) {
      const hasCritical = repo.openFindings.some((f) => f.severity === 'critical')
      openItems.push({
        severity: hasCritical ? 'critical' : 'high',
        category: 'security',
        summary: `${repo.openFindings.length} open security finding${repo.openFindings.length === 1 ? '' : 's'} under review`,
      })
    }

    for (const task of repo.openTasks) {
      if (task.category === 'security') continue
      openItems.push({
        severity: task.severity,
        category: task.category.replace('_', ' '),
        summary: task.title,
      })
    }

    return {
      repositoryId: repo.id,
      repositoryName: repo.full_name,
      currentScore,
      previousScore,
      scoreDelta,
      scoreChangeLabel: formatScoreChangeLabel(currentScore, previousScore),
      securityScore: latest ? latest.security : null,
      confirmedFixes,
      workCompleted,
      markedDoneTasks,
      openItems: openItems.slice(0, 12),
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
