import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import ClientReportView from '@/components/client-report-view'
import HeroSampleReport from '@/components/landing/hero-sample-report'
import WeeklyLoopSection from '@/components/landing/weekly-loop'
import ScoreWeightsSection from '@/components/landing/score-weights-section'
import AccessAndDataSection from '@/components/landing/access-and-data-section'
import FaqSection from '@/components/landing/faq-section'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'

export default function LandingPage() {
  const sampleReport = DEMO_REPOSITORIES[0].report

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-background">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <Link href="/" className="font-semibold text-base tracking-tight">
            DevPulse
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link
              href="/demo"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Demo
            </Link>
            <ThemeToggle />
            <Link
              href="/login"
              className="px-3.5 py-1.5 font-medium bg-[#2447D8] text-white hover:bg-[#1D3AB5] transition-colors"
            >
              Connect GitHub
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="py-12 md:py-16">
          <div className="max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-6">
              <h1 className="text-4xl md:text-5xl font-semibold tracking-tight leading-[1.08]">
                Know what to fix in every client repo.
              </h1>
              <p className="text-base text-muted-foreground leading-relaxed">
                DevPulse turns GitHub activity and secret scans into a clear weekly fix list for each client repository, plus a redacted report you can send to the client.
              </p>
              <div className="flex items-center gap-3 flex-wrap pt-1">
                <Link
                  href="/login"
                  className="px-5 py-2.5 text-sm font-medium bg-[#2447D8] text-white hover:bg-[#1D3AB5] transition-colors"
                >
                  Connect GitHub
                </Link>
                <Link
                  href="/demo"
                  className="px-5 py-2.5 text-sm font-medium border border-border text-foreground hover:bg-muted transition-colors"
                >
                  See the demo
                </Link>
              </div>
              <p className="text-xs text-muted-foreground">
                Read-only GitHub App. No source code stored.
              </p>
            </div>

            <div className="lg:col-span-7">
              <HeroSampleReport />
            </div>
          </div>
        </section>

        {/* 2. The weekly loop */}
        <WeeklyLoopSection />

        {/* 3. A sample client report */}
        <section className="border-t border-border py-14">
          <div className="max-w-6xl mx-auto px-6 space-y-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight">
                A report you can send straight to the client
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Share an expiring, revocable link showing the repository score, 5-week trend, completed work, and open maintenance items without exposing secrets or internal commit details.
              </p>
            </div>
            <ClientReportView report={sampleReport} isSample />
          </div>
        </section>

        {/* 4. What the score measures */}
        <ScoreWeightsSection />

        {/* 5. Access and data */}
        <AccessAndDataSection />

        {/* 6. FAQ */}
        <FaqSection />

        {/* Final CTA */}
        <section className="border-t border-border py-16">
          <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl font-semibold tracking-tight">
                Check your client repositories in minutes.
              </h2>
              <p className="text-sm text-muted-foreground">
                Try the interactive demo first or connect your GitHub account with the read-only App.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Link
                href="/login"
                className="px-5 py-2.5 text-sm font-medium bg-[#2447D8] text-white hover:bg-[#1D3AB5] transition-colors"
              >
                Connect GitHub
              </Link>
              <Link
                href="/demo"
                className="px-5 py-2.5 text-sm font-medium border border-border text-foreground hover:bg-muted transition-colors"
              >
                See the demo
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="font-medium text-foreground">DevPulse</span>
            <Link href="/demo" className="hover:text-foreground">
              Demo
            </Link>
            <Link href="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms
            </Link>
          </div>
          <span>
            Secret scanning by{' '}
            <a
              href="https://github.com/1FarukDev/Vaultless"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-foreground"
            >
              Vaultless
            </a>{' '}
            by FarukDev
          </span>
        </div>
      </footer>
    </div>
  )
}
