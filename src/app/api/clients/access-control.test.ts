import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetUser = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}))

// In-memory fake DB to verify strict user_id ownership isolation across routes
interface FakeClient {
  id: string
  user_id: string
  name: string
  created_at: string
  updated_at: string
}

interface FakeRepo {
  id: string
  user_id: string
  full_name: string
  client_id: string | null
  access_revoked: boolean
  installation_id: number | null
  sync_status: string
}

interface FakeReport {
  id: string
  user_id: string
  client_id: string
  period_month: string
  status: 'draft' | 'approved' | 'revoked'
  maintainer_note: string
  snapshot_json: unknown
  token: string | null
  approved_at: string | null
  expires_at: string | null
  revoked_at: string | null
  created_at: string
  updated_at: string
}

let db: {
  clients: FakeClient[]
  repositories: FakeRepo[]
  monthly_client_reports: FakeReport[]
  repoDeleteCalled: boolean
}

function createTableBuilder(table: string) {
  const filters: Array<(row: Record<string, unknown>) => boolean> = []
  let mode: 'select' | 'insert' | 'update' | 'delete' = 'select'
  let payload: Record<string, unknown> | null = null

  const getRows = (): Record<string, unknown>[] => {
    if (table === 'clients') return db.clients as unknown as Record<string, unknown>[]
    if (table === 'repositories') return db.repositories as unknown as Record<string, unknown>[]
    if (table === 'monthly_client_reports') {
      return db.monthly_client_reports as unknown as Record<string, unknown>[]
    }
    return []
  }

  const execute = () => {
    const rows = getRows()
    if (mode === 'insert' && payload) {
      const inserted = {
        id: `${table}-${rows.length + 1}`,
        created_at: '2026-12-30T00:00:00Z',
        updated_at: '2026-12-30T00:00:00Z',
        ...payload,
      }
      rows.push(inserted)
      return { data: [inserted], error: null }
    }

    const matched = rows.filter((r) => filters.every((fn) => fn(r)))

    if (mode === 'update' && payload) {
      for (const row of matched) {
        Object.assign(row, payload)
      }
      return { data: matched, error: null }
    }

    if (mode === 'delete') {
      if (table === 'repositories') db.repoDeleteCalled = true
      for (const row of matched) {
        const idx = rows.indexOf(row)
        if (idx >= 0) rows.splice(idx, 1)
      }
      return { data: matched, error: null }
    }

    return { data: matched, error: null }
  }

  const builder: Record<string, unknown> = {
    select: () => builder,
    insert: (data: Record<string, unknown>) => {
      mode = 'insert'
      payload = data
      return builder
    },
    update: (data: Record<string, unknown>) => {
      mode = 'update'
      payload = data
      return builder
    },
    delete: () => {
      mode = 'delete'
      return builder
    },
    eq: (col: string, val: unknown) => {
      filters.push((r) => r[col] === val)
      return builder
    },
    in: (col: string, vals: unknown[]) => {
      filters.push((r) => vals.includes(r[col]))
      return builder
    },
    not: (col: string, op: string, val: unknown) => {
      if (op === 'is' && val === null) {
        filters.push((r) => r[col] !== null && r[col] !== undefined)
      }
      return builder
    },
    lt: () => builder,
    gte: () => builder,
    order: () => builder,
    maybeSingle: async () => {
      const res = execute()
      return { data: res.data[0] ?? null, error: res.error }
    },
    single: async () => {
      const res = execute()
      return { data: res.data[0] ?? null, error: res.error }
    },
    then: (resolve: (val: unknown) => void) => {
      resolve(execute())
    },
  }

  return builder
}

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: (table: string) => createTableBuilder(table),
  })),
}))

