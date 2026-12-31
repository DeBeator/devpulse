import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'
import {
  isValidPeriodMonth,
  type MonthlyClientReportSnapshot,
} from '@/lib/reports/monthly-client-report'
import { loadClientMonthlySnapshot } from '@/lib/reports/load-client-monthly-data'

const MAX_NOTE_LENGTH = 2000

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; reportId: string }> }
) {
  try {
    const { id: clientId, reportId } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const [clientRes, existingRes] = await Promise.all([
      serviceClient
        .from('clients')
        .select('id, name')
        .eq('id', clientId)
        .eq('user_id', user.id)
        .maybeSingle(),
      serviceClient
        .from('monthly_client_reports')
        .select('id, status, period_month, maintainer_note, snapshot_json')
        .eq('id', reportId)
        .eq('client_id', clientId)
        .eq('user_id', user.id)
        .maybeSingle(),
    ])

    if (clientRes.error || existingRes.error) {
      return NextResponse.json(
        { error: (clientRes.error ?? existingRes.error)?.message },
        { status: 500 }
      )
    }

    const client = clientRes.data
    const existing = existingRes.data
    if (!client || !existing) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    }

    if (existing.status !== 'draft') {
      return NextResponse.json(
        { error: 'Approved or revoked reports are immutable. Create a new draft instead.' },
        { status: 400 }
      )
    }

    const body = (await request.json().catch(() => ({}))) as {
      period_month?: string
      maintainer_note?: string
      refresh?: boolean
    }

    let nextPeriod = existing.period_month
    let periodChanged = false
    if (body.period_month !== undefined) {
      const candidate =
        typeof body.period_month === 'string' ? body.period_month.trim() : ''
      if (!isValidPeriodMonth(candidate)) {
        return NextResponse.json(
          { error: 'period_month must use YYYY-MM format' },
          { status: 400 }
        )
      }
      periodChanged = candidate !== existing.period_month
      nextPeriod = candidate
    }

    const nextNote =
      body.maintainer_note !== undefined
        ? typeof body.maintainer_note === 'string'
          ? body.maintainer_note.trim().slice(0, MAX_NOTE_LENGTH)
          : ''
        : existing.maintainer_note

    const shouldRefresh =
      body.refresh === true || periodChanged || !existing.snapshot_json

    let nextSnapshot: MonthlyClientReportSnapshot
    if (shouldRefresh) {
      nextSnapshot = await loadClientMonthlySnapshot(serviceClient, {
        userId: user.id,
        clientId,
        clientName: client.name,
        periodMonth: nextPeriod,
        maintainerNote: nextNote,
      })
    } else {
      nextSnapshot = {
        ...(existing.snapshot_json as MonthlyClientReportSnapshot),
        clientName: client.name,
        maintainerNote: nextNote,
      }
    }

    const { data, error } = await serviceClient
      .from('monthly_client_reports')
      .update({
        period_month: nextPeriod,
        maintainer_note: nextNote,
        snapshot_json: nextSnapshot,
        updated_at: new Date().toISOString(),
      })
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .select(
        'id, period_month, status, maintainer_note, snapshot_json, token, approved_at, expires_at, revoked_at, created_at, updated_at'
      )
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ report: data, preview: nextSnapshot })
  } catch (error) {
    console.error('Update draft report error:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to update draft report',
      },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; reportId: string }> }
) {
  try {
    const { id: clientId, reportId } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const { data: existing, error: fetchErr } = await serviceClient
      .from('monthly_client_reports')
      .select('id, status')
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (fetchErr) {
      return NextResponse.json({ error: fetchErr.message }, { status: 500 })
    }

    if (!existing) {
      return NextResponse.json({ error: 'Report not found' }, { status: 404 })
    }

    if (existing.status === 'draft') {
      const { error } = await serviceClient
        .from('monthly_client_reports')
        .delete()
        .eq('id', reportId)
        .eq('client_id', clientId)
        .eq('user_id', user.id)

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
      return NextResponse.json({ deleted: true, id: reportId })
    }

    const now = new Date().toISOString()
    const { error } = await serviceClient
      .from('monthly_client_reports')
      .update({
        status: 'revoked',
        revoked_at: now,
        updated_at: now,
      })
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ revoked: true, id: reportId })
  } catch (error) {
    console.error('Revoke/delete report error:', error)
    return NextResponse.json(
      { error: 'Failed to revoke report' },
      { status: 500 }
    )
  }
}
