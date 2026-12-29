import { createClient } from '@/lib/supabase/server'
import { createGitHubClient } from '@/lib/github/client'
import { getGitHubToken } from '@/lib/github/token'
import { scanRepository } from '@/lib/security/scanner'
import { scoreSecurity } from '@/lib/health/scoring'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(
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
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const accessToken = await getGitHubToken(user.id)
    if (!accessToken) {
      return NextResponse.json(
        { error: 'GitHub token not found. Please sign in again.' },
        { status: 401 }
      )
    }

    const { data: scan, error: scanError } = await supabase
      .from('security_scans')
      .insert({
        repository_id: id,
        status: 'running',
        started_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (scanError || !scan) {
      return NextResponse.json(
        { error: 'Failed to create scan record' },
        { status: 500 }
      )
    }

    try {
      const [owner, repo] = repository.full_name.split('/')
      const octokit = createGitHubClient(accessToken)

      const result = await scanRepository(octokit, owner, repo, 'quick')

      // Only resolve previous findings when the scan completed without being partial/capped.
      // A failed or partial scan must never resolve existing findings.
      if (!result.is_partial) {
        const { error: resolveErr } = await supabase
          .from('security_findings')
          .update({ status: 'resolved' })
          .eq('repository_id', id)
          .eq('status', 'open')

        if (resolveErr) {
          throw new Error(`Failed to resolve prior findings: ${resolveErr.message}`)
        }
      }

      // Save findings without storing any source lines or previews
      if (result.findings.length > 0) {
        const { error: insertFindingsErr } = await supabase
          .from('security_findings')
          .insert(
            result.findings.map((finding) => ({
              scan_id: scan.id,
              repository_id: id,
              file_path: finding.file_path,
              line_number: finding.line_number,
              secret_type: finding.secret_type,
              severity: finding.severity,
              status: 'open',
            }))
          )
        if (insertFindingsErr) {
          throw new Error(`Failed to save security findings: ${insertFindingsErr.message}`)
        }
      }

      const scanUpdatePayload: Record<string, unknown> = {
        status: result.is_partial ? 'partial' : 'completed',
        completed_at: new Date().toISOString(),
        files_scanned: result.files_scanned,
        findings_count: result.findings.length,
        is_capped: result.is_capped,
        cap_reason: result.cap_reason,
      }

      const { error: updateScanErr } = await supabase
        .from('security_scans')
        .update(scanUpdatePayload)
        .eq('id', scan.id)

      if (updateScanErr) {
        // Fallback if is_capped / cap_reason columns don't exist yet
        const { error: fallbackErr } = await supabase
          .from('security_scans')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
            files_scanned: result.files_scanned,
            findings_count: result.findings.length,
          })
          .eq('id', scan.id)
        if (fallbackErr) {
          throw new Error(`Failed to update scan record: ${fallbackErr.message}`)
        }
      }

      const securityScore = scoreSecurity(result.findings).score

      return NextResponse.json({
        scan_id: scan.id,
        files_scanned: result.files_scanned,
        total_candidate_files: result.total_candidate_files,
        skipped_by_cap: result.skipped_by_cap,
        skipped_by_size: result.skipped_by_size,
        is_capped: result.is_capped,
        is_partial: result.is_partial,
        cap_reason: result.cap_reason,
        findings_count: result.findings.length,
        security_score: securityScore,
        findings: result.findings,
      })
    } catch (scanErr) {
      await supabase
        .from('security_scans')
        .update({ status: 'failed', completed_at: new Date().toISOString() })
        .eq('id', scan.id)
      throw scanErr
    }
  } catch (error) {
    console.error('Security scan failed:', error)
    return NextResponse.json(
      { error: 'Security scan failed' },
      { status: 500 }
    )
  }
}
