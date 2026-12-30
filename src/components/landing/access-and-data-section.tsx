'use client'

import Link from 'next/link'
import { EditorialReveal, OffsetPrintCard } from './motion-primitives'

export default function AccessAndDataSection() {
  return (
    <section
      id="security"
      className="bg-[#FFF4E8] dark:bg-[#171210] paper-grain py-20 md:py-24 border-t border-[#2C1E18]/12 dark:border-[#F5ECE2]/12"
    >
      <div className="max-w-6xl mx-auto px-6">
        <EditorialReveal className="max-w-2xl mb-12">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#E9D9C9]/80 dark:bg-[#261E1A] border-l-2 border-[#E9673B] text-xs font-mono text-[#2C1E18] dark:text-[#F5ECE2] mb-4">
            Access &amp; data boundaries
          </div>
          <h2 className="font-serif text-4xl sm:text-5xl font-light tracking-[-0.025em] leading-[1.06] text-[#2C1E18] dark:text-[#F5ECE2]">
            Strict read-only access. Nothing hidden in the fine print.
          </h2>
        </EditorialReveal>

        {/* Tactile offset-shadow editorial cards */}
        <div className="grid md:grid-cols-3 gap-8 pl-2.5 md:pl-0">
          <OffsetPrintCard accentColor="#E9673B" delay={0}>
            <div className="space-y-3">
              <span className="text-xs font-mono text-[#B5421B] dark:text-[#F39675]">
                01 · GitHub App
              </span>
              <h3 className="font-serif text-2xl font-normal text-[#2C1E18] dark:text-[#F5ECE2]">
                Read-only scopes only
              </h3>
              <p className="text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                DevPulse requests <code className="font-mono text-xs text-[#2C1E18] dark:text-[#F5ECE2]">Metadata</code>,{' '}
                <code className="font-mono text-xs text-[#2C1E18] dark:text-[#F5ECE2]">Contents</code>,{' '}
                <code className="font-mono text-xs text-[#2C1E18] dark:text-[#F5ECE2]">Pull requests</code>,{' '}
                <code className="font-mono text-xs text-[#2C1E18] dark:text-[#F5ECE2]">Issues</code>, and{' '}
                <code className="font-mono text-xs text-[#2C1E18] dark:text-[#F5ECE2]">Email addresses</code> (all read-only).
              </p>
            </div>
            <p className="text-xs text-[#6B574C] dark:text-[#B5A497] pt-3 border-t border-[#2C1E18]/10 dark:border-[#F5ECE2]/10">
              Short-lived installation tokens are minted on the server. User OAuth access tokens are not stored.
            </p>
          </OffsetPrintCard>

          <OffsetPrintCard accentColor="#E5D21A" delay={0.1}>
            <div className="space-y-3">
              <span className="text-xs font-mono text-[#7C6700] dark:text-[#E5D21A]">
                02 · Vaultless &amp; Gemini
              </span>
              <h3 className="font-serif text-2xl font-normal text-[#2C1E18] dark:text-[#F5ECE2]">
                Files scanned in memory
              </h3>
              <p className="text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                Secret scanning uses{' '}
                <a
                  href="https://github.com/1FarukDev/Vaultless"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-[#2C1E18] dark:text-[#F5ECE2] hover:text-[#3D55C9] dark:hover:text-[#7B9BFF]"
                >
                  Vaultless by FarukDev
                </a>
                . Files are read in memory and never saved. Only file path, line number, secret type, and severity are stored.
              </p>
            </div>
            <p className="text-xs text-[#6B574C] dark:text-[#B5A497] pt-3 border-t border-[#2C1E18]/10 dark:border-[#F5ECE2]/10">
              The optional Gemini assistant receives only scores, active insights, and aggregate counts — never source code or secret values.
            </p>
          </OffsetPrintCard>

          <OffsetPrintCard accentColor="#117A37" delay={0.2}>
            <div className="space-y-3">
              <span className="text-xs font-mono text-[#117A37] dark:text-[#4CC38A]">
                03 · Deletion control
              </span>
              <h3 className="font-serif text-2xl font-normal text-[#2C1E18] dark:text-[#F5ECE2]">
                Remove data anytime
              </h3>
              <p className="text-sm text-[#5E4B41] dark:text-[#B5A497] leading-relaxed">
                Disconnect any repository from the Repositories page or repo detail page to permanently delete all synced rows, findings, tasks, and shared links for that repo.
              </p>
            </div>
            <p className="text-xs text-[#6B574C] dark:text-[#B5A497] pt-3 border-t border-[#2C1E18]/10 dark:border-[#F5ECE2]/10">
              Delete your entire account from{' '}
              <Link
                href="/dashboard/settings"
                className="underline text-[#2C1E18] dark:text-[#F5ECE2]"
              >
                Settings
              </Link>
              , or review{' '}
              <Link
                href="/privacy"
                className="underline text-[#2C1E18] dark:text-[#F5ECE2]"
              >
                Privacy
              </Link>
              .
            </p>
          </OffsetPrintCard>
        </div>
      </div>
    </section>
  )
}
