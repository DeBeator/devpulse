'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, AlertTriangle } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { ConfirmPanel } from '@/components/app/confirm-panel'
import { AppStatePanel } from '@/components/app/status-badge'

export default function SettingsPage() {
  const [digestFeatureEnabled, setDigestFeatureEnabled] = useState(false)
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [email, setEmail] = useState('')
  const [emailConfigured, setEmailConfigured] = useState(true)
  const [loading, setLoading] = useState(true)
  const [savingDigest, setSavingDigest] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    fetch('/api/settings/digest')
      .then((res) => res.json())
      .then((data) => {
        setDigestFeatureEnabled(Boolean(data.feature_enabled))
        setDigestEnabled(Boolean(data.weekly_digest_enabled))
        setEmail(data.email ?? '')
        setEmailConfigured(data.email_configured !== false)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function toggleDigest() {
    try {
      setSavingDigest(true)
      setError(null)
      const next = !digestEnabled
      const res = await fetch('/api/settings/digest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to save preference')
      setDigestEnabled(Boolean(data.weekly_digest_enabled))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preference')
    } finally {
      setSavingDigest(false)
    }
  }

  async function deleteAccount() {
    try {
      setDeleting(true)
      setDeleteError(null)
      const res = await fetch('/api/account', { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to delete account')
      router.push('/')
      router.refresh()
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account')
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <PageHeader
        marker="Account"
        title="Settings"
        description="Manage your weekly email digest and account data."
      />

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not save preference"
          description={error}
        />
      )}

      {/* Weekly email digest */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <SectionMarker>Notifications</SectionMarker>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-serif text-2xl font-light">Weekly email digest</h2>
            {!loading && !digestFeatureEnabled && (
              <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono border border-border bg-muted text-muted-foreground">
                Coming soon
              </span>
            )}
          </div>
          {loading || digestFeatureEnabled ? (
            <p className="text-xs text-muted-foreground leading-relaxed">
              Receive a weekly summary of repository health scores and open fix tasks at{' '}
              <span className="font-mono text-foreground">{email || 'your account email'}</span>.
              Every email includes a one-click unsubscribe link.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground leading-relaxed">
              Weekly email summaries of repository health scores and open fix tasks are currently in development and not yet enabled.
            </p>
          )}
        </div>

        {digestFeatureEnabled && !emailConfigured && (
          <div className="border border-status-warn-border bg-status-warn-bg p-3 text-xs text-status-warn flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Email delivery is not configured on this server (RESEND_API_KEY is unset). Your preference is still saved.
            </span>
          </div>
        )}

        {loading ? (
          <div className="pt-3 border-t border-border">
            <span className="text-sm font-medium text-muted-foreground">
              Loading preference…
            </span>
          </div>
        ) : digestFeatureEnabled ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
            <span className="text-sm font-medium">
              {digestEnabled ? 'Subscribed to weekly digest' : 'Not subscribed'}
            </span>
            <button
              type="button"
              disabled={savingDigest}
              onClick={toggleDigest}
              className={`inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium transition-colors disabled:opacity-50 self-start sm:self-auto ${
                digestEnabled
                  ? 'border border-border bg-background text-foreground hover:bg-accent/70'
                  : 'bg-primary text-primary-foreground hover:opacity-90'
              }`}
            >
              {savingDigest
                ? 'Saving…'
                : digestEnabled
                  ? 'Turn off'
                  : 'Enable weekly digest'}
            </button>
          </div>
        ) : (
          <div className="pt-3 border-t border-border">
            <span className="text-sm font-medium text-muted-foreground">
              Coming soon
            </span>
          </div>
        )}
      </section>

      {/* Delete account */}
      <section className="border border-status-danger-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <SectionMarker>Danger zone</SectionMarker>
          <h2 className="font-serif text-2xl font-light text-status-danger">
            Delete account
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Permanently deletes your DevPulse profile, GitHub App links, all connected repositories, synced metrics, security findings, fix tasks, and shared client reports. This cannot be undone.
          </p>
        </div>

        <ConfirmPanel
          triggerLabel="Delete my account and data"
          confirmTitle="Permanently delete your DevPulse account?"
          confirmDescription="All connected repositories, synced metrics, security findings, fix tasks, and shared client links will be removed immediately."
          confirmActionLabel="Permanently delete"
          busyLabel="Deleting account…"
          requireTypedText="DELETE"
          onConfirm={deleteAccount}
          busy={deleting}
          error={deleteError}
        />
      </section>
    </div>
  )
}
