import type { SupabaseClient } from '@supabase/supabase-js'

export interface InsertedFindingForAlert {
  id: string
  file_path: string
  line_number: number | null
  secret_type: string
  severity: string
}

export function findingFingerprint(f: {
  file_path: string
  line_number: number | null
  secret_type: string
}): string {
  return `${f.file_path}:${f.line_number ?? 0}:${f.secret_type}`
}

/**
 * Build in-app alert rows for newly discovered critical security findings.
 * Never includes secret values or source code lines.
 */
export function buildCriticalFindingAlerts(input: {
  userId: string
  repositoryId: string
  repoFullName: string
  insertedFindings: InsertedFindingForAlert[]
  previouslyOpenFingerprints: Set<string>
}) {
  const rows: Array<{
    user_id: string
    repository_id: string
    finding_id: string
    severity: 'critical'
    title: string
    body: string
  }> = []

  const seen = new Set<string>()
  for (const finding of input.insertedFindings) {
    if (finding.severity !== 'critical') continue
    const fp = findingFingerprint(finding)
    if (input.previouslyOpenFingerprints.has(fp) || seen.has(fp)) continue
    seen.add(fp)

    const location = finding.line_number
      ? `${finding.file_path}:${finding.line_number}`
      : finding.file_path
    const label = finding.secret_type.replace(/_/g, ' ')

    rows.push({
      user_id: input.userId,
      repository_id: input.repositoryId,
      finding_id: finding.id,
      severity: 'critical',
      title: `New critical finding in ${input.repoFullName}`,
      body: `Vaultless flagged a potential ${label} at ${location}. Rotate the credential and remove it from the repository.`,
    })
  }

  return rows
}

/**
 * Persist in-app alerts for newly discovered critical findings via the service client.
 */
export async function createCriticalFindingAlerts(
  supabase: SupabaseClient,
  input: {
    userId: string
    repositoryId: string
    repoFullName: string
    insertedFindings: InsertedFindingForAlert[]
    previouslyOpenFingerprints: Set<string>
  }
): Promise<number> {
  const rows = buildCriticalFindingAlerts(input)
  if (rows.length === 0) return 0

  const { error } = await supabase
    .from('alerts')
    .upsert(rows, { onConflict: 'user_id,finding_id', ignoreDuplicates: true })

  if (error) {
    console.error('Failed to insert critical finding alerts:', error.message)
    return 0
  }

  return rows.length
}
