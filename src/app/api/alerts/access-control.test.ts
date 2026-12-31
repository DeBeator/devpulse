import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

// In-memory store representing User A's and User B's rows
const store = {
  currentUserId: 'user-b',
  profiles: [
    {
      id: 'user-a',
      email: 'a@example.com',
      default_report_expiry_days: 14,
      business_name: 'Studio A',
      business_logo_data_url: null as string | null,
    },
    {
      id: 'user-b',
      email: 'b@example.com',
      default_report_expiry_days: 14,
      business_name: null as string | null,
      business_logo_data_url: null as string | null,
    },
  ],
  repositories: [
    { id: 'repo-a', user_id: 'user-a', full_name: 'client-a/app', access_revoked: false },
  ],
  fix_tasks: [
    {
      id: 'task-a',
      repository_id: 'repo-a',
      status: 'open',
      snoozed_until: null as string | null,
      snooze_reason: null as string | null,
      resolved_at: null as string | null,
    },
  ],
  alerts: [
    {
      id: 'alert-a',
      user_id: 'user-a',
      repository_id: 'repo-a',
      finding_id: 'finding-a',
      severity: 'critical',
      title: 'New critical finding in client-a/app',
      body: 'Vaultless flagged a potential github token at .env:2.',
      read_at: null as string | null,
      created_at: '2026-12-31T00:00:00.000Z',
    },
  ],
}

type TableKey = 'profiles' | 'repositories' | 'fix_tasks' | 'alerts'

function makeQueryBuilder(table: TableKey) {
  const filters: Array<{ col: string; val: unknown }> = []
  let pendingUpdate: Record<string, unknown> | null = null

  const applyFilters = () =>
    (store[table] as Array<Record<string, unknown>>).filter((row) =>
      filters.every((f) => row[f.col] === f.val)
    )

  const builder = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      filters.push({ col, val })
      return builder
    },
    order: () => builder,
    limit: () => builder,
    update: (vals: Record<string, unknown>) => {
      pendingUpdate = vals
      return builder
    },
    maybeSingle: async () => {
      const rows = applyFilters()
      if (pendingUpdate) {
        if (rows.length === 0) return { data: null, error: null }
        Object.assign(rows[0], pendingUpdate)
        return { data: { ...rows[0] }, error: null }
      }
      return { data: rows[0] ? { ...rows[0] } : null, error: null }
    },
    single: async () => {
      const rows = applyFilters()
      if (pendingUpdate) {
        if (rows.length === 0) return { data: null, error: { message: 'Not found' } }
        Object.assign(rows[0], pendingUpdate)
        return { data: { ...rows[0] }, error: null }
      }
      if (rows.length === 0) return { data: null, error: { message: 'Not found' } }
      return { data: { ...rows[0] }, error: null }
    },
    then: (resolve: (val: { data: unknown[]; error: null }) => unknown) => {
      const rows = applyFilters()
      if (pendingUpdate) {
        for (const r of rows) Object.assign(r, pendingUpdate)
      }
      return Promise.resolve(resolve({ data: rows.map((r) => ({ ...r })), error: null }))
    },
  }
  return builder
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: store.currentUserId, email: `${store.currentUserId}@example.com` } },
        error: null,
      })),
    },
    from: (table: TableKey) => makeQueryBuilder(table),
  })),
}))

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: (table: TableKey) => makeQueryBuilder(table),
  })),
}))

import { GET as listAlerts } from '@/app/api/alerts/route'
import { PATCH as patchAlert } from '@/app/api/alerts/[id]/route'
import { PATCH as patchTask } from '@/app/api/repositories/[id]/tasks/[taskId]/route'
import { PATCH as patchAccount } from '@/app/api/settings/account/route'
import { POST as uploadLogo } from '@/app/api/settings/branding/logo/route'

