import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadClientMonthlySnapshot } from './load-client-monthly-data'

/**
 * Parses all SQL migrations in supabase/migrations/ in order to build the exact
 * set of tables and columns present on a freshly migrated database.
 */
function parseMigratedSchema(): Map<string, Set<string>> {
  const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations')
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  const tables = new Map<string, Set<string>>()

  for (const file of files) {
    const raw = fs.readFileSync(path.join(migrationsDir, file), 'utf-8')
    // Strip single-line comments
    const sql = raw.replace(/--.*$/gm, '')

    // 1. CREATE TABLE [IF NOT EXISTS] public.<table> ( ... );
    const createRegex =
      /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\)\s*;/gi
    let match: RegExpExecArray | null
    while ((match = createRegex.exec(sql)) !== null) {
      const tableName = match[1].toLowerCase()
      const body = match[2]
      const cols = tables.get(tableName) ?? new Set<string>()

      for (const rawLine of body.split('\n')) {
        const line = rawLine.trim()
        if (!line) continue
        if (/^(primary|unique|foreign|check|constraint)\b/i.test(line)) continue
        const colMatch = line.match(/^"?([a-z_][a-z0-9_]*)"?\s+[a-z]/i)
        if (colMatch) {
          cols.add(colMatch[1].toLowerCase())
        }
      }
      tables.set(tableName, cols)
    }

    // 2. ALTER TABLE [IF EXISTS] public.<table> ADD COLUMN / DROP COLUMN ...
    const alterRegex =
      /alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_][a-z0-9_]*)([\s\S]*?);/gi
    while ((match = alterRegex.exec(sql)) !== null) {
      const tableName = match[1].toLowerCase()
      const body = match[2]
      const cols = tables.get(tableName) ?? new Set<string>()

      const addColRegex =
        /add\s+column\s+(?:if\s+not\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi
      let colMatch: RegExpExecArray | null
      while ((colMatch = addColRegex.exec(body)) !== null) {
        cols.add(colMatch[1].toLowerCase())
      }

      const dropColRegex =
        /drop\s+column\s+(?:if\s+exists\s+)?"?([a-z_][a-z0-9_]*)"?/gi
      while ((colMatch = dropColRegex.exec(body)) !== null) {
        cols.delete(colMatch[1].toLowerCase())
      }

      tables.set(tableName, cols)
    }
  }

  return tables
}

/**
 * Creates a fake Supabase client that validates EVERY table and column name
 * against the real migrated SQL schema, failing with a Postgres-like error if
 * any query references a non-existent table or column.
 */
function createSchemaValidatedSupabase(
  schema: Map<string, Set<string>>,
  rowsByTable: Record<string, Record<string, unknown>[]>,
  failTable?: string
): SupabaseClient {
  return {
    from(table: string) {
      const tableName = table.toLowerCase()
      const tableCols = schema.get(tableName)
      let schemaError: string | null = tableCols
        ? null
        : `relation "public.${tableName}" does not exist`
      const filters: Array<(row: Record<string, unknown>) => boolean> = []
      let orderBy: { col: string; ascending: boolean } | null = null

      const checkColumn = (col: string) => {
        const clean = col.trim().toLowerCase()
        if (!schemaError && tableCols && !tableCols.has(clean)) {
          schemaError = `column "${tableName}.${clean}" does not exist`
        }
      }

      const execute = () => {
        if (failTable && tableName === failTable) {
          return { data: null, error: { message: `simulated ${tableName} failure` } }
        }
        if (schemaError) {
          return { data: null, error: { message: schemaError } }
        }
        let rows = [...(rowsByTable[tableName] ?? [])].filter((r) =>
          filters.every((fn) => fn(r))
        )
        if (orderBy) {
          const { col, ascending } = orderBy
          rows = rows.sort((a, b) => {
            const av = String(a[col] ?? '')
            const bv = String(b[col] ?? '')
            return ascending ? av.localeCompare(bv) : bv.localeCompare(av)
          })
        }
        return { data: rows, error: null }
      }

      const builder: Record<string, unknown> = {
        select(cols: string) {
          if (cols !== '*') {
            for (const c of cols.split(',')) {
              checkColumn(c)
            }
          }
          return builder
        },
        eq(col: string, val: unknown) {
          checkColumn(col)
          filters.push((r) => r[col] === val)
          return builder
        },
        in(col: string, vals: unknown[]) {
          checkColumn(col)
          filters.push((r) => vals.includes(r[col]))
          return builder
        },
        not(col: string, op: string, val: unknown) {
          checkColumn(col)
          if (op === 'is' && val === null) {
            filters.push((r) => r[col] !== null && r[col] !== undefined)
          }
          return builder
        },
        gte(col: string, val: string) {
          checkColumn(col)
          filters.push((r) => typeof r[col] === 'string' && (r[col] as string) >= val)
          return builder
        },
        lt(col: string, val: string) {
          checkColumn(col)
          filters.push((r) => typeof r[col] === 'string' && (r[col] as string) < val)
          return builder
        },
        order(col: string, opts?: { ascending?: boolean }) {
          checkColumn(col)
          orderBy = { col, ascending: opts?.ascending !== false }
          return builder
        },
        then(resolve: (value: unknown) => void) {
          resolve(execute())
        },
      }

      return builder
    },
  } as unknown as SupabaseClient
}

