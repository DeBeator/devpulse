import type { ClientReportData } from '@/lib/demo/sample-data'
import { classifyTaskForReport } from '@/lib/tasks/snooze'

export interface SingleRepoReportTaskInput {
  severity: string
  category: string
  title: string
  status: string
  snoozed_until?: string | null
}

/**
 * Builds the strictly redacted open-items list for a single-repository client
 * report. Active snoozed tasks are included and marked `deferred: true`
 * (never exposing private snooze reasons). Expired snoozes are treated as
 * regular open tasks (`deferred: false`).
 */
export function buildSingleRepoReportOpenItems(input: {
  openFindings: Array<{ severity: string }>
  tasks: SingleRepoReportTaskInput[]
  now?: Date
  limit?: number
}): ClientReportData['openItems'] {
  const now = input.now ?? new Date()
  const limit = input.limit ?? 12
  const openItems: ClientReportData['openItems'] = []

  if (input.openFindings.length > 0) {
    const crit = input.openFindings.filter((f) => f.severity === 'critical').length
    openItems.push({
      severity: crit > 0 ? 'critical' : 'high',
      category: 'Security',
      summary: `${input.openFindings.length} open security finding${input.openFindings.length === 1 ? '' : 's'} under review`,
    })
  }

  for (const task of input.tasks) {
    if (task.category === 'security') continue
    const { included, deferred } = classifyTaskForReport(
      task.status,
      task.snoozed_until,
      now
    )
    if (!included) continue
    openItems.push({
      severity: task.severity as 'critical' | 'high' | 'medium' | 'low',
      category: task.category.replace('_', ' '),
      summary: task.title,
      ...(deferred ? { deferred: true } : {}),
    })
  }

  return openItems.slice(0, limit)
}
