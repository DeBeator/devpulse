'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'
import FixList from '@/components/fix-list'
import { EDITORIAL_EASE } from './motion-primitives'

export default function HeroWorkspacePreview() {
  const [repoIndex, setRepoIndex] = useState(0)
  const repo = DEMO_REPOSITORIES[repoIndex]

  const scoreTone =
    repo.overall >= 80
      ? 'text-[#117A37] dark:text-[#4CC38A]'
      : repo.overall >= 60
        ? 'text-[#A86400] dark:text-[#E5A54B]'
        : 'text-[#C2362B] dark:text-[#F07067]'

  const delta = repo.overall - repo.previousOverall

  return (
    <motion.div
      initial={{ opacity: 0, y: 28, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.7, ease: EDITORIAL_EASE }}
      className="relative mx-auto max-w-5xl"
    >
      {/* Elevated application frame */}
      <div className="rounded-xl border border-[#2C1E18]/15 dark:border-[#F5ECE2]/15 bg-[#FCF8F3] dark:bg-[#191412] shadow-[0_24px_60px_-24px_rgba(44,30,24,0.28)] overflow-hidden">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 bg-[#FBF4EC] dark:bg-[#1E1815]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E9673B]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#E5D21A]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#117A37]" />
            </div>
            <AnimatePresence mode="wait">
              <motion.span
                key={repo.full_name}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497] truncate"
              >
                devpulse / {repo.full_name}
              </motion.span>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 bg-[#E9D9C9]/70 dark:bg-[#2C231E] text-[#2C1E18] dark:text-[#F5ECE2]">
              Sample workspace
            </span>
            <Link
              href="/demo"
              className="text-xs font-medium text-[#2C1E18] dark:text-[#F5ECE2] underline underline-offset-4 hover:text-[#3D55C9] dark:hover:text-[#7B9BFF]"
            >
              Open full demo →
            </Link>
          </div>
        </div>

        {/* Workspace body: repo rail + interactive fix list */}
        <div className="grid lg:grid-cols-12">
          {/* Left repo switcher rail */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 bg-[#F7EFE6]/70 dark:bg-[#15110F] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                Client repositories ({DEMO_REPOSITORIES.length})
              </p>
              <span className="text-[11px] font-mono text-[#6B574C] dark:text-[#B5A497]">
                Score
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-1.5" role="tablist" aria-label="Sample repositories">
              {DEMO_REPOSITORIES.map((item, idx) => {
                const active = idx === repoIndex
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setRepoIndex(idx)}
                    className="relative w-full text-left px-3 py-2.5 transition-colors"
                  >
                    {active && (
                      <motion.span
                        layoutId="workspace-active-repo"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 border border-[#2C1E18] dark:border-[#F5ECE2] bg-[#FFFDF9] dark:bg-[#221B18]"
                      />
                    )}
                    <div className="relative z-10">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-medium text-[#2C1E18] dark:text-[#F5ECE2] truncate">
                          {item.client}
                        </span>
                        <span className="text-sm font-mono font-semibold tabular-nums text-[#2C1E18] dark:text-[#F5ECE2]">
                          {item.overall}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-[#6B574C] dark:text-[#B5A497] truncate mt-0.5">
                        {item.full_name}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#6B574C] dark:text-[#B5A497]">
                        <span>{item.tasks.length} open fixes</span>
                        <span>·</span>
                        <span>
                          {item.categories.security === null
                            ? 'Not scanned'
                            : `Security ${item.categories.security}`}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Mini category breakdown for selected repo */}
            <div className="pt-3 border-t border-[#2C1E18]/10 dark:border-[#F5ECE2]/10 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#6B574C] dark:text-[#B5A497]">
                  Weekly health score
                </span>
                <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                  {delta >= 0 ? `+${delta}` : delta} vs last week
                </span>
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key={repo.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                  className="space-y-2"
                >
                  <div className="flex items-baseline gap-1.5">
                    <span className={`font-serif text-4xl font-normal tabular-nums ${scoreTone}`}>
                      {repo.overall}
                    </span>
                    <span className="text-xs text-[#6B574C] dark:text-[#B5A497]">/ 100</span>
                  </div>
                  {repo.categories.security === null && (
                    <p className="text-[11px] leading-relaxed text-[#6B574C] dark:text-[#B5A497] bg-[#E9D9C9]/50 dark:bg-[#261E1A] px-2.5 py-2 border-l-2 border-[#E9673B]">
                      No completed Vaultless scan yet. Security shows &ldquo;Not scanned&rdquo; and the other 6 categories are reweighted to 100%.
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Right interactive fix list */}
          <div className="lg:col-span-8 p-4 sm:p-6 bg-[#FFFDF9] dark:bg-[#191412]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 mb-4 border-b border-[#2C1E18]/10 dark:border-[#F5ECE2]/10">
              <div>
                <h2 className="font-serif text-2xl font-normal tracking-tight text-[#2C1E18] dark:text-[#F5ECE2]">
                  This week&apos;s fix list
                </h2>
                <p className="text-xs text-[#6B574C] dark:text-[#B5A497] mt-0.5">
                  Select any task below to inspect why it deducts points from the repository score.
                </p>
              </div>
              <span className="text-xs font-mono text-[#6B574C] dark:text-[#B5A497]">
                {repo.language}
              </span>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={repo.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EDITORIAL_EASE }}
              >
                <FixList
                  tasks={repo.tasks}
                  interactiveSelection
                  readOnly
                />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
