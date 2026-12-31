import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'
import { buildSingleRepoReportOpenItems } from './single-repo-report'
import { buildMonthlyClientReportSnapshot } from './monthly-client-report'

describe('snoozed tasks in client reports', () => {
  const now = new Date('2026-12-31T12:00:00.000Z')

  it('includes active snoozed tasks labelled Deferred without exposing private snooze reasons, and treats expired snoozes as open', () => {
    const items = buildSingleRepoReportOpenItems({
      openFindings: [],
      now,
      tasks: [
        {
          severity: 'high',
          category: 'pull_requests',
          title: 'Review stale PR #42',
          status: 'snoozed',
          snoozed_until: '2027-01-15T23:59:59.000Z',
        },
        {
          severity: 'medium',
          category: 'issues',
          title: 'Triage stale issue #18',
          status: 'snoozed',
          snoozed_until: '2026-12-20T00:00:00.000Z',
        },
        {
          severity: 'low',
          category: 'documentation',
          title: 'Add README.md',
          status: 'done',
          snoozed_until: null,
        },
      ],
    })

    expect(items).toHaveLength(2)
    expect(items[0]).toEqual({
      severity: 'high',
      category: 'pull requests',
      summary: 'Review stale PR #42',
      deferred: true,
    })
    expect(items[1]).toEqual({
      severity: 'medium',
      category: 'issues',
      summary: 'Triage stale issue #18',
    })
    // Ensure no private snooze fields exist on serialized output
    expect(JSON.stringify(items)).not.toContain('snooze_reason')
  })

  it('counts snoozed tasks as open and labels them Deferred in monthly client reports', () => {
    const snapshot = buildMonthlyClientReportSnapshot({
      clientName: 'Acme Corp',
      periodMonth: '2026-12',
      maintainerNote: 'Monthly update',
      repositories: [
        {
          id: 'repo-1',
          full_name: 'acme/web',
          scores: [
            { overall: 82, security: 100, calculated_at: '2026-12-28T00:00:00.000Z' },
          ],
          openTasks: [
            {
              severity: 'high',
              category: 'pull_requests',
              title: 'Merge dependency upgrade PR #12',
              deferred: true,
            },
            {
              severity: 'medium',
              category: 'issues',
              title: 'Resolve expired snooze issue #5',
            },
          ],
          doneTasksInPeriod: [],
          openFindings: [],
          resolvedFindings: [],
          mergedPrCount: 0,
          closedIssueCount: 0,
          releases: [],
        },
      ],
    })

    expect(snapshot.summary.openItemCount).toBe(2)
    expect(snapshot.repositories[0].openItems).toEqual([
      {
        severity: 'high',
        category: 'pull requests',
        summary: 'Merge dependency upgrade PR #12',
        deferred: true,
      },
      {
        severity: 'medium',
        category: 'issues',
        summary: 'Resolve expired snooze issue #5',
      },
    ])
  })
})

describe('profiles RLS lockdown (browser client cannot update profile)', () => {
  it('leaves zero UPDATE, INSERT, or DELETE RLS policies on public.profiles after all migrations', () => {
    const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations')
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()

    const activePolicies = new Map<string, string>() // policyName -> operation (select/insert/update/delete)
    let rlsEnabled = false

    for (const file of files) {
      const sql = fs
        .readFileSync(path.join(migrationsDir, file), 'utf-8')
        .replace(/--.*$/gm, '')

      if (/alter\s+table\s+(?:public\.)?profiles\s+enable\s+row\s+level\s+security/i.test(sql)) {
        rlsEnabled = true
      }

      // Track CREATE POLICY on public.profiles
      const createRe =
        /create\s+policy\s+"([^"]+)"\s+on\s+(?:public\.)?profiles\s+for\s+(select|insert|update|delete|all)\b/gi
      let m: RegExpExecArray | null
      while ((m = createRe.exec(sql)) !== null) {
        activePolicies.set(m[1], m[2].toLowerCase())
      }

      // Track DROP POLICY on public.profiles
      const dropRe =
        /drop\s+policy\s+(?:if\s+exists\s+)?"([^"]+)"\s+on\s+(?:public\.)?profiles\b/gi
      while ((m = dropRe.exec(sql)) !== null) {
        activePolicies.delete(m[1])
      }
    }

    expect(rlsEnabled).toBe(true)
    const operations = Array.from(activePolicies.values())
    expect(operations).toContain('select')
    expect(operations).not.toContain('update')
    expect(operations).not.toContain('insert')
    expect(operations).not.toContain('delete')
    expect(operations).not.toContain('all')
  })

  it('has no browser/user-scoped Supabase client writing directly to profiles', () => {
    const srcDir = path.resolve(process.cwd(), 'src')
    const violations: string[] = []

    function walk(dir: string) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          walk(full)
        } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
          const content = fs.readFileSync(full, 'utf-8')
          const writesProfiles = /\.from\(\s*['"]profiles['"]\s*\)\s*\.\s*(update|insert|upsert|delete)\s*\(/g
          if (writesProfiles.test(content)) {
            const usesServiceClient = /createServiceClient\s*\(/.test(content)
            const usesUserClientWrite =
              /const\s+supabase\s*=\s*await\s+createClient\s*\(/.test(content) &&
              /\bsupabase\s*\.\s*from\(\s*['"]profiles['"]\s*\)\s*\.\s*(update|insert|upsert|delete)\s*\(/.test(
                content
              )
            if (!usesServiceClient || usesUserClientWrite) {
              violations.push(path.relative(process.cwd(), full))
            }
          }
        }
      }
    }

    walk(srcDir)
    expect(violations).toEqual([])
  })
})
