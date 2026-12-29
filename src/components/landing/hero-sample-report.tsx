'use client'

import FixList from '@/components/fix-list'
import { DEMO_REPOSITORIES } from '@/lib/demo/sample-data'

export default function HeroSampleReport() {
  const sample = DEMO_REPOSITORIES[0]

  return (
    <div className="border border-border bg-card">
      <div className="px-4 py-3 border-b border-border flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Sample weekly fix list</p>
          <p className="text-sm font-mono font-medium truncate mt-0.5">
            {sample.full_name}
          </p>
        </div>
        <div className="text-right shrink-0">
          <span className="text-2xl font-semibold tabular-nums text-[#A86400] dark:text-[#E5A54B]">
            {sample.overall}
          </span>
          <span className="text-xs text-muted-foreground"> / 100</span>
        </div>
      </div>

      <div className="p-4">
        <p className="text-xs text-muted-foreground mb-3">
          Select a task below to see why it affects the score.
        </p>
        <FixList
          tasks={sample.tasks}
          interactiveSelection
          readOnly
        />
      </div>
    </div>
  )
}