describe('loadClientMonthlySnapshot against the real migrated SQL schema', () => {
  const schema = parseMigratedSchema()

  it('includes security_findings.resolved_at, releases.prerelease, releases.draft, and fix_tasks.resolved_at in migrations', () => {
    expect(schema.get('security_findings')?.has('resolved_at')).toBe(true)
    expect(schema.get('releases')?.has('prerelease')).toBe(true)
    expect(schema.get('releases')?.has('draft')).toBe(true)
    expect(schema.get('releases')?.has('is_prerelease')).toBe(false)
    expect(schema.get('fix_tasks')?.has('resolved_at')).toBe(true)
  })

  it('loads monthly report cleanly against migrated columns, filtering draft/prerelease releases and done tasks by resolved_at', async () => {
    const fakeClient = createSchemaValidatedSupabase(schema, {
      repositories: [
        {
          id: 'repo-1',
          user_id: 'user-a',
          client_id: 'client-a',
          full_name: 'acme/storefront',
          access_revoked: false,
          installation_id: 9001,
        },
      ],
      health_scores: [
        {
          repository_id: 'repo-1',
          overall: 86,
          security: 100,
          calculated_at: '2026-12-28T00:00:00.000Z',
        },
        {
          repository_id: 'repo-1',
          overall: 78,
          security: 75,
          calculated_at: '2026-11-28T00:00:00.000Z',
        },
      ],
      fix_tasks: [
        {
          repository_id: 'repo-1',
          severity: 'medium',
          category: 'documentation',
          title: 'Done in December',
          status: 'done',
          resolved_at: '2026-12-12T10:00:00.000Z',
        },
        {
          repository_id: 'repo-1',
          severity: 'medium',
          category: 'documentation',
          title: 'Done in November (must be excluded)',
          status: 'done',
          resolved_at: '2026-11-20T10:00:00.000Z',
        },
        {
          repository_id: 'repo-1',
          severity: 'high',
          category: 'pull_requests',
          title: 'Open PR task',
          status: 'open',
          resolved_at: null,
        },
      ],
      security_findings: [
        {
          repository_id: 'repo-1',
          severity: 'critical',
          status: 'resolved',
          resolved_at: '2026-12-15T10:00:00.000Z',
        },
      ],
      pull_requests: [
        {
          repository_id: 'repo-1',
          merged: true,
          merged_at: '2026-12-10T10:00:00.000Z',
        },
      ],
      issues: [
        {
          repository_id: 'repo-1',
          state: 'closed',
          closed_at: '2026-12-11T10:00:00.000Z',
        },
      ],
      releases: [
        {
          repository_id: 'repo-1',
          tag_name: 'v1.4.0',
          prerelease: false,
          draft: false,
          published_at: '2026-12-20T10:00:00.000Z',
        },
        {
          repository_id: 'repo-1',
          tag_name: 'v1.5.0-rc.1',
          prerelease: true,
          draft: false,
          published_at: '2026-12-22T10:00:00.000Z',
        },
        {
          repository_id: 'repo-1',
          tag_name: 'v1.5.0-draft',
          prerelease: false,
          draft: true,
          published_at: '2026-12-23T10:00:00.000Z',
        },
      ],
    })

    const snapshot = await loadClientMonthlySnapshot(fakeClient, {
      userId: 'user-a',
      clientId: 'client-a',
      clientName: 'Acme Corp',
      periodMonth: '2026-12',
      maintainerNote: 'Great month.',
    })

    expect(snapshot.repositories).toHaveLength(1)
    const repo = snapshot.repositories[0]
    expect(repo.scoreChangeLabel).toBe('Up 8 points')
    expect(repo.confirmedFixes).toHaveLength(1)
    expect(repo.confirmedFixes[0].kind).toBe('security_scan')

    // Only v1.4.0 (non-prerelease, non-draft) + merged PR + closed issue appear in workCompleted
    expect(repo.workCompleted.map((w) => w.summary)).toEqual([
      'Merged 1 pull request',
      'Closed 1 issue',
      'Published release v1.4.0',
    ])

    // Only the December done task appears in markedDoneTasks
    expect(repo.markedDoneTasks).toEqual([
      { category: 'documentation', title: 'Done in December' },
    ])

    expect(repo.openItems).toEqual([
      { severity: 'high', category: 'pull requests', summary: 'Open PR task' },
    ])
  })

  it('throws when any report query returns an error instead of returning silent empty data', async () => {
    const failingClient = createSchemaValidatedSupabase(
      schema,
      {
        repositories: [
          {
            id: 'repo-1',
            user_id: 'user-a',
            client_id: 'client-a',
            full_name: 'acme/storefront',
            access_revoked: false,
            installation_id: 9001,
          },
        ],
      },
      'releases'
    )

    await expect(
      loadClientMonthlySnapshot(failingClient, {
        userId: 'user-a',
        clientId: 'client-a',
        clientName: 'Acme Corp',
        periodMonth: '2026-12',
        maintainerNote: '',
      })
    ).rejects.toThrow(/releases/i)
  })
})
