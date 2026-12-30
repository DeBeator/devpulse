import type { ReactNode } from 'react'
import { SectionMarker } from './section-marker'

interface PageHeaderProps {
  marker?: string
  title: string
  description?: string
  meta?: ReactNode
  badge?: ReactNode
  actions?: ReactNode
  backLink?: ReactNode
  banner?: ReactNode
}

export function PageHeader({
  marker,
  title,
  description,
  meta,
  badge,
  actions,
  backLink,
  banner,
}: PageHeaderProps) {
  return (
    <header className="paper-grain border border-border bg-card/80 px-5 py-6 sm:px-6 sm:py-7 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="min-w-0 space-y-2">
          {backLink && <div>{backLink}</div>}
          {marker && <SectionMarker>{marker}</SectionMarker>}
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-serif text-3xl sm:text-4xl font-light tracking-[-0.025em] leading-[1.08] text-foreground break-words">
              {title}
            </h1>
            {badge}
          </div>
          {description && (
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              {description}
            </p>
          )}
          {meta && (
            <div className="flex items-center gap-3 flex-wrap text-xs font-mono text-muted-foreground pt-0.5">
              {meta}
            </div>
          )}
        </div>

        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end shrink-0">
            {actions}
          </div>
        )}
      </div>

      {banner && <div className="space-y-3">{banner}</div>}
    </header>
  )
}