import {
  GET as getClient,
  PATCH as patchClient,
  DELETE as deleteClient,
} from '@/app/api/clients/[id]/route'
import {
  GET as listReports,
  POST as createDraft,
} from '@/app/api/clients/[id]/reports/route'
import {
  PATCH as updateDraft,
  DELETE as revokeReport,
} from '@/app/api/clients/[id]/reports/[reportId]/route'
import { POST as approveReport } from '@/app/api/clients/[id]/reports/[reportId]/approve/route'

describe('Clients and monthly reports ownership isolation (User B vs User A)', () => {
  const USER_A = 'user-a'
  const USER_B = 'user-b'

  beforeEach(() => {
    db = {
      repoDeleteCalled: false,
      clients: [
        {
          id: 'client-a',
          user_id: USER_A,
          name: 'Acme Corp',
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
        {
          id: 'client-b',
          user_id: USER_B,
          name: 'Beta Co',
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
      ],
      repositories: [
        {
          id: 'repo-a',
          user_id: USER_A,
          full_name: 'acme/web',
          client_id: 'client-a',
          access_revoked: false,
          installation_id: 12345,
          sync_status: 'synced',
        },
      ],
      monthly_client_reports: [
        {
          id: 'report-a-draft',
          user_id: USER_A,
          client_id: 'client-a',
          period_month: '2026-12',
          status: 'draft',
          maintainer_note: 'Private draft note',
          snapshot_json: {
            clientName: 'Acme Corp',
            periodMonth: '2026-12',
            generatedAt: '2026-12-15T00:00:00Z',
            maintainerNote: 'Private draft note',
            summary: {
              repositoryCount: 1,
              averageScore: 77,
              previousAverageScore: 70,
              comparableRepoCount: 1,
              averageChangeLabel: 'Up 7 points',
              confirmedFixCount: 0,
              workCompletedCount: 1,
              markedDoneCount: 0,
              openItemCount: 0,
            },
            repositories: [
              {
                repositoryId: 'repo-a',
                repositoryName: 'acme/web',
                currentScore: 77,
                previousScore: 70,
                scoreDelta: 7,
                scoreChangeLabel: 'Up 7 points',
                securityScore: 100,
                confirmedFixes: [],
                workCompleted: [
                  {
                    kind: 'pull_request',
                    summary: 'Merged 1 pull request',
                    detail: 'Synced from GitHub',
                  },
                ],
                markedDoneTasks: [],
                openItems: [],
              },
            ],
          },
          token: null,
          approved_at: null,
          expires_at: null,
          revoked_at: null,
          created_at: '2026-12-15T00:00:00Z',
          updated_at: '2026-12-15T00:00:00Z',
        },
        {
          id: 'report-a-approved',
          user_id: USER_A,
          client_id: 'client-a',
          period_month: '2026-11',
          status: 'approved',
          maintainer_note: 'Frozen November note',
          snapshot_json: { clientName: 'Acme Corp', repositories: [] },
          token: 'a'.repeat(64),
          approved_at: '2026-11-30T00:00:00Z',
          expires_at: '2027-01-30T00:00:00Z',
          revoked_at: null,
          created_at: '2026-11-29T00:00:00Z',
          updated_at: '2026-11-30T00:00:00Z',
        },
      ],
    }

    // Default signed-in attacker: User B
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_B } },
      error: null,
    })
  })

  it('blocks User B from reading, renaming, or deleting User A client', async () => {
    const getRes = await getClient(
      new NextRequest('http://localhost:3000/api/clients/client-a'),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(getRes.status).toBe(404)

    const patchRes = await patchClient(
      new NextRequest('http://localhost:3000/api/clients/client-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Hijacked' }),
      }),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(patchRes.status).toBe(404)
    expect(db.clients[0].name).toBe('Acme Corp')

    const delRes = await deleteClient(
      new NextRequest('http://localhost:3000/api/clients/client-a', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(delRes.status).toBe(404)
    expect(db.clients.some((c) => c.id === 'client-a')).toBe(true)
  })

  it('blocks User B from assigning User A repository to User B client', async () => {
    const res = await patchClient(
      new NextRequest('http://localhost:3000/api/clients/client-b', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ repository_ids: ['repo-a'] }),
      }),
      { params: Promise.resolve({ id: 'client-b' }) }
    )
    expect(res.status).toBe(403)
    expect(db.repositories[0].client_id).toBe('client-a')
  })

  it('blocks User B from reading, creating, editing, approving, or revoking User A reports', async () => {
    const listRes = await listReports(
      new NextRequest('http://localhost:3000/api/clients/client-a/reports'),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(listRes.status).toBe(404)

    const createRes = await createDraft(
      new NextRequest('http://localhost:3000/api/clients/client-a/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period_month: '2026-12', maintainer_note: 'Spoof' }),
      }),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(createRes.status).toBe(404)

    const editRes = await updateDraft(
      new NextRequest(
        'http://localhost:3000/api/clients/client-a/reports/report-a-draft',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maintainer_note: 'Tampered' }),
        }
      ),
      { params: Promise.resolve({ id: 'client-a', reportId: 'report-a-draft' }) }
    )
    expect(editRes.status).toBe(404)
    expect(db.monthly_client_reports[0].maintainer_note).toBe('Private draft note')

    const approveRes = await approveReport(
      new NextRequest(
        'http://localhost:3000/api/clients/client-a/reports/report-a-draft/approve',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }
      ),
      { params: Promise.resolve({ id: 'client-a', reportId: 'report-a-draft' }) }
    )
    expect(approveRes.status).toBe(404)
    expect(db.monthly_client_reports[0].status).toBe('draft')

    const revokeRes = await revokeReport(
      new NextRequest(
        'http://localhost:3000/api/clients/client-a/reports/report-a-approved',
        { method: 'DELETE' }
      ),
      { params: Promise.resolve({ id: 'client-a', reportId: 'report-a-approved' }) }
    )
    expect(revokeRes.status).toBe(404)
    expect(db.monthly_client_reports[1].status).toBe('approved')
  })

  it('keeps repositories intact when User A deletes their own client, and blocks editing approved reports', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_A } },
      error: null,
    })

    // Approved report cannot be edited
    const editApprovedRes = await updateDraft(
      new NextRequest(
        'http://localhost:3000/api/clients/client-a/reports/report-a-approved',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maintainer_note: 'Silent change' }),
        }
      ),
      { params: Promise.resolve({ id: 'client-a', reportId: 'report-a-approved' }) }
    )
    expect(editApprovedRes.status).toBe(400)

    // Deleting client-a keeps repo-a intact with client_id = null
    const delRes = await deleteClient(
      new NextRequest('http://localhost:3000/api/clients/client-a', {
        method: 'DELETE',
      }),
      { params: Promise.resolve({ id: 'client-a' }) }
    )
    expect(delRes.status).toBe(200)
    expect(db.repoDeleteCalled).toBe(false)
    expect(db.repositories).toHaveLength(1)
    expect(db.repositories[0].id).toBe('repo-a')
    expect(db.repositories[0].client_id).toBeNull()
  })

  it('approves the exact previewed snapshot saved with the draft rather than silently recomputing', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_A } },
      error: null,
    })

    const res = await approveReport(
      new NextRequest(
        'http://localhost:3000/api/clients/client-a/reports/report-a-draft/approve',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maintainer_note: 'Final reviewed note' }),
        }
      ),
      { params: Promise.resolve({ id: 'client-a', reportId: 'report-a-draft' }) }
    )

    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.report.status).toBe('approved')
    expect(body.report.snapshot_json.summary.averageScore).toBe(77)
    expect(body.report.snapshot_json.maintainerNote).toBe('Final reviewed note')
    expect(body.report.snapshot_json.repositories).toHaveLength(1)
    expect(body.report.snapshot_json.repositories[0].repositoryId).toBe('repo-a')
  })
})
