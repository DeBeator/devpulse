import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/app/page-header'
import ClientsListClient from './clients-list-client'

export default async function ClientsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [clientsRes, reposRes, reportsRes] = await Promise.all([
    supabase
      .from('clients')
      .select('id, name, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('repositories')
      .select('id, full_name, client_id')
      .eq('user_id', user.id)
      .eq('access_revoked', false),
    supabase
      .from('monthly_client_reports')
      .select('client_id, period_month, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),
  ])

  const repos = reposRes.data ?? []
  const reports = reportsRes.data ?? []

  const initialClients = (clientsRes.data ?? []).map((client) => {
    const assigned = repos.filter((r) => r.client_id === client.id)
    const latestReport = reports.find((rep) => rep.client_id === client.id)
    return {
      id: client.id,
      name: client.name,
      repoCount: assigned.length,
      repoNames: assigned.map((r) => r.full_name),
      latestReportStatus: latestReport?.status ?? null,
      latestReportPeriod: latestReport?.period_month ?? null,
    }
  })

  return (
    <div className="space-y-8">
      <PageHeader
        marker="Client management"
        title="Clients"
        description="Assign repositories to clients, draft monthly maintenance reports with your note, preview the exact redacted sheet, and approve a frozen snapshot to share."
      />
      <ClientsListClient initialClients={initialClients} />
    </div>
  )
}
