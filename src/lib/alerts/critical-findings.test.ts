import { describe, expect, it } from 'vitest'
import {
  buildCriticalFindingAlerts,
  findingFingerprint,
} from './critical-findings'

describe('critical finding alerts', () => {
  it('creates alerts only for newly discovered critical findings', () => {
    const previouslyOpen = new Set([
      findingFingerprint({
        file_path: 'src/old.ts',
        line_number: 12,
        secret_type: 'aws_key',
      }),
    ])

    const alerts = buildCriticalFindingAlerts({
      userId: 'user-a',
      repositoryId: 'repo-1',
      repoFullName: 'acme/api',
      previouslyOpenFingerprints: previouslyOpen,
      insertedFindings: [
        {
          id: 'f-old',
          file_path: 'src/old.ts',
          line_number: 12,
          secret_type: 'aws_key',
          severity: 'critical',
        },
        {
          id: 'f-new-crit',
          file_path: 'src/config.ts',
          line_number: 44,
          secret_type: 'github_token',
          severity: 'critical',
        },
        {
          id: 'f-high',
          file_path: 'src/auth.ts',
          line_number: 8,
          secret_type: 'password',
          severity: 'high',
        },
      ],
    })

    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({
      user_id: 'user-a',
      repository_id: 'repo-1',
      finding_id: 'f-new-crit',
      severity: 'critical',
      title: 'New critical finding in acme/api',
    })
    expect(alerts[0].body).toContain('github token')
    expect(alerts[0].body).toContain('src/config.ts:44')
  })
})
