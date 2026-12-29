import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Terms of Service (Draft)',
  description: 'Draft terms of service for using DevPulse.',
}

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="font-semibold text-sm">
            DevPulse
          </Link>
          <Link href="/privacy" className="text-xs text-muted-foreground hover:text-foreground">
            Privacy
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 space-y-8 text-sm leading-relaxed">
        <div className="space-y-2 border-b border-border pb-6">
          <p className="text-xs text-[#A86400] dark:text-[#E5A54B] font-medium">
            Draft for legal review
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Terms of Service</h1>
          <p className="text-muted-foreground">
            These draft terms summarize the operational boundaries of DevPulse as built.
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">1. Authorization to connect repositories</h2>
          <p className="text-muted-foreground">
            You may only install the DevPulse GitHub App on repositories you own or are authorized by your client or organization to monitor.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">2. Informational output and security scans</h2>
          <p className="text-muted-foreground">
            Health scores, weekly fix tasks, AI summaries, and Vaultless secret scans are provided as engineering maintenance aids. Secret scans may be capped by file count or file size; DevPulse clearly marks partial scans, and no automated scanner guarantees detection of every vulnerability or credential.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">3. Client report links</h2>
          <p className="text-muted-foreground">
            You are responsible for whom you share generated client report URLs with. You can revoke any active link immediately from the repository page.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">4. Acceptable use and rate limits</h2>
          <p className="text-muted-foreground">
            Do not attempt to bypass authentication, row-level security, AI rate limits, or GitHub API quotas. We may throttle or suspend abusive traffic.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">5. Termination</h2>
          <p className="text-muted-foreground">
            You may uninstall the GitHub App and delete your DevPulse account at any time from Settings.
          </p>
        </section>
      </main>
    </div>
  )
}
