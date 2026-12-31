import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'
import { isValidPeriodMonth } from '@/lib/reports/monthly-client-report'
import { loadClientMonthlySnapshot } from '@/lib/reports/load-client-monthly-data'

const MAX_NOTE_LENGTH = 2000

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: clientId } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const { data: client, error: clientError } = await serviceClient
      .from('clients')
      .select('id, name')
      .eq('id', clientId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (clientError) {
      return NextResponse.json({ error: clientError.message }, { status: 500 })
    }

    if (!client) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    const { data: reports, error } = await serviceClient
      .from('monthly_client_reports')
      .select(
        'id, period_month, status, maintainer_note, snapshot_json, token, approved_at, expires_at, revoked_at, created_at, updated_at'
      )
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const periodParam = request.nextUrl.searchParams.get('period')
    const noteParam = request.nextUrl.searchParams.get('note') ?? ''

    let preview = null
    if (periodParam && isValidPeriodMonth(periodParam)) {
      preview = await loadClientMonthlySnapshot(serviceClient, {
        userId: user.id,
        clientId,
        clientName: client.name,
        periodMonth: periodParam,
        maintainerNote: noteParam.slice(0, MAX_NOTE_LENGTH),
      })
    }

    return NextResponse.json({
      reports: reports ?? [],
      preview,
    })
  } catch (error) {
    console.error('List client reports error:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to load client reports',
      },
      { status: 500 }
    )
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: clientId } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const { data: client, error: clientError } = await serviceClient
      .from('clients')
      .select('id, name')
      .eq('id', clientId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (clientError) {
      return NextResponse.json({ error: clientError.message }, { status: 500 })
    }

    if (!client) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      period_month?: string
      maintainer_note?: string
    }

    const periodMonth =
      typeof body.period_month === 'string' ? body.period_month.trim() : ''
    if (!isValidPeriodMonth(periodMonth)) {
      return NextResponse.json(
        { error: 'period_month must use YYYY-MM format' },
        { status: 400 }
      )
    }

    const maintainerNote =
      typeof body.maintainer_note === 'string'
        ? body.maintainer_note.trim().slice(0, MAX_NOTE_LENGTH)
        : ''

    // Compute and save the preview snapshot directly with the draft
    const preview = await loadClientMonthlySnapshot(serviceClient, {
      userId: user.id,
      clientId,
      clientName: client.name,
      periodMonth,
      maintainerNote,
    })

    const { data: report, error } = await serviceClient
      .from('monthly_client_reports')
      .insert({
        user_id: user.id,
        client_id: clientId,
        period_month: periodMonth,
        status: 'draft',
        maintainer_note: maintainerNote,
        snapshot_json: preview,
      })
      .select(
        'id, period_month, status, maintainer_note, snapshot_json, token, approved_at, expires_at, revoked_at, created_at, updated_at'
      )
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ report, preview }, { status: 201 })
  } catch (error) {
    console.error('Create draft client report error:', error)
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Failed to create draft report',
      },
      { status: 500 }
    )
  }
}
