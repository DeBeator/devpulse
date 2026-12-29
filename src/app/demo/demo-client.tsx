'use client'

import { useState } from 'react'
import Link from 'next/link'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'
import type { FixTaskItem } from '@/lib/tasks/builder'
import FixList from '@/components/fix-list'
import ClientReportView from '@/components/client-report-view'

export default function DemoClient() {
  const [selectedRepoId, setSelectedRepoId] = useState(DEMO_REPOSITORIES[0].id)
  const [tasksByRepo, setTasksByRepo] = useState<Record<string, FixTaskItem[]>>(
    () =>
      Object.fromEntries(
        DEMO_REPOSITORIES.map((repo) => [repo.id, repo.tasks])
      )
  )
  const [tab, setTab] = useState<'fix-list' | 'client-report'>('fix-list')

  const repo =
    DEMO_REPOSITORIES.find((r) => r.id === selectedRepoId) ?? DEMO_REPOSITORIES[0]
  const tasks = tasksByRepo[repo.id] ?? []
  const openCount = tasks.filter((t) => t.status === 'open').length

  function handleUpdateStatus(
    task: FixTaskItem,
    nextStatus: 'done' | 'dismissed' | 'open'
  ) {
    setTasksByRepo((prev) => ({
      ...prev,
      [repo.id]: (prev[repo.id] ?? []).map((item) =>
        item.task_key === task.task_key ? { ...item, status: nextStatus } : item
      ),
    }))
  }

  return (
    <div className="space-y-8">
      {/* Sample banner */}
      <div className="border-l-2 border-[#A86400] dark:border-[#E5A54B] bg-muted/40 px-4 py-3 text-sm flex items-center justify-between gap-4 flex-wrap">
        <p className="text-foreground">
          <span className="font-semibold">Sample data.</span> Explore how DevPulse tracks three client repositories. No account required, no database writes, and no AI calls.
        </p>
        <Link
          href="/login"
          className="text-sm font-medium text-[#2447D8] dark:text-[#7B9BFF] hover:underline shrink-0"
        >
          Connect GitHub
        </Link>
      </div>

      {/* Repo switcher */}
      <div className="grid sm:grid-cols-3 border-t border-b border-border divide-y sm:divide-y-0 sm:divide-x divide-border">
        {DEMO_REPOSITORIES.map((item) => {
          const active = item.id === repo.id
          const itemOpen = (tasksByRepo[item.id] ?? []).filter(
            (t) => t.status === 'open'
          ).length
          const scoreColor =
            item.overall >= 80
              ? 'text-[#1D7A4C] dark:text-[#4CC38A]'
              : item.overall >= 60
                ? 'text-[#A86400] dark:text-[#E5A54B]'
                : 'text-[#C2362B] dark:text-[#F07067]'

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedRepoId(item.id)}
              className={`text-left p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2447D8] ${
                active ? 'bg-muted/70' : 'hover:bg-muted/30'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-muted-foreground">{item.client}</span>
                <span className={`text-xl font-semibold tabular-nums ${scoreColor}`}>
                  {item.overall}
                </span>
              </div>
              <p className="text-sm font-mono font-medium mt-1 truncate">
                {item.full_name}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {itemOpen} open task{itemOpen === 1 ? '' : 's'}
                {item.categories.security === null ? ' · Security not scanned' : ''}
              </p>
            </button>
          )
        })}
      </div>

      {/* Selected repo detail */}
      <div className="space-y-6">
        <div className="flex items-baseline justify-between gap-4 flex-wrap border-b border-border pb-4">
          <div>
            <h2 className="text-xl font-semibold font-mono">{repo.full_name}</h2>
            <p className="text-sm text-muted-foreground mt-1">{repo.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('fix-list')}
              className={`px-3 py-1.5 text-sm border transition-colors ${
                tab === 'fix-list'
                  ? 'border-foreground bg-foreground text-background font-medium'
                  : 'border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              Weekly fix list ({openCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('client-report')}
              className={`px-3 py-1.5 text-sm border transition-colors ${
                tab === 'client-report'
                  ? 'border-foreground bg-foreground text-background font-medium'
                  : 'border-border text-muted-foreground hover:text-foreground'
              }`}
            >
              Client report preview
            </button>
          </div>
        </div>

        {tab === 'fix-list' ? (
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-3">
              <div className="border-b border-border pb-3">
                <p className="text-xs text-muted-foreground">Health score</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-4xl font-semibold tabular-nums">
                    {repo.overall}
                  </span>
                  <span className="text-sm text-muted-foreground">/ 100</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Previous week: {repo.previousOverall}
                </p>
              </div>

              <div className="space-y-2 text-sm">
                {[
                  { label: 'Activity (20%)', value: repo.categories.activity },
                  { label: 'Pull Requests (20%)', value: repo.categories.pull_requests },
                  { label: 'Security (20%)', value: repo.categories.security },
                  { label: 'Issues (15%)', value: repo.categories.issues },
                  { label: 'Releases (10%)', value: repo.categories.releases },
                  { label: 'Contributors (10%)', value: repo.categories.contributors },
                  { label: 'Documentation (5%)', value: repo.categories.documentation },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-baseline justify-between border-b border-border/50 pb-1.5"
                  >
                    <span className="text-muted-foreground text-xs">{row.label}</span>
                    <span className="font-medium tabular-nums text-xs">
                      {row.value === null ? 'Not scanned' : row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8 space-y-3">
              <p className="text-xs text-muted-foreground">
                Tasks are ordered by severity. Mark items done or dismiss them locally to test the workflow.
              </p>
              <FixList tasks={tasks} onUpdateStatus={handleUpdateStatus} />
            </div>
          </div>
        ) : (
          <ClientReportView report={repo.report} isSample />
        )}
      </div>
    </div>
  )
}
