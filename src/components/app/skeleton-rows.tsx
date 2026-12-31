import { Skeleton } from '@/components/ui/skeleton'

export function SkeletonRows({
  rows = 5,
  withHeader = true,
}: {
  rows?: number
  withHeader?: boolean
}) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading content">
      {withHeader && (
        <div className="paper-grain border border-border bg-card/80 p-6 space-y-3">
          <Skeleton className="h-4 w-24 rounded-none skeleton-shimmer" />
          <Skeleton className="h-9 w-56 rounded-none skeleton-shimmer" />
          <Skeleton className="h-4 w-80 max-w-full rounded-none skeleton-shimmer" />
        </div>
      )}
      <div className="border-t border-b border-border divide-y divide-border bg-card">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4">
            <div className="space-y-2 flex-1 min-w-0">
              <Skeleton className="h-4 w-48 max-w-full rounded-none skeleton-shimmer" />
              <Skeleton className="h-3 w-72 max-w-full rounded-none skeleton-shimmer" />
            </div>
            <Skeleton className="h-11 w-24 shrink-0 rounded-none skeleton-shimmer" />
          </div>
        ))}
      </div>
    </div>
  )
}
