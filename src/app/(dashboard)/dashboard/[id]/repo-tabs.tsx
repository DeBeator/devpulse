'use client'

import { useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'

export type RepoTabId =
  | 'fix-list'
  | 'score'
  | 'security'
  | 'insights'
  | 'report'
  | 'assistant'
  | 'settings'

export const VALID_REPO_TABS: readonly RepoTabId[] = [
  'fix-list',
  'score',
  'security',
  'insights',
  'report',
  'assistant',
  'settings',
] as const

export function parseRepoTab(value?: string | null): RepoTabId {
  if (value && (VALID_REPO_TABS as readonly string[]).includes(value)) {
    return value as RepoTabId
  }
  return 'fix-list'
}

interface TabDef {
  id: RepoTabId
  label: string
  count?: number
}

interface RepoTabsProps {
  initialTab: RepoTabId
  counts: {
    openFixes: number
    openFindings: number
    activeInsights: number
    activeReports: number
  }
  panels: Record<RepoTabId, ReactNode>
}

export default function RepoTabs({
  initialTab,
  counts,
  panels,
}: RepoTabsProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const urlTab = searchParams.get('tab')
  const [localTab, setLocalTab] = useState<RepoTabId>(
    urlTab ? parseRepoTab(urlTab) : initialTab
  )

  const activeTab: RepoTabId = urlTab ? parseRepoTab(urlTab) : localTab

  const tabs: TabDef[] = [
    { id: 'fix-list', label: 'Fix list', count: counts.openFixes },
    { id: 'score', label: 'Score' },
    { id: 'security', label: 'Security', count: counts.openFindings },
    { id: 'insights', label: 'Insights', count: counts.activeInsights },
    { id: 'report', label: 'Report', count: counts.activeReports },
    { id: 'assistant', label: 'Assistant' },
    { id: 'settings', label: 'Settings' },
  ]

  function selectTab(tabId: RepoTabId) {
    setLocalTab(tabId)
    const nextParams = new URLSearchParams(searchParams.toString())
    if (tabId === 'fix-list') {
      nextParams.delete('tab')
    } else {
      nextParams.set('tab', tabId)
    }
    const qs = nextParams.toString()
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Repository sections"
        className="flex items-center gap-1 overflow-x-auto border-b border-border -mx-4 px-4 sm:mx-0 sm:px-0"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTab
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`panel-${tab.id}`}
              onClick={() => selectTab(tab.id)}
              className={`relative min-h-[44px] px-3.5 py-2 text-sm whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                active
                  ? 'text-foreground font-medium'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && tab.count > 0 && (
                <span className="text-[11px] font-mono px-1.5 py-0.2 bg-secondary text-muted-foreground tabular-nums">
                  {tab.count}
                </span>
              )}
              {active && (
                <motion.span
                  layoutId="repo-active-tab-bar"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  aria-hidden="true"
                  className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-foreground"
                />
              )}
            </button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          role="tabpanel"
          id={`panel-${activeTab}`}
          aria-labelledby={`tab-${activeTab}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {panels[activeTab]}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
