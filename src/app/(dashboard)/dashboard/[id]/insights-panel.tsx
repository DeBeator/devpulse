'use client'

import { useState } from 'react'
import { AlertCircle, Lightbulb, RefreshCw } from 'lucide-react'
import { AppStatePanel, SeverityBadge } from '@/components/app/status-badge'
import { SectionMarker } from '@/components/app/section-marker'
import { EmptyState } from '@/components/app/empty-state'

interface Insight {
  id: string
  severity: 'critical' | 'warning' | 'info' | 'good'
  category: string
  title: string
  description: string
  recommendation: string
}

interface InsightsPanelProps {
  repositoryId: string
  initialInsights: Insight[]
}

export default function InsightsPanel({
  repositoryId,
  initialInsights,
}: InsightsPanelProps) {
  const [insights, setInsights] = useState<Insight[]>(initialInsights)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function generateInsights() {
    try {
      setLoading(true)
      setError(null)

      const res = await fetch(`/api/repositories/${repositoryId}/insights`, {
        method: 'POST',
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to generate insights')
      }

      setInsights(data.insights)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate insights')
    } finally {
      setLoading(false)
    }
  }

  const critical = insights.filter((i) => i.severity === 'critical')
  const warnings = insights.filter((i) => i.severity === 'warning')
  const info = insights.filter((i) => i.severity === 'info')
  const good = insights.filter((i) => i.severity === 'good')
  const ordered = [...critical, ...warnings, ...info, ...good]

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <SectionMarker>Maintenance signals</SectionMarker>
          <h2 className="font-serif text-2xl font-light tracking-[-0.015em]">
            Repository insights
          </h2>
          <div className="flex items-center gap-2 flex-wrap text-xs font-mono text-muted-foreground">
            <span>{ordered.length} active</span>
            {critical.length > 0 && (
              <span className="text-status-danger">· {critical.length} critical</span>
            )}
            {warnings.length > 0 && (
              <span className="text-status-warn">
                · {warnings.length} warning{warnings.length > 1 ? 's' : ''}
              </span>
            )}
            {good.length > 0 && (
              <span className="text-status-good">· {good.length} healthy</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={generateInsights}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Generating…' : 'Generate Insights'}
        </button>
      </div>

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not generate insights"
          description={error}
          action={
            <button
              type="button"
              onClick={generateInsights}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {ordered.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
          title="No active insights yet"
          description="Generate insights from your synced commits, pull requests, issues, and releases to surface maintenance recommendations."
          action={
            <button
              type="button"
              onClick={generateInsights}
              disabled={loading}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {loading ? 'Generating…' : 'Generate Insights'}
            </button>
          }
        />
      ) : (
        <ul className="border-t border-b border-border divide-y divide-border bg-card">
          {ordered.map((insight, i) => (
            <li key={insight.id ?? i} className="px-4 py-4 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <SeverityBadge severity={insight.severity} />
                <span className="text-xs font-mono text-muted-foreground">
                  {insight.category.replace('_', ' ')}
                </span>
              </div>
              <p className="text-sm font-medium text-foreground">{insight.title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {insight.description}
              </p>
              <p className="text-xs text-foreground/90 leading-relaxed">
                <span className="font-mono text-[11px] text-muted-foreground">
                  Next step:{' '}
                </span>
                {insight.recommendation}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
