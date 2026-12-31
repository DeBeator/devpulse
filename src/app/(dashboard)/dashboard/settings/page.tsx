'use client'

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type FormEvent,
} from 'react'
import { useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ExternalLink,
  LogOut,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'
import { ConfirmPanel } from '@/components/app/confirm-panel'
import { AppStatePanel } from '@/components/app/status-badge'
import { getSafeLogoDataUrl } from '@/lib/branding/logo'

interface InstallationSummary {
  installation_id: number
  account_login: string | null
  account_type: string | null
  suspended: boolean
}

interface AccountResponse {
  profile: {
    email: string
    full_name: string | null
    avatar_url: string | null
    github_username: string | null
    github_id: number | null
  }
  github: {
    installations: InstallationSummary[]
    manage_url: string
    install_url: string | null
  }
  preferences: {
    default_report_expiry_days: number
    business_name: string | null
    business_logo_data_url: string | null
  }
  digest: {
    feature_enabled: boolean
    weekly_digest_enabled: boolean
    email_configured: boolean
  }
}

const EXPIRY_PRESETS = [7, 14, 30, 60, 90]

export default function SettingsPage() {
  const [account, setAccount] = useState<AccountResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Preferences & branding state
  const [expiryDays, setExpiryDays] = useState<number>(14)
  const [businessName, setBusinessName] = useState('')
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null)
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsSaved, setPrefsSaved] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Digest state (only interactive when ENABLE_EMAIL_DIGEST === "true")
  const [digestEnabled, setDigestEnabled] = useState(false)
  const [savingDigest, setSavingDigest] = useState(false)

  // Delete account state
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  )
  const router = useRouter()

  useEffect(() => {
    fetch('/api/settings/account')
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Failed to load settings')
        return data as AccountResponse
      })
      .then((data) => {
        setAccount(data)
        setExpiryDays(data.preferences.default_report_expiry_days ?? 14)
        setBusinessName(data.preferences.business_name ?? '')
        setLogoDataUrl(data.preferences.business_logo_data_url ?? null)
        setDigestEnabled(Boolean(data.digest.weekly_digest_enabled))
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load settings')
      })
      .finally(() => setLoading(false))
  }, [])

  async function savePreferences(e: FormEvent) {
    e.preventDefault()
    try {
      setSavingPrefs(true)
      setPrefsSaved(false)
      setError(null)
      const res = await fetch('/api/settings/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          default_report_expiry_days: expiryDays,
          business_name: businessName.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to save preferences')
      setExpiryDays(data.preferences.default_report_expiry_days)
      setBusinessName(data.preferences.business_name ?? '')
      setPrefsSaved(true)
      setTimeout(() => setPrefsSaved(false), 2500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save preferences')
    } finally {
      setSavingPrefs(false)
    }
  }

  async function handleLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setLogoError(null)

    const allowed = ['image/png', 'image/jpeg', 'image/webp']
    if (!allowed.includes(file.type)) {
      setLogoError('Only PNG, JPEG, and WebP images are supported (no SVG).')
      e.target.value = ''
      return
    }
    if (file.size > 200 * 1024) {
      setLogoError('Logo must be 200KB or smaller.')
      e.target.value = ''
      return
    }

    try {
      setUploadingLogo(true)
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/settings/branding/logo', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to upload logo')
      setLogoDataUrl(data.business_logo_data_url)
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to upload logo')
    } finally {
      setUploadingLogo(false)
      e.target.value = ''
    }
  }

  async function removeLogo() {
    try {
      setUploadingLogo(true)
      setLogoError(null)
      const res = await fetch('/api/settings/branding/logo', {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to remove logo')
      setLogoDataUrl(null)
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Failed to remove logo')
    } finally {
      setUploadingLogo(false)
    }
  }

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
      setDeleteError(
        err instanceof Error ? err.message : 'Failed to delete account'
      )
      setDeleting(false)
    }
  }

  const profile = account?.profile
  const initials = profile?.full_name
    ? profile.full_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : profile?.email?.[0]?.toUpperCase() ?? 'U'

  const digestFeatureEnabled = Boolean(account?.digest.feature_enabled)
  const emailConfigured = account?.digest.email_configured !== false

  return (
    <div className="space-y-8 max-w-2xl">
      <PageHeader
        marker="Account"
        title="Settings"
        description="Your profile, GitHub App access, appearance, client report defaults, and account controls."
      />

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Settings error"
          description={error}
        />
      )}

      {/* 1. Profile (read-only) */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <SectionMarker>Profile</SectionMarker>
          <h2 className="font-serif text-2xl font-light">Account identity</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Synced from your GitHub sign-in and managed read-only by DevPulse.
          </p>
        </div>

        {loading ? (
          <p className="text-xs font-mono text-muted-foreground">Loading profile…</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5">
              <Avatar className="h-12 w-12 border border-border rounded-none shrink-0">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="font-mono text-sm bg-accent text-foreground rounded-none">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground truncate">
                  {profile?.full_name || profile?.github_username || 'Signed-in developer'}
                </p>
                <p className="text-xs font-mono text-muted-foreground truncate">
                  {profile?.email || 'No email on file'}
                </p>
              </div>
            </div>

            <dl className="border-t border-b border-border divide-y divide-border text-xs">
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="font-mono text-muted-foreground">Email</dt>
                <dd className="font-mono text-foreground break-all text-right">
                  {profile?.email || '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="font-mono text-muted-foreground">GitHub username</dt>
                <dd className="font-mono text-foreground text-right">
                  {profile?.github_username ? `@${profile.github_username}` : '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-baseline justify-between gap-4">
                <dt className="font-mono text-muted-foreground">GitHub user ID</dt>
                <dd className="font-mono text-foreground text-right">
                  {profile?.github_id ?? '—'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </section>

      {/* 2. GitHub access */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <SectionMarker>Repository access</SectionMarker>
          <h2 className="font-serif text-2xl font-light">GitHub access</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            DevPulse uses a read-only GitHub App (Metadata, Contents, Pull requests, Issues). Choose which repositories DevPulse can see on GitHub.
          </p>
        </div>

        {!loading && account && (
          <div className="space-y-3">
            {account.github.installations.length > 0 ? (
              <ul className="border-t border-b border-border divide-y divide-border text-xs">
                {account.github.installations.map((inst) => (
                  <li
                    key={inst.installation_id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-foreground">
                        {inst.account_login ?? `Installation #${inst.installation_id}`}
                      </span>
                      {inst.account_type && (
                        <span className="ml-2 text-muted-foreground">
                          ({inst.account_type})
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-mono text-[11px] ${
                        inst.suspended ? 'text-status-warn' : 'text-status-good'
                      }`}
                    >
                      {inst.suspended ? 'Suspended' : 'Active'}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                No GitHub App installation linked yet.
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={account.github.manage_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors"
              >
                Manage GitHub App access
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}
      </section>

      {/* 3. Appearance */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <SectionMarker>Interface</SectionMarker>
          <h2 className="font-serif text-2xl font-light">Appearance</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Choose how DevPulse looks on this device.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Theme">
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Monitor },
          ].map(({ id, label, icon: Icon }) => {
            const active = mounted && theme === id
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(id)}
                className={`min-h-[44px] px-3 py-2 text-xs font-medium border inline-flex items-center justify-center gap-2 transition-colors ${
                  active
                    ? 'border-foreground bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-accent/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            )
          })}
        </div>
      </section>

      {/* 4. Client report defaults & branding */}
      <section className="border border-border bg-card p-5 sm:p-6 space-y-5">
        <div className="space-y-1.5">
          <SectionMarker>Client reports</SectionMarker>
          <h2 className="font-serif text-2xl font-light">
            Report expiry &amp; branding
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Set the default expiration for new client report links and display your business name and logo on shared reports.
          </p>
        </div>

        <form onSubmit={savePreferences} className="space-y-5">
          {/* Report link expiry */}
          <div className="space-y-2">
            <label
              htmlFor="report-expiry-days"
              className="block text-xs font-mono text-muted-foreground"
            >
              Default report link expiry (days, 1–90)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {EXPIRY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExpiryDays(preset)}
                  className={`min-h-[40px] px-3 text-xs font-mono border transition-colors ${
                    expiryDays === preset
                      ? 'border-foreground bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-accent/70'
                  }`}
                >
                  {preset}d
                </button>
              ))}
              <input
                id="report-expiry-days"
                type="number"
                min={1}
                max={90}
                value={expiryDays}
                onChange={(e) => setExpiryDays(Number(e.target.value))}
                className="w-20 min-h-[40px] px-2.5 text-xs font-mono border border-input bg-background text-foreground"
              />
            </div>
          </div>

          {/* Business name */}
          <div className="space-y-2">
            <label
              htmlFor="business-name"
              className="block text-xs font-mono text-muted-foreground"
            >
              Business or studio name (optional)
            </label>
            <input
              id="business-name"
              type="text"
              maxLength={100}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Northstar Web Studio"
              className="w-full min-h-[44px] px-3 text-sm border border-input bg-background text-foreground placeholder:text-muted-foreground"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={loading || savingPrefs}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {savingPrefs ? 'Saving…' : 'Save report defaults'}
            </button>
            {prefsSaved && (
              <span className="inline-flex items-center gap-1 text-xs font-mono text-status-good">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved
              </span>
            )}
          </div>
        </form>

        {/* Business logo */}
        <div className="pt-4 border-t border-border space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-mono text-muted-foreground">
              Business logo (PNG, JPEG, or WebP · max 200KB)
            </p>
            <p className="text-xs text-muted-foreground">
              Displayed at the top of single-repository and monthly client reports.
            </p>
          </div>

          {logoError && (
            <div className="border border-status-danger-border bg-status-danger-bg p-3 text-xs text-status-danger">
              {logoError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4">
            {getSafeLogoDataUrl(logoDataUrl) ? (
              <div className="border border-border bg-background p-2 flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getSafeLogoDataUrl(logoDataUrl) ?? undefined}
                  alt="Business logo preview"
                  className="h-10 w-auto max-w-[160px] object-contain"
                />
              </div>
            ) : (
              <div className="h-14 px-4 border border-dashed border-border bg-background/60 flex items-center text-xs font-mono text-muted-foreground">
                No logo uploaded
              </div>
            )}

            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoChange}
                className="sr-only"
                aria-label="Upload business logo"
              />
              <button
                type="button"
                disabled={uploadingLogo}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {uploadingLogo
                  ? 'Uploading…'
                  : logoDataUrl
                    ? 'Replace logo'
                    : 'Upload logo'}
              </button>

              {logoDataUrl && (
                <button
                  type="button"
                  disabled={uploadingLogo}
                  onClick={removeLogo}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-status-danger-border text-status-danger bg-background hover:bg-status-danger-bg disabled:opacity-50 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5. Weekly email digest (feature-flagged) */}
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
              <span className="font-mono text-foreground">
                {profile?.email || 'your account email'}
              </span>
              . Every email includes a one-click unsubscribe link.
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

      {/* 6. Sign out */}
      <section className="border border-border bg-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <SectionMarker>Session</SectionMarker>
          <h2 className="font-serif text-xl font-light">Sign out</h2>
          <p className="text-xs text-muted-foreground">
            End your current DevPulse session on this browser.
          </p>
        </div>
        <form action="/auth/signout" method="POST">
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </form>
      </section>

      {/* 7. Delete account */}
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
