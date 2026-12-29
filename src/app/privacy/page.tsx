import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy Policy (Draft)',
  description: 'How DevPulse collects, processes, stores, and deletes repository and account data.',
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-3xl mx-auto px-6 h-14 flex items-center justify-between">
          <Link href="/" className="font-semibold text-sm">
            DevPulse
          </Link>
          <Link href="/terms" className="text-xs text-muted-foreground hover:text-foreground">
            Terms
          </Link>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12 space-y-8 text-sm leading-relaxed">
        <div className="space-y-2 border-b border-border pb-6">
          <p className="text-xs text-[#A86400] dark:text-[#E5A54B] font-medium">
            Draft for legal review
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">Privacy Policy</h1>
          <p className="text-muted-foreground">
            This document describes the exact data DevPulse reads, stores, shares, and deletes based on the current application code.
          </p>
        </div>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">1. Account data</h2>
          <p className="text-muted-foreground">
            When you sign in with GitHub via Supabase Auth, DevPulse stores your user ID, email address, display name, avatar URL, GitHub numeric user ID, and GitHub username. DevPulse does not store long-lived GitHub OAuth repository tokens.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">2. GitHub App permissions and repository metadata</h2>
          <p className="text-muted-foreground">
            Repository access uses a read-only GitHub App with Metadata, Contents, Pull requests, and Issues (read-only) permissions. Short-lived installation tokens are minted on the server per sync or scan and are not persisted to the database. DevPulse stores repository metadata, commit headlines/SHAs/stats/timestamps, pull request and issue metadata, release tags, contributor counts, health scores, insights, and fix tasks.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">3. Secret scanning (Vaultless)</h2>
          <p className="text-muted-foreground">
            During a security scan powered by Vaultless by FarukDev, eligible text files under 200KB are fetched from GitHub and scanned in memory. Source files are not saved. Only the file path, line number, secret type, and severity are stored — source lines and secret values are never stored or returned.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">4. Third-party processors</h2>
          <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
            <li>Supabase: authentication and PostgreSQL storage with row-level security.</li>
            <li>Google Gemini (optional): if you send a message in the AI assistant, DevPulse sends your prompt, recent chat turns, repository name/description, health scores, active insights, and aggregate counts. Source code and secret values are never sent.</li>
            <li>Resend (optional): if you opt into the weekly email digest, DevPulse sends your email address and weekly repository summary to Resend. Every email includes a one-click unsubscribe link.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">5. Shareable client reports</h2>
          <p className="text-muted-foreground">
            Client report links are opt-in, use unguessable tokens, expire automatically, can be revoked at any time, and are served with noindex metadata. They exclude secret values, file paths of findings, commit messages, and contributor email addresses.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold">6. Deletion</h2>
          <p className="text-muted-foreground">
            You can disconnect any repository to immediately delete all stored data for that repository, or delete your entire account and all associated records from Settings.
          </p>
        </section>
      </main>
    </div>
  )
}
