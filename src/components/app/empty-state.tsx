'use client'

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { APP_EASE, APP_SPRING } from './motion'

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
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: APP_EASE }}
      className={`paper-grain border bg-card px-6 py-10 sm:py-12 text-center flex flex-col items-center justify-center gap-3 ${borderClass}`}
    >
      {icon && (
        <motion.div
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...APP_SPRING, delay: 0.08 }}
          className="h-10 w-10 border border-border bg-background flex items-center justify-center"
        >
          {icon}
        </motion.div>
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
    </motion.div>
  )
}
