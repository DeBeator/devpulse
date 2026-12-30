'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, AlertTriangle } from 'lucide-react'
import { AppStatePanel } from '@/components/app/status-badge'

export default function SettingsPage() {
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [email, setEmail] = useState('')
  const [emailConfigured, setEmailConfigured] = useState(true)
  const [loading, setLoading] = useState(true)
  const [savingDigest, setSavingDigest] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteText, setDeleteText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    fetch('/api/settings/digest')
      .then((res) => res.json())
      .then((data) => {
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
    if (deleteText !== 'DELETE') return
    try {
      setDeleting(true)
      setError(null)
      const res = await fetch('/api/account', { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to delete account')
      router.push('/')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete account')
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div className="pb-5 border-b border-border">
        <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em]">
          Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your weekly email digest and account data.
        </p>
      </div>

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not save change"
          description={error}
        />
      )}

      {/* Weekly email digest */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-normal">Weekly email digest</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Receive a weekly summary of repository health scores and open fix tasks at{' '}
            <span className="font-mono text-foreground">{email || 'your account email'}</span>.
            Every email includes a one-click unsubscribe link.
          </p>
        </div>

        {!emailConfigured && (
          <div className="border border-status-warn-border bg-status-warn-bg p-3 text-xs text-status-warn flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Email delivery is not configured on this server (RESEND_API_KEY is unset). Your preference is still saved.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border">
          <span className="text-sm font-medium">
            {loading
              ? 'Loading preference…'
              : digestEnabled
                ? 'Subscribed to weekly digest'
                : 'Not subscribed'}
          </span>
          <button
            type="button"
            disabled={loading || savingDigest}
            onClick={toggleDigest}
            className={`px-3.5 py-2 text-xs font-medium transition-colors disabled:opacity-50 self-start sm:self-auto ${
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
      </section>

      {/* Delete account */}
      <section className="border border-status-danger-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-normal text-status-danger">
            Delete account
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Permanently deletes your DevPulse profile, GitHub App links, all connected repositories, synced metrics, security findings, fix tasks, and shared client reports. This cannot be undone.
          </p>
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="px-3.5 py-2 text-xs font-medium border border-status-danger-border text-status-danger bg-background hover:bg-status-danger-bg transition-colors"
          >
            Delete my account and data
          </button>
        ) : (
          <div className="space-y-3 border-t border-border pt-4">
            <label
              htmlFor="delete-confirm"
              className="block text-xs text-muted-foreground"
            >
              Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm permanent deletion:
            </label>
            <input
              id="delete-confirm"
              type="text"
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="DELETE"
              className="w-full max-w-xs text-sm bg-background border border-border px-3 py-1.5 font-mono"
            />
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={deleteText !== 'DELETE' || deleting}
                onClick={deleteAccount}
                className="px-3.5 py-2 text-xs font-medium bg-status-danger text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {deleting ? 'Deleting account…' : 'Permanently delete'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmDelete(false)
                  setDeleteText('')
                }}
                className="px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
