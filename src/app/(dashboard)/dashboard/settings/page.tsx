'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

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
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your weekly email digest and account data.
        </p>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Weekly email digest</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Receive a weekly summary of repository health scores and open fix tasks at{' '}
            <span className="font-mono text-foreground">{email || 'your account email'}</span>.
            Every email includes a one-click unsubscribe link.
          </p>
          {!emailConfigured && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Email delivery is not configured on this server (RESEND_API_KEY is unset). Your preference will still be saved.
            </p>
          )}
          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-medium">
              {loading
                ? 'Loading...'
                : digestEnabled
                  ? 'Subscribed to weekly digest'
                  : 'Not subscribed'}
            </span>
            <Button
              size="sm"
              variant={digestEnabled ? 'outline' : 'default'}
              disabled={loading || savingDigest}
              onClick={toggleDigest}
            >
              {savingDigest
                ? 'Saving...'
                : digestEnabled
                  ? 'Turn off'
                  : 'Enable weekly digest'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-sm text-destructive">Delete account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Permanently deletes your DevPulse profile, GitHub App links, all connected repositories, synced metrics, security findings, fix tasks, and shared client reports. This cannot be undone.
          </p>

          {!confirmDelete ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => setConfirmDelete(true)}
            >
              Delete my account and data
            </Button>
          ) : (
            <div className="space-y-3 border-t border-border pt-3">
              <label className="block text-xs text-muted-foreground">
                Type <span className="font-mono font-semibold text-foreground">DELETE</span> to confirm permanent deletion:
              </label>
              <input
                type="text"
                value={deleteText}
                onChange={(e) => setDeleteText(e.target.value)}
                placeholder="DELETE"
                className="w-full max-w-xs text-sm bg-background border border-border rounded-md px-3 py-1.5"
              />
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteText !== 'DELETE' || deleting}
                  onClick={deleteAccount}
                >
                  {deleting ? 'Deleting account...' : 'Permanently delete'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => {
                    setConfirmDelete(false)
                    setDeleteText('')
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
