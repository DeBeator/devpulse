'use client'

import {
  useCallback,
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
  Calendar,
  Check,
  ExternalLink,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { SectionMarker } from '@/components/app/section-marker'
import { ConfirmPanel } from '@/components/app/confirm-panel'
import { AppStatePanel } from '@/components/app/status-badge'
import { ContributionGraph } from '@/components/app/contribution-graph'
import { getSafeLogoDataUrl } from '@/lib/branding/logo'
import { formatUtcDate } from '@/lib/utils'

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
    created_at: string | null
    github_login: string | null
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

export default function ProfilePage() {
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

  const loadAccount = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const res = await fetch('/api/settings/account', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? 'Failed to load profile')
      const typed = data as AccountResponse
      setAccount(typed)
      setExpiryDays(typed.preferences.default_report_expiry_days ?? 14)
      setBusinessName(typed.preferences.business_name ?? '')
      setLogoDataUrl(typed.preferences.business_logo_data_url ?? null)
      setDigestEnabled(Boolean(typed.digest.weekly_digest_enabled))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/settings/account', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error ?? 'Failed to load profile')
        return data as AccountResponse
      })
      .then((typed) => {
        if (!active) return
        setAccount(typed)
        setExpiryDays(typed.preferences.default_report_expiry_days ?? 14)
        setBusinessName(typed.preferences.business_name ?? '')
        setLogoDataUrl(typed.preferences.business_logo_data_url ?? null)
        setDigestEnabled(Boolean(typed.digest.weekly_digest_enabled))
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Failed to load profile')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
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
  const displayName =
    profile?.full_name ||
    (profile?.github_login ? `@${profile.github_login}` : null) ||
    profile?.email ||
    'Your profile'

  const initials = profile?.full_name
    ? profile.full_name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : profile?.github_login?.[0]?.toUpperCase() ??
      profile?.email?.[0]?.toUpperCase() ??
      'U'

  const githubProfileUrl = profile?.github_login
    ? `https://github.com/${encodeURIComponent(profile.github_login)}`
    : null

  const safeLogoUrl = getSafeLogoDataUrl(logoDataUrl)
  const digestFeatureEnabled = Boolean(account?.digest.feature_enabled)
  const emailConfigured = account?.digest.email_configured !== false

  return (
    <div className="space-y-8 sm:space-y-10 max-w-5xl">
      {/* 1. Person-first Profile Header (no separate title card) */}
      <section
        aria-label="Profile header"
        className="paper-grain border border-border bg-card p-5 sm:p-7"
      >
        {loading && !account ? (
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 bg-secondary/60 border border-border animate-pulse motion-reduce:animate-none shrink-0" />
            <div className="space-y-2 flex-1 max-w-sm">
              <div className="h-7 bg-secondary/60 animate-pulse motion-reduce:animate-none" />
              <div className="h-4 w-2/3 bg-secondary/60 animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 min-w-0">
              <Avatar className="h-20 w-20 border border-border rounded-none shrink-0">
                <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                <AvatarFallback className="font-mono text-xl bg-accent text-foreground rounded-none">
                  {initials}
                </AvatarFallback>
              </Avatar>

              <div className="min-w-0 space-y-2">
                <div className="space-y-0.5">
                  <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.02em] text-foreground break-words">
                    {displayName}
                  </h1>
                  {profile?.github_login && (
                    <p className="text-sm font-mono text-muted-foreground">
                      @{profile.github_login}
                      {profile.github_id ? (
                        <span className="ml-2 text-xs text-muted-foreground/80">
                          · ID {profile.github_id}
                        </span>
                      ) : null}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-mono text-muted-foreground">
                  {profile?.email && (
                    <span className="inline-flex items-center gap-1.5 break-all">
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {profile.email}
                    </span>
                  )}
                  {profile?.created_at && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Joined {formatUtcDate(profile.created_at)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {githubProfileUrl && (
                <a
                  href={githubProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors"
                >
                  GitHub profile
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
              <form action="/auth/signout" method="POST">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs font-medium border border-border bg-background text-foreground hover:bg-accent/70 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {error && (
        <AppStatePanel
          tone="danger"
          icon={<AlertCircle className="h-4 w-4 text-status-danger" aria-hidden="true" />}
          title="Could not load profile"
          description={error}
          action={
            <button
              type="button"
              onClick={loadAccount}
              className="min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card hover:bg-accent/70 transition-colors"
            >
              Retry
            </button>
          }
        />
      )}

      {/* 2. GitHub Activity (12-month contribution graph + breakdown) */}
      <ContributionGraph />

      {/* 3. Two-column desktop layout, single column on phones */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left column: GitHub access + Report branding & expiry */}
        <div className="lg:col-span-7 space-y-6">
          {/* GitHub access */}
          <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
            <div className="space-y-1.5">
              <SectionMarker>Repository access</SectionMarker>
              <h2 className="font-serif text-2xl font-light">GitHub access</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                DevPulse uses a read-only GitHub App (Metadata, Contents, Pull requests, Issues). Choose which repositories DevPulse can access on GitHub.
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

          {/* Report branding & expiry */}
          <section className="border border-border bg-card p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5">
              <SectionMarker>Client reports</SectionMarker>
              <h2 className="font-serif text-2xl font-light">
                Report branding &amp; expiry
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Set the default expiration for new client report links and display your business name and logo on shared reports.
              </p>
            </div>

            <form onSubmit={savePreferences} className="space-y-5">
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

            {/* Business logo — relative wrapper bounds the sr-only file input */}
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
                {safeLogoUrl ? (
                  <div className="border border-border bg-background p-2 flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={safeLogoUrl}
                      alt="Business logo preview"
                      className="h-10 w-auto max-w-[160px] object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-14 px-4 border border-dashed border-border bg-background/60 flex items-center text-xs font-mono text-muted-foreground">
                    No logo uploaded
                  </div>
                )}

                <div className="relative overflow-hidden flex items-center gap-2 flex-wrap">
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
                      : safeLogoUrl
                        ? 'Replace logo'
                        : 'Upload logo'}
                  </button>

                  {safeLogoUrl && (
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
        </div>

        {/* Right column: Appearance + Weekly digest + Account deletion last */}
        <div className="lg:col-span-5 space-y-6">
          {/* Appearance */}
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

          {/* Weekly email digest (feature-flagged) */}
          <section className="border border-border bg-card p-5 sm:p-6 space-y-4">
            <div className="space-y-1.5">
              <SectionMarker>Notifications</SectionMarker>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="font-serif text-2xl font-light">
                  Weekly email digest
                </h2>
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

          {/* Account deletion (last) */}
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
      </div>
    </div>
  )
}
