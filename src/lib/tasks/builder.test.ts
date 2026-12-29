import { describe, it, expect } from 'vitest'
import { buildFixTasks } from './builder'

const NOW = new Date('2026-12-29T12:00:00Z')
function daysAgo(days: number): string {
  const d = new Date(NOW)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString()
}

describe('buildFixTasks', () => {
  it('orders tasks by severity and attaches direct GitHub links', () => {
    const tasks = buildFixTasks({
      repoFullName: 'acme/storefront',
      defaultBranch: 'main',
      hasReadme: false,
      pullRequests: [
        {
          number: 42,
          title: 'Upgrade Stripe webhook',
          state: 'open',
          opened_at: daysAgo(21),
          review_comments: 0,
        },
      ],
      issues: [
        {
          number: 18,
          title: 'Checkout tax rounding on EU orders',
          state: 'open',
          opened_at: daysAgo(45),
        },
      ],
      findings: [
        {
          file_path: 'src/lib/payments.ts',
          line_number: 14,
          secret_type: 'api_key',
          severity: 'critical',
        },
      ],
      insights: [],
      now: NOW,
    })

    expect(tasks[0].severity).toBe('critical')
    expect(tasks[0].target_url).toBe('https://github.com/acme/storefront/blob/main/src/lib/payments.ts#L14')
    expect(tasks.some((t) => t.target_url === 'https://github.com/acme/storefront/pull/42')).toBe(true)
    expect(tasks.some((t) => t.target_url === 'https://github.com/acme/storefront/issues/18')).toBe(true)
    expect(tasks.some((t) => t.task_key === 'docs:missing-readme')).toBe(true)
  })
})
