import type { Metadata } from 'next'
import Link from 'next/link'
import ThemeToggle from '@/components/theme-toggle'
import DemoClient from './demo-client'

export const metadata: Metadata = {
  title: 'Interactive Demo — DevPulse',
  description:
    'Explore a sample DevPulse maintenance dashboard and client report across three client repositories.',
}

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="font-semibold text-sm tracking-tight">
              DevPulse
            </Link>
            <span className="text-xs text-muted-foreground">Demo</span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/login"
              className="px-3 py-1.5 text-sm font-medium bg-[#2447D8] text-white hover:bg-[#1D3AB5] transition-colors"
            >
              Connect GitHub
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-10 space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">
            Client repository maintenance demo
          </h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
            Switch between three sample client repositories to see the weekly fix list, score breakdown, and redacted client report.
          </p>
        </div>

        <DemoClient />
      </main>
    </div>
  )
}
