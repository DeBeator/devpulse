import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'

const MAX_CLIENT_NAME_LENGTH = 80

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const [clientsRes, reposRes] = await Promise.all([
      serviceClient
        .from('clients')
        .select('id, name, created_at, updated_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
      serviceClient
        .from('repositories')
        .select('id, full_name, client_id')
        .eq('user_id', user.id)
        .eq('access_revoked', false),
    ])

    if (clientsRes.error) {
      return NextResponse.json({ error: clientsRes.error.message }, { status: 500 })
    }

    const repos = reposRes.data ?? []
    const clients = (clientsRes.data ?? []).map((client) => ({
      ...client,
      repositories: repos.filter((r) => r.client_id === client.id),
    }))

    return NextResponse.json({ clients })
  } catch (error) {
    console.error('List clients error:', error)
    return NextResponse.json(
      { error: 'Failed to load clients' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as { name?: string }
    const name = typeof body.name === 'string' ? body.name.trim() : ''

    if (!name) {
      return NextResponse.json(
        { error: 'Client name is required' },
        { status: 400 }
      )
    }

    if (name.length > MAX_CLIENT_NAME_LENGTH) {
      return NextResponse.json(
        { error: `Client name must be ${MAX_CLIENT_NAME_LENGTH} characters or fewer` },
        { status: 400 }
      )
    }

    const serviceClient = createServiceClient()
    const { data, error } = await serviceClient
      .from('clients')
      .insert({
        user_id: user.id,
        name,
      })
      .select('id, name, created_at, updated_at')
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ client: data }, { status: 201 })
  } catch (error) {
    console.error('Create client error:', error)
    return NextResponse.json(
      { error: 'Failed to create client' },
      { status: 500 }
    )
  }
}
