import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { NextResponse } from 'next/server'

export async function DELETE() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const serviceClient = createServiceClient()

    // Deleting the auth user cascades through profiles -> repositories -> all child tables,
    // github_accounts, github_installations, client_reports, and ai_usage_logs.
    const { error: deleteErr } = await serviceClient.auth.admin.deleteUser(user.id)
    if (deleteErr) {
      return NextResponse.json(
        { error: `Failed to delete account: ${deleteErr.message}` },
        { status: 500 }
      )
    }

    await supabase.auth.signOut()

    return NextResponse.json({ deleted: true })
  } catch (error) {
    console.error('Delete account failed:', error)
    return NextResponse.json(
      { error: 'Failed to delete account' },
      { status: 500 }
    )
  }
}
