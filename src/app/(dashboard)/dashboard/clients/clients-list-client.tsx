'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, ArrowRight, Briefcase, Plus } from 'lucide-react'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'
import { AppStatePanel } from '@/components/app/status-badge'

interface ClientSummary {
  id: string
  name: string
  repoCount: number
  repoNames: string[]
  latestReportStatus: string | null
  latestReportPeriod: string | null
}

export default function ClientsListClient({
  initialClients,
}: {
  initialClients: ClientSummary[]
}) {
  const [clients, setClients] = useState<ClientSummary[]>(initialClients)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return

    try {
      setCreating(true)
      setError(null)
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to create client')
      }
      setClients((prev) => [
        {
          id: data.client.id,
          name: data.client.name,
          repoCount: 0,
          repoNames: [],
          latestReportStatus: null,
          latestReportPeriod: null,
        },
        ...prev,
      ])
      setNewName('')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create client')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Create client bar */}
      <section className="border border-border bg-card p-5 space-y-3">
        <SectionMarker>New client</SectionMarker>
        <form
          onSubmit={handleCreate}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Client name (e.g. Northstar Commerce)"
            aria-label="Client name"
            maxLength={80}
            className="flex-1 min-h-[44px] text-sm bg-background border border-border px-3 py-2 text-foreground placeholder:text-muted-foreground"
            disabled={creating}
          />
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {creating ? 'Creating…' : 'Create client'}
          </button>
        </form>
        {error && (
          <AppStatePanel
            tone="danger"
            icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
            title="Could not create client"
            description={error}
          />
        )}
      </section>

      {/* Clients list */}
      <section className="space-y-3">
        <div className="space-y-1.5">
          <SectionMarker>Client workspaces</SectionMarker>
          <h2 className="font-serif text-2xl font-light">
            Clients ({clients.length})
          </h2>
        </div>

        {clients.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
            title="No clients yet"
            description="Group your connected repositories by client to draft, approve, and share frozen monthly maintenance reports."
          />
        ) : (
          <ul className="border-t border-b border-border divide-y divide-border bg-card">
            {clients.map((client) => (
              <li key={client.id}>
                <Link
                  href={`/dashboard/clients/${client.id}`}
                  className="px-4 py-4 min-h-[44px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-accent/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-serif text-xl font-light text-foreground truncate">
                      {client.name}
                    </p>
                    <p className="text-xs font-mono text-muted-foreground truncate">
                      {client.repoCount === 0
                        ? 'No repositories assigned'
                        : `${client.repoCount} ${
                            client.repoCount === 1 ? 'repo' : 'repos'
                          }: ${client.repoNames.slice(0, 3).join(', ')}${
                            client.repoNames.length > 3 ? '…' : ''
                          }`}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {client.latestReportPeriod && client.latestReportStatus && (
                      <span className="text-[11px] font-mono px-2 py-0.5 border border-border bg-secondary/60 text-muted-foreground">
                        {client.latestReportPeriod} · {client.latestReportStatus}
                      </span>
                    )}
                    <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
