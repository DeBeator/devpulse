'use client'

import { getScoreMeta } from './status-badge'
import { AnimatedNumber } from './motion'

interface ScoreNumeralProps {
  score: number | null | undefined
  size?: 'sm' | 'md' | 'lg'
  showDenominator?: boolean
  showLabel?: boolean
  className?: string
}

export function ScoreNumeral({
  score,
  size = 'md',
  showDenominator = false,
  showLabel = true,
  className = '',
}: ScoreNumeralProps) {
  const meta = getScoreMeta(score)
  const numeralSize =
    size === 'lg'
      ? 'text-4xl sm:text-5xl'
      : size === 'sm'
        ? 'text-2xl'
        : 'text-3xl'

  return (
    <div className={`inline-flex items-baseline gap-2 ${className}`}>
      <span
        className={`font-serif font-light tabular-nums leading-none ${numeralSize} ${meta.textClass}`}
      >
        {score !== null && score !== undefined ? (
          <AnimatedNumber value={score} />
        ) : (
          '—'
        )}
      </span>
      {showDenominator && score !== null && score !== undefined && (
        <span className="text-xs font-mono text-muted-foreground">/ 100</span>
      )}
      {showLabel && (
        <span className={`text-[11px] font-mono ${meta.textClass}`}>
          {meta.label}
        </span>
      )}
    </div>
  )
}
