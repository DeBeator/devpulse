import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

const SEVERITY_ORDER: Record<string, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const supabase = await createClient()

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: repository } = await supabase
      .from('repositories')
      .select('id')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const [scansRes, findingsRes] = await Promise.all([
      supabase
        .from('security_scans')
        .select('id, status, files_scanned, findings_count, started_at, completed_at, is_capped, cap_reason, created_at')
        .eq('repository_id', id)
        .order('created_at', { ascending: false })
        .limit(10),
      supabase
        .from('security_findings')
        .select('id, scan_id, repository_id, file_path, line_number, secret_type, severity, status, created_at')
        .eq('repository_id', id)
        .eq('status', 'open'),
    ])

    const sortedFindings = [...(findingsRes.data ?? [])].sort(
      (a, b) =>
        (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99)
    )

    return NextResponse.json({
      scans: scansRes.data ?? [],
      findings: sortedFindings,
    })
  } catch (error) {
    console.error('Failed to fetch security data:', error)
    return NextResponse.json(
      { error: 'Failed to fetch security data' },
      { status: 500 }
    )
  }
}