describe('Cross-user access control for alerts, snoozed tasks, and account settings', () => {
  beforeEach(() => {
    store.currentUserId = 'user-b'
    store.profiles[0].business_name = 'Studio A'
    store.profiles[0].default_report_expiry_days = 14
    store.fix_tasks[0].status = 'open'
    store.fix_tasks[0].snoozed_until = null
    store.fix_tasks[0].snooze_reason = null
    store.alerts[0].read_at = null
  })

  it('prevents User B from seeing or marking User A alerts as read', async () => {
    const listRes = await listAlerts()
    expect(listRes.status).toBe(200)
    const listData = await listRes.json()
    expect(listData.alerts).toEqual([])
    expect(listData.unread_count).toBe(0)

    const patchRes = await patchAlert(
      new NextRequest('http://localhost:3000/api/alerts/alert-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      }),
      { params: Promise.resolve({ id: 'alert-a' }) }
    )
    expect(patchRes.status).toBe(404)
    expect(store.alerts[0].read_at).toBeNull()
  })

  it('prevents User B from snoozing or reopening User A fix tasks', async () => {
    const snoozeRes = await patchTask(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/tasks/task-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'snoozed',
          snoozed_until: '2027-02-01',
          snooze_reason: 'Unauthorized attempt',
        }),
      }),
      { params: Promise.resolve({ id: 'repo-a', taskId: 'task-a' }) }
    )
    expect(snoozeRes.status).toBe(404)
    expect(store.fix_tasks[0].status).toBe('open')
    expect(store.fix_tasks[0].snooze_reason).toBeNull()
  })

  it('allows User A to snooze and then reopen their own task', async () => {
    store.currentUserId = 'user-a'
    const snoozeRes = await patchTask(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/tasks/task-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'snoozed',
          snoozed_until: '2027-02-01',
          snooze_reason: 'Scheduled for next sprint',
        }),
      }),
      { params: Promise.resolve({ id: 'repo-a', taskId: 'task-a' }) }
    )
    expect(snoozeRes.status).toBe(200)
    expect(store.fix_tasks[0].status).toBe('snoozed')
    expect(store.fix_tasks[0].snooze_reason).toBe('Scheduled for next sprint')

    const reopenRes = await patchTask(
      new NextRequest('http://localhost:3000/api/repositories/repo-a/tasks/task-a', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'open' }),
      }),
      { params: Promise.resolve({ id: 'repo-a', taskId: 'task-a' }) }
    )
    expect(reopenRes.status).toBe(200)
    expect(store.fix_tasks[0].status).toBe('open')
    expect(store.fix_tasks[0].snoozed_until).toBeNull()
    expect(store.fix_tasks[0].snooze_reason).toBeNull()
  })

  it('scopes account setting updates strictly to the signed-in user and rejects SVG logos', async () => {
    const res = await patchAccount(
      new NextRequest('http://localhost:3000/api/settings/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business_name: 'Studio B',
          default_report_expiry_days: 30,
        }),
      })
    )
    expect(res.status).toBe(200)
    // User A is untouched
    expect(store.profiles[0].business_name).toBe('Studio A')
    expect(store.profiles[0].default_report_expiry_days).toBe(14)
    // User B is updated
    expect(store.profiles[1].business_name).toBe('Studio B')
    expect(store.profiles[1].default_report_expiry_days).toBe(30)

    // Invalid expiry days rejected
    const badExpiry = await patchAccount(
      new NextRequest('http://localhost:3000/api/settings/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ default_report_expiry_days: 120 }),
      })
    )
    expect(badExpiry.status).toBe(400)

    // SVG upload rejected
    const formData = new FormData()
    formData.append(
      'file',
      new File(['<svg><script>alert(1)</script></svg>'], 'logo.svg', {
        type: 'image/svg+xml',
      })
    )
    const logoRes = await uploadLogo(
      new NextRequest('http://localhost:3000/api/settings/branding/logo', {
        method: 'POST',
        body: formData,
      })
    )
    expect(logoRes.status).toBe(400)
  })
})
