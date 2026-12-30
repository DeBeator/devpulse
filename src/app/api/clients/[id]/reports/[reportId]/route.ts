import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'
import { isValidPeriodMonth } from '@/lib/reports/monthly-client-report'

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
    const { data: existing } = await serviceClient
      .from('monthly_client_reports')
      .select('id, status, period_month, maintainer_note')
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!existing) {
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
    }

    const updates: Record<string, string> = {
      updated_at: new Date().toISOString(),
    }

    if (body.period_month !== undefined) {
      const periodMonth =
        typeof body.period_month === 'string' ? body.period_month.trim() : ''
      if (!isValidPeriodMonth(periodMonth)) {
        return NextResponse.json(
          { error: 'period_month must use YYYY-MM format' },
          { status: 400 }
        )
      }
      updates.period_month = periodMonth
    }

    if (body.maintainer_note !== undefined) {
      updates.maintainer_note =
        typeof body.maintainer_note === 'string'
          ? body.maintainer_note.trim().slice(0, MAX_NOTE_LENGTH)
          : ''
    }

    const { data, error } = await serviceClient
      .from('monthly_client_reports')
      .update(updates)
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .select('id, period_month, status, maintainer_note, token, approved_at, expires_at, revoked_at, created_at, updated_at')
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ report: data })
  } catch (error) {
    console.error('Update draft report error:', error)
    return NextResponse.json(
      { error: 'Failed to update draft report' },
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
    const { data: existing } = await serviceClient
      .from('monthly_client_reports')
      .select('id, status')
      .eq('id', reportId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .maybeSingle()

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
