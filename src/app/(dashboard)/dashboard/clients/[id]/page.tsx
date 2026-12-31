import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import type { MonthlyClientReportSnapshot } from '@/lib/reports/monthly-client-report'
import { loadClientMonthlySnapshot } from '@/lib/reports/load-client-monthly-data'
import ClientDetailClient from './client-detail-client'

function getCurrentUtcMonth(): string {
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = String(now.getUTCMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [clientRes, allClientsRes, reposRes, reportsRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, created_at')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('clients')
      .select('id, name')
      .eq('user_id', user.id),
    supabase
      .from('repositories')
      .select('id, full_name, client_id')
      .eq('user_id', user.id)
      .eq('access_revoked', false)
      .order('full_name', { ascending: true }),
    supabase
      .from('monthly_client_reports')
      .select(
        'id, period_month, status, maintainer_note, snapshot_json, token, approved_at, expires_at, revoked_at, created_at'
      )
      .eq('client_id', id)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ])

  const client = clientRes.data
  if (!client) notFound()

  const clientNameMap = new Map(
    (allClientsRes.data ?? []).map((c) => [c.id, c.name])
  )
  const allRepos = (reposRes.data ?? []).map((r) => ({
    id: r.id,
    full_name: r.full_name,
    client_id: r.client_id,
    otherClientName:
      r.client_id && r.client_id !== client.id
        ? clientNameMap.get(r.client_id) ?? null
        : null,
  }))

  const initialReports = (reportsRes.data ?? []) as Array<{
    id: string
    period_month: string
    status: 'draft' | 'approved' | 'revoked'
    maintainer_note: string
    snapshot_json: MonthlyClientReportSnapshot | null
    token: string | null
    approved_at: string | null
    expires_at: string | null
    revoked_at: string | null
    created_at: string
  }>

  const activeDraft = initialReports.find((r) => r.status === 'draft')
  const initialPeriod = activeDraft?.period_month ?? getCurrentUtcMonth()

  // Use the draft's saved preview snapshot when present; only load fresh data
  // when there is no saved draft snapshot yet.
  let initialPreview: MonthlyClientReportSnapshot | null =
    activeDraft?.snapshot_json ?? null
  let initialPreviewError: string | null = null

  if (!initialPreview) {
    try {
      const serviceClient = createServiceClient()
      initialPreview = await loadClientMonthlySnapshot(serviceClient, {
        userId: user.id,
        clientId: client.id,
        clientName: client.name,
        periodMonth: initialPeriod,
        maintainerNote: activeDraft?.maintainer_note ?? '',
      })
    } catch (err) {
      initialPreviewError =
        err instanceof Error ? err.message : 'Failed to load monthly report data'
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        marker="Client"
        title={client.name}
        description="Assign repositories, draft monthly maintenance reports with your note, preview the exact sheet, and approve the previewed snapshot to share."
        backLink={
          <Link
            href="/dashboard/clients"
            className="inline-flex items-center gap-1.5 min-h-[44px] -my-2 text-xs font-mono text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All clients
          </Link>
        }
      />

      <ClientDetailClient
        client={{ id: client.id, name: client.name }}
        allRepos={allRepos}
        initialReports={initialReports}
        initialPeriod={initialPeriod}
        initialPreview={initialPreview}
        initialPreviewError={initialPreviewError}
      />
    </div>
  )
}
