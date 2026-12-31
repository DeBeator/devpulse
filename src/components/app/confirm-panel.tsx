'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, Check } from 'lucide-react'
import { APP_EASE } from './motion'

interface ConfirmPanelProps {
  triggerLabel: string
  confirmTitle: string
  confirmDescription: string
  confirmActionLabel: string
  busyLabel?: string
  requireTypedText?: string
  onConfirm: () => Promise<void>
  error?: string | null
  busy?: boolean
}

export function ConfirmPanel({
  triggerLabel,
  confirmTitle,
  confirmDescription,
  confirmActionLabel,
  busyLabel = 'Working…',
  requireTypedText,
  onConfirm,
  error = null,
  busy = false,
}: ConfirmPanelProps) {
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')

  const matchesText = Boolean(requireTypedText && typed === requireTypedText)
  const canConfirm = !busy && (!requireTypedText || matchesText)

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!confirming ? (
        <motion.button
          key="trigger"
          type="button"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: APP_EASE }}
          onClick={() => setConfirming(true)}
          className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-status-danger-border text-status-danger bg-background hover:bg-status-danger-bg transition-colors"
        >
          {triggerLabel}
        </motion.button>
      ) : (
        <motion.div
          key="panel"
          initial={{ opacity: 0, y: 6, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.99 }}
          transition={{ duration: 0.2, ease: APP_EASE }}
          className="border border-status-danger-border bg-status-danger-bg p-4 space-y-3 text-xs"
        >
          <div className="space-y-1">
            <p className="font-medium text-status-danger text-sm">{confirmTitle}</p>
            <p className="text-muted-foreground leading-relaxed">
              {confirmDescription}
            </p>
          </div>

          {requireTypedText && (
            <div className="space-y-1.5 pt-1">
              <label
                htmlFor="confirm-panel-input"
                className="block text-xs text-muted-foreground"
              >
                Type{' '}
                <span className="font-mono font-semibold text-foreground">
                  {requireTypedText}
                </span>{' '}
                to confirm:
              </label>
              <div className="relative max-w-xs">
                <input
                  id="confirm-panel-input"
                  type="text"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={requireTypedText}
                  className="w-full min-h-[44px] text-sm bg-card border border-border pl-3 pr-9 py-2 font-mono text-foreground"
                />
                <AnimatePresence>
                  {matchesText && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.16, ease: APP_EASE }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-status-good pointer-events-none"
                      aria-hidden="true"
                    >
                      <Check className="h-4 w-4" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs text-status-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap pt-1">
            <button
              type="button"
              disabled={!canConfirm}
              onClick={onConfirm}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium bg-status-danger text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {busy ? busyLabel : confirmActionLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirming(false)
                setTyped('')
              }}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 text-xs font-medium border border-border bg-card text-foreground hover:bg-accent/70 disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
