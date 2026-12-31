import type { Metadata } from 'next'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Operational terms for using DevPulse with client repositories.',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[44px] text-foreground"
          >
            <DevPulseLogoMark className="h-4 w-4" />
            <span className="font-serif text-xl font-medium tracking-tight">
              DevPulse
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/privacy"
              className="inline-flex items-center min-h-[44px] px-2 text-xs font-mono text-muted-foreground hover:text-foreground"
            >
              Privacy
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-sm leading-relaxed">
        <PageHeader
          marker="Draft for legal review"
          title="Terms of Service"
          description="These draft terms summarize the operational boundaries of DevPulse as built."
        />

        <div className="border-t border-b border-border divide-y divide-border bg-card">
          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>01 · Repository authorization</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Authorized repositories only
            </h2>
            <p className="text-muted-foreground">
              You may only install the DevPulse GitHub App and connect repositories you own or are authorized by your client or organization to monitor. DevPulse re-verifies your GitHub repository access periodically and cuts off repository data and shared report access if your permission is revoked.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>02 · Maintenance &amp; scan output</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Informational output and Vaultless scans
            </h2>
            <p className="text-muted-foreground">
              Health scores, weekly fix tasks, AI summaries, and Vaultless secret scans are engineering maintenance aids. Secret scans may be capped by file count or file size; DevPulse flags partial scans explicitly and never clears existing open findings after a partial or failed scan. No automated scanner guarantees detection of every vulnerability or exposed credential.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>03 · Client reports &amp; maintainer notes</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Approved snapshots and sharing responsibility
            </h2>
            <p className="text-muted-foreground">
              You are responsible for the content of any maintainer note you add to a monthly client report and for whom you share generated report URLs with. Approved monthly reports freeze a snapshot at approval time so shared links do not change silently, except that repositories whose GitHub access is revoked are automatically removed. You may revoke any active link immediately.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>04 · Acceptable use</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Rate limits and security boundaries
            </h2>
            <p className="text-muted-foreground">
              Do not attempt to bypass authentication, row-level security, AI assistant rate limits, input length limits, or GitHub API quotas. We may throttle or suspend abusive traffic.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>05 · Termination</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Uninstalling and account deletion
            </h2>
            <p className="text-muted-foreground">
              You may uninstall the GitHub App on GitHub, disconnect individual repositories, delete clients, or delete your entire DevPulse account at any time from{' '}
              <Link href="/dashboard/settings" className="underline text-foreground">
                Settings
              </Link>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
