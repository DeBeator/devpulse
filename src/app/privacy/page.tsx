import type { Metadata } from 'next'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import { DevPulseLogoMark } from '@/components/landing/hero-illustrations'
import { PageHeader } from '@/components/app/page-header'
import { SectionMarker } from '@/components/app/section-marker'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'Exact data DevPulse reads, stores, shares, and deletes based on the current codebase.',
}

export default function PrivacyPage() {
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
              href="/terms"
              className="inline-flex items-center min-h-[44px] px-2 text-xs font-mono text-muted-foreground hover:text-foreground"
            >
              Terms
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-sm leading-relaxed">
        <PageHeader
          marker="Draft for legal review"
          title="Privacy Policy"
          description="This policy describes the exact data DevPulse reads, stores, sends to third-party services, shares in client reports, and deletes based on the current application code."
        />

        <div className="border-t border-b border-border divide-y divide-border bg-card">
          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>01 · Account &amp; preferences</SectionMarker>
            <h2 className="font-serif text-xl font-light">Account data</h2>
            <p className="text-muted-foreground">
              When you sign in with GitHub via Supabase Auth, DevPulse stores your user ID, email address, display name, avatar URL, weekly email digest preference, default client report link expiry, optional business name and uploaded logo (PNG, JPEG, or WebP up to 200KB), first-run checklist dismissal timestamp, numeric GitHub user ID, and GitHub username. DevPulse does not store GitHub OAuth access or refresh tokens in the database; they are kept only in encrypted, <code className="font-mono text-xs">HttpOnly</code> session cookies bound to your user ID and cleared on sign-out.
            </p>
            <p className="text-muted-foreground">
              On your private Profile page, DevPulse also fetches your last 12 months of GitHub contribution activity (total contributions, commits, pull requests, reviews, issues, and daily counts) on demand via GitHub&apos;s GraphQL API using your user token. This activity is cached briefly in server memory (up to 5 minutes) for your account only, is never stored in the database, and is never included in client reports.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>02 · GitHub App &amp; synced metadata</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Read-only GitHub App permissions and stored repository data
            </h2>
            <p className="text-muted-foreground">
              DevPulse uses a read-only GitHub App requesting Metadata, Contents, Pull requests, Issues, and Email addresses (all read-only). Short-lived installation tokens are minted on the server during syncs, scans, and access checks and are not persisted. For connected repositories, DevPulse stores:
            </p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>
                <strong className="text-foreground font-medium">Repositories &amp; installations:</strong>{' '}
                GitHub repository ID, name, description, visibility, default branch, primary language, star/fork/open-issue counts, README presence, installation ID, sync status/errors, and client assignment.
              </li>
              <li>
                <strong className="text-foreground font-medium">Commits:</strong>{' '}
                commit SHA, commit messages, author names, author email addresses, line addition/deletion and changed-file counts, and commit timestamps.
              </li>
              <li>
                <strong className="text-foreground font-medium">Pull requests &amp; issues:</strong>{' '}
                GitHub ID, number, title, state, draft/merged status, author GitHub username, labels, review and review-comment counts, diff counts, and open/merge/close timestamps.
              </li>
              <li>
                <strong className="text-foreground font-medium">Releases &amp; contributors:</strong>{' '}
                release tag names, titles, prerelease/draft flags, publish timestamps, and contributor GitHub usernames, numeric GitHub IDs, avatar URLs, and contribution counts.
              </li>
              <li>
                <strong className="text-foreground font-medium">Maintenance records:</strong>{' '}
                health scores and score factors, active/resolved insights, weekly fix tasks and completion timestamps, sync job queue records, webhook delivery IDs, and AI assistant request timestamps for rate limiting.
              </li>
            </ul>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>03 · Vaultless secret scanning</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              In-memory secret scanning
            </h2>
            <p className="text-muted-foreground">
              Secret scanning is powered by{' '}
              <a
                href="https://github.com/1FarukDev/Vaultless"
                target="_blank"
                rel="noopener noreferrer"
                className="underline text-foreground hover:text-status-info"
              >
                Vaultless by FarukDev
              </a>
              . During a scan, eligible text files under 200KB are fetched from GitHub and scanned in memory, then discarded. Source code files are never stored. DevPulse saves only the file path, line number, secret type, severity, and scan coverage status — source lines and secret values are never stored or returned.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>04 · Clients &amp; shareable reports</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Clients and frozen report snapshots
            </h2>
            <p className="text-muted-foreground">
              You may create client records (client name and repository assignments), draft monthly reports with an optional maintainer note, and approve reports to freeze a redacted snapshot. Both single-repository links (<code className="font-mono text-xs">/report/[token]</code>) and monthly client links (<code className="font-mono text-xs">/report/client/[token]</code>) use unguessable 32-byte tokens, expire automatically, can be revoked immediately, and include <code className="font-mono text-xs">noindex, nofollow</code> metadata. Shared reports and snapshots exclude secret values, file paths of security findings, commit messages, and contributor email addresses. If your GitHub access to a repository is revoked, that repository is cut off from single-repo links and automatically stripped from monthly snapshots.
            </p>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>05 · Third-party processors</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              What is sent to third parties
            </h2>
            <ul className="list-disc pl-5 space-y-1.5 text-muted-foreground">
              <li>
                <strong className="text-foreground font-medium">Supabase:</strong>{' '}
                authentication and PostgreSQL storage with row-level security on every table.
              </li>
              <li>
                <strong className="text-foreground font-medium">Vercel:</strong>{' '}
                application hosting and serverless function execution.
              </li>
              <li>
                <strong className="text-foreground font-medium">Google Gemini (optional):</strong>{' '}
                only when you send a prompt in the repository AI assistant. DevPulse sends your prompt, recent chat turns, repository name/description, health scores, active insights, and aggregate counts. Source code and secret values are never sent.
              </li>
              <li>
                <strong className="text-foreground font-medium">Resend (in development, disabled by default):</strong>{' '}
                weekly email digests are off by default unless explicitly enabled on the server and opted into by you. When enabled, DevPulse sends your account email address and weekly repository summary, and every digest includes a one-click unsubscribe link.
              </li>
            </ul>
          </section>

          <section className="p-5 sm:p-6 space-y-2">
            <SectionMarker>06 · Deletion</SectionMarker>
            <h2 className="font-serif text-xl font-light">
              Deleting clients, repositories, or your account
            </h2>
            <p className="text-muted-foreground">
              Deleting a client removes the client and its monthly report drafts/links while keeping your connected repositories intact. Disconnecting a repository immediately deletes all synced metrics, scores, findings, fix tasks, and share links for that repository. Deleting your account in{' '}
              <Link href="/dashboard/profile" className="underline text-foreground">
                Profile
              </Link>{' '}
              permanently deletes your profile, clients, repositories, reports, and all associated rows.
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
