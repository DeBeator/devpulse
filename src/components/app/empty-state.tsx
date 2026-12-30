import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  tone?: 'neutral' | 'good' | 'warn' | 'danger' | 'info'
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = 'neutral',
}: EmptyStateProps) {
  const borderClass =
    tone === 'good'
      ? 'border-status-good-border'
      : tone === 'warn'
        ? 'border-status-warn-border'
        : tone === 'danger'
          ? 'border-status-danger-border'
          : tone === 'info'
            ? 'border-status-info-border'
            : 'border-border'

  return (
    <div
      className={`paper-grain border bg-card px-6 py-10 sm:py-12 text-center flex flex-col items-center justify-center gap-3 ${borderClass}`}
    >
      {icon && (
        <div className="h-10 w-10 border border-border bg-background flex items-center justify-center">
          {icon}
        </div>
      )}
      <div className="space-y-1.5 max-w-md">
        <h3 className="font-serif text-2xl font-light tracking-[-0.015em] text-foreground">
          {title}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
          {description}
        </p>
      </div>
      {action && <div className="pt-2">{action}</div>}
    </div>
  )
}
