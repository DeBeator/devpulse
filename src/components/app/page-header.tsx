'use client'

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { SectionMarker } from './section-marker'
import { APP_EASE, EditorialRule } from './motion'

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
    <motion.header
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, ease: APP_EASE }}
      className="relative paper-grain border border-border bg-card/80 px-6 py-7 sm:px-8 sm:py-9 space-y-6 overflow-hidden"
    >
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
            <p className="text-sm sm:text-[15px] text-muted-foreground max-w-2xl leading-relaxed">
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
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.08, ease: APP_EASE }}
            className="flex flex-wrap items-center gap-2.5 lg:justify-end shrink-0"
          >
            {actions}
          </motion.div>
        )}
      </div>

      {banner && <div className="space-y-3">{banner}</div>}

      <EditorialRule
        delay={0.14}
        className="absolute bottom-0 left-0 right-0 bg-foreground/15"
      />
    </motion.header>
  )
}
