import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextRequest, NextResponse } from 'next/server'

const MAX_CLIENT_NAME_LENGTH = 80

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()
    const { data: client } = await serviceClient
      .from('clients')
      .select('id, name, created_at, updated_at')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!client) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    const { data: repositories } = await serviceClient
      .from('repositories')
      .select('id, full_name, client_id, sync_status')
      .eq('user_id', user.id)
      .eq('access_revoked', false)
      .order('full_name', { ascending: true })

    return NextResponse.json({
      client,
      repositories: repositories ?? [],
    })
  } catch (error) {
    console.error('Get client error:', error)
    return NextResponse.json(
      { error: 'Failed to load client' },
      { status: 500 }
    )
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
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
      .from('clients')
      .select('id, name')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!existing) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      name?: string
      repository_ids?: string[]
    }

    let updatedClient = existing

    if (body.name !== undefined) {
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

      const { data, error } = await serviceClient
        .from('clients')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user.id)
        .select('id, name, created_at, updated_at')
        .single()

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }
      updatedClient = data
    }

    if (Array.isArray(body.repository_ids)) {
      const requestedIds = Array.from(
        new Set(body.repository_ids.filter((r): r is string => typeof r === 'string'))
      )

      // Verify ownership of every requested repository ID
      if (requestedIds.length > 0) {
        const { data: ownedRepos, error: ownedErr } = await serviceClient
          .from('repositories')
          .select('id')
          .eq('user_id', user.id)
          .in('id', requestedIds)

        if (ownedErr) {
          return NextResponse.json({ error: ownedErr.message }, { status: 500 })
        }

        const ownedSet = new Set((ownedRepos ?? []).map((r) => r.id))
        if (requestedIds.some((rid) => !ownedSet.has(rid))) {
          return NextResponse.json(
            { error: 'One or more repositories do not belong to your account' },
            { status: 403 }
          )
        }
      }

      // Unassign repos currently assigned to this client
      const { error: clearErr } = await serviceClient
        .from('repositories')
        .update({ client_id: null })
        .eq('user_id', user.id)
        .eq('client_id', id)

      if (clearErr) {
        return NextResponse.json({ error: clearErr.message }, { status: 500 })
      }

      // Assign the requested repos to this client
      if (requestedIds.length > 0) {
        const { error: assignErr } = await serviceClient
          .from('repositories')
          .update({ client_id: id })
          .eq('user_id', user.id)
          .in('id', requestedIds)

        if (assignErr) {
          return NextResponse.json({ error: assignErr.message }, { status: 500 })
        }
      }
    }

    return NextResponse.json({ client: updatedClient })
  } catch (error) {
    console.error('Update client error:', error)
    return NextResponse.json(
      { error: 'Failed to update client' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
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
      .from('clients')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!existing) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }

    // Explicitly unassign repositories first (also enforced by ON DELETE SET NULL)
    await serviceClient
      .from('repositories')
      .update({ client_id: null })
      .eq('user_id', user.id)
      .eq('client_id', id)

    const { error } = await serviceClient
      .from('clients')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ deleted: true, id })
  } catch (error) {
    console.error('Delete client error:', error)
    return NextResponse.json(
      { error: 'Failed to delete client' },
      { status: 500 }
    )
  }
}
