import type { ReactNode } from 'react'

export function SectionMarker({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono text-foreground bg-secondary/80 border-l-2 border-status-accent ${className}`}
    >
      {children}
    </span>
  )
}
