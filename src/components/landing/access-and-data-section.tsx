import Link from 'next/link'

export default function AccessAndDataSection() {
  return (
    <section className="border-t border-border py-14">
      <div className="max-w-6xl mx-auto px-6">
        <div className="max-w-2xl mb-8">
          <h2 className="text-2xl font-semibold tracking-tight">
            Access and data
          </h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            DevPulse uses a read-only GitHub App with short-lived installation tokens generated on the server. It never asks for write access to your code.
          </p>
        </div>

        <div className="grid md:grid-cols-2 border-t border-b border-border divide-y md:divide-y-0 md:divide-x divide-border">
          <div className="py-6 md:pr-8 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Exact GitHub App permissions</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                <li>
                  <span className="font-mono text-foreground">Metadata</span> — read-only
                </li>
                <li>
                  <span className="font-mono text-foreground">Contents</span> — read-only (README check and secret scanning)
                </li>
                <li>
                  <span className="font-mono text-foreground">Pull requests</span> — read-only
                </li>
                <li>
                  <span className="font-mono text-foreground">Issues</span> — read-only
                </li>
                <li>
                  <span className="font-mono text-foreground">Email addresses</span> — read-only (account sign-in)
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold">Secret scanning with Vaultless</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                Secret scanning is powered by{' '}
                <a
                  href="https://github.com/1FarukDev/Vaultless"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-foreground hover:text-[#2447D8] dark:hover:text-[#7B9BFF]"
                >
                  Vaultless by FarukDev
                </a>
                . Repository files are read in memory during a scan and are not stored. DevPulse saves only the file path, line number, secret type, and severity — never the source line or secret value.
              </p>
            </div>
          </div>

          <div className="py-6 md:pl-8 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">What is stored</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                Repository metadata, commit summaries (SHA, headline, counts, timestamps), pull request and issue metadata, release tags, contributor counts, health scores, fix tasks, and scan finding locations. User OAuth access tokens are not stored.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold">What is sent to Gemini</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                If you use the optional AI assistant on a repository page, DevPulse sends only your question, recent chat turns, repository name/description, health scores, active insights, and aggregate counts (commits, PRs, issues, finding severity totals). Source code and secret values are never sent.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold">How to delete your data</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
                Disconnect any repository from the Repositories page or repository detail page to delete all data for that repo. Delete your entire account and all associated rows from{' '}
                <Link href="/dashboard/settings" className="underline text-foreground">
                  Settings
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
