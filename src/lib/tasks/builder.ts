import { differenceInDays, parseISO } from 'date-fns'

export type TaskSeverity = 'critical' | 'high' | 'medium' | 'low'

export interface FixTaskItem {
  id?: string
  task_key: string
  severity: TaskSeverity
  category: string
  title: string
  reason: string
  score_impact: string
  target_url: string | null
  target_label: string | null
  status: 'open' | 'done' | 'dismissed' | 'snoozed'
  snoozed_until?: string | null
  snooze_reason?: string | null
}

export const TASK_SEVERITY_ORDER: Record<TaskSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

export interface BuildTasksInput {
  repoFullName: string
  defaultBranch?: string
  hasReadme: boolean
  pullRequests: Array<{
    number: number
    title: string
    state: 'open' | 'closed'
    opened_at: string
    review_comments: number
  }>
  issues: Array<{
    number: number
    title: string
    state: 'open' | 'closed'
    opened_at: string
  }>
  findings: Array<{
    id?: string
    file_path: string
    line_number: number | null
    secret_type: string
    severity: TaskSeverity
  }>
  insights: Array<{
    severity: 'critical' | 'warning' | 'info' | 'good'
    category: string
    title: string
    description: string
    recommendation: string | null
  }>
  now?: Date
}

function mapInsightSeverity(s: string): TaskSeverity {
  if (s === 'critical') return 'critical'
  if (s === 'warning') return 'high'
  return 'medium'
}

/**
 * Deterministically builds the weekly fix list from security findings, stale PRs,
 * unreviewed PRs, stale issues, missing README, and actionable insights.
 */
export function buildFixTasks(input: BuildTasksInput): FixTaskItem[] {
  const now = input.now ?? new Date()
  const branch = input.defaultBranch || 'main'
  const baseUrl = `https://github.com/${input.repoFullName}`
  const tasks: FixTaskItem[] = []
  const seenKeys = new Set<string>()

  const pushTask = (task: FixTaskItem) => {
    if (seenKeys.has(task.task_key)) return
    seenKeys.add(task.task_key)
    tasks.push(task)
  }

  // 1. Open security findings -> direct link to file & line (no secret content)
  for (const finding of input.findings) {
    const lineFragment = finding.line_number ? `#L${finding.line_number}` : ''
    const fileLabel = `${finding.file_path}${finding.line_number ? `:${finding.line_number}` : ''}`
    const penalty =
      finding.severity === 'critical'
        ? '-25 pts in Security (20% weight)'
        : finding.severity === 'high'
          ? '-15 pts in Security (20% weight)'
          : finding.severity === 'medium'
            ? '-5 pts in Security (20% weight)'
            : '-2 pts in Security (20% weight)'

    pushTask({
      task_key: `finding:${finding.file_path}:${finding.line_number ?? 0}:${finding.secret_type}`,
      severity: finding.severity,
      category: 'security',
      title: `Rotate and remove ${finding.secret_type.replace(/_/g, ' ')}`,
      reason: `Vaultless detected a ${finding.severity}-severity credential pattern in ${fileLabel}. Rotate the secret and move it to environment variables.`,
      score_impact: penalty,
      target_url: `${baseUrl}/blob/${branch}/${finding.file_path}${lineFragment}`,
      target_label: fileLabel,
      status: 'open',
    })
  }

  // 2. Stale open PRs (>14 days)
  const openPRs = input.pullRequests.filter((pr) => pr.state === 'open')
  for (const pr of openPRs) {
    const ageDays = differenceInDays(now, parseISO(pr.opened_at))
    if (ageDays > 14) {
      pushTask({
        task_key: `stale-pr:${pr.number}`,
        severity: ageDays > 30 ? 'high' : 'medium',
        category: 'pull_requests',
        title: `Review or close stale PR #${pr.number}: ${pr.title}`,
        reason: `Open for ${ageDays} days without being merged or closed. Stale pull requests accumulate merge conflicts and slow delivery.`,
        score_impact: '-10 pts per stale PR in Pull Requests (20% weight)',
        target_url: `${baseUrl}/pull/${pr.number}`,
        target_label: `PR #${pr.number}`,
        status: 'open',
      })
    } else if (pr.review_comments === 0) {
      pushTask({
        task_key: `unreviewed-pr:${pr.number}`,
        severity: 'low',
        category: 'pull_requests',
        title: `Request review on PR #${pr.number}: ${pr.title}`,
        reason: `Open pull request has no reviews or approvals yet.`,
        score_impact: 'Improves Pull Requests review hygiene (20% weight)',
        target_url: `${baseUrl}/pull/${pr.number}`,
        target_label: `PR #${pr.number}`,
        status: 'open',
      })
    }
  }

  // 3. Stale open issues (>30 days)
  const staleIssues = input.issues
    .filter(
      (i) => i.state === 'open' && differenceInDays(now, parseISO(i.opened_at)) > 30
    )
    .slice(0, 8)

  for (const issue of staleIssues) {
    const ageDays = differenceInDays(now, parseISO(issue.opened_at))
    pushTask({
      task_key: `stale-issue:${issue.number}`,
      severity: ageDays > 90 ? 'high' : 'medium',
      category: 'issues',
      title: `Triage stale issue #${issue.number}: ${issue.title}`,
      reason: `Open for ${ageDays} days. Close if resolved, or schedule into the next client sprint.`,
      score_impact: '-5 pts per stale issue in Issues (15% weight)',
      target_url: `${baseUrl}/issues/${issue.number}`,
      target_label: `Issue #${issue.number}`,
      status: 'open',
    })
  }

  // 4. Missing README
  if (!input.hasReadme) {
    pushTask({
      task_key: 'docs:missing-readme',
      severity: 'medium',
      category: 'documentation',
      title: 'Add a README.md to the repository root',
      reason: 'No README file was found via GitHub. Document setup, deployment, and environment variables for handoffs.',
      score_impact: '-60 pts in Documentation (5% weight)',
      target_url: `${baseUrl}`,
      target_label: input.repoFullName,
      status: 'open',
    })
  }

  // 5. Actionable insights (excluding 'good' and duplicates already covered above)
  for (const insight of input.insights) {
    if (insight.severity === 'good') continue
    if (
      insight.title.includes('stale pull request') ||
      insight.title.includes('without reviews') ||
      insight.title.includes('stale issues')
    ) {
      continue
    }

    pushTask({
      task_key: `insight:${insight.category}:${insight.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      severity: mapInsightSeverity(insight.severity),
      category: insight.category,
      title: insight.title,
      reason: insight.recommendation
        ? `${insight.description} ${insight.recommendation}`
        : insight.description,
      score_impact: `Affects ${insight.category.replace('_', ' ')} category`,
      target_url: baseUrl,
      target_label: input.repoFullName,
      status: 'open',
    })
  }

  return tasks.sort(
    (a, b) => TASK_SEVERITY_ORDER[a.severity] - TASK_SEVERITY_ORDER[b.severity]
  )
}
