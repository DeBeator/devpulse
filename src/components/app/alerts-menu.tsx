'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Check, CheckCheck, ShieldAlert } from 'lucide-react'
import { formatUtcDateTime } from '@/lib/utils'
import { APP_EASE, APP_SPRING } from './motion'

interface AlertItem {
  id: string
  repository_id: string
  finding_id: string | null
  severity: 'critical' | 'high'
  title: string
  body: string
  read_at: string | null
  created_at: string
}

export function AlertsMenu() {
  const [open, setOpen] = useState(false)
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const panelId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  async function loadAlerts() {
    try {
      setLoading(true)
      const res = await fetch('/api/alerts')
      if (!res.ok) return
      const data = await res.json()
      setAlerts(data.alerts ?? [])
      setUnreadCount(Number(data.unread_count) || 0)
    } catch {
      // ignore network blips
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetch('/api/alerts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return
        setAlerts(data.alerts ?? [])
        setUnreadCount(Number(data.unread_count) || 0)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!open) return

    function onPointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  async function markRead(alertId: string) {
    try {
      setBusyId(alertId)
      const res = await fetch(`/api/alerts/${alertId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      })
      if (!res.ok) return
      const now = new Date().toISOString()
      setAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, read_at: now } : a))
      )
      setUnreadCount((c) => Math.max(0, c - 1))
    } finally {
      setBusyId(null)
    }
  }

  async function markAllRead() {
    try {
      setBusyId('all')
      const res = await fetch('/api/alerts/read-all', { method: 'POST' })
      if (!res.ok) return
      const now = new Date().toISOString()
      setAlerts((prev) => prev.map((a) => ({ ...a, read_at: a.read_at ?? now })))
      setUnreadCount(0)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={
          unreadCount > 0
            ? `Security alerts (${unreadCount} unread)`
            : 'Security alerts'
        }
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) loadAlerts()
        }}
        className={`relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center border transition-colors hover:bg-accent/70 hover:border-border focus-visible:bg-accent/70 focus-visible:border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          open ? 'bg-accent/70 border-border' : 'border-transparent'
        }`}
      >
        <Bell className="h-4 w-4 text-foreground" aria-hidden="true" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={APP_SPRING}
              className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 bg-status-danger text-white text-[10px] font-mono font-medium inline-flex items-center justify-center leading-none"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="Critical security alerts"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: APP_EASE }}
            className="absolute top-full right-0 mt-1.5 z-50 w-[min(92vw,24rem)] origin-top-right border border-border bg-popover text-popover-foreground shadow-sm"
          >
          <div className="px-3.5 py-2.5 border-b border-border flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-medium text-foreground">
              Critical finding alerts
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busyId === 'all'}
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-status-info hover:underline disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border">
            {loading && alerts.length === 0 ? (
              <p className="px-4 py-6 text-xs font-mono text-muted-foreground text-center">
                Loading alerts…
              </p>
            ) : alerts.length === 0 ? (
              <div className="px-4 py-6 text-center space-y-1">
                <p className="text-xs font-medium text-foreground">
                  No critical alerts
                </p>
                <p className="text-[11px] text-muted-foreground">
                  New critical findings from Vaultless scans will appear here.
                </p>
              </div>
            ) : (
              alerts.map((alert) => {
                const isUnread = !alert.read_at
                return (
                  <div
                    key={alert.id}
                    className={`px-3.5 py-3 space-y-1.5 text-xs ${
                      isUnread ? 'bg-status-danger-bg/40' : 'bg-popover'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ShieldAlert
                          className="h-3.5 w-3.5 text-status-danger shrink-0"
                          aria-hidden="true"
                        />
                        <span className="font-medium text-foreground truncate">
                          {alert.title}
                        </span>
                      </div>
                      {isUnread && (
                        <button
                          type="button"
                          disabled={busyId === alert.id}
                          onClick={() => markRead(alert.id)}
                          aria-label="Mark alert as read"
                          className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground hover:text-foreground shrink-0 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" aria-hidden="true" />
                          Read
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      {alert.body}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {formatUtcDateTime(alert.created_at)}
                      </span>
                      <Link
                        href={`/dashboard/${alert.repository_id}?tab=security`}
                        onClick={() => {
                          if (isUnread) markRead(alert.id)
                          setOpen(false)
                        }}
                        className="text-[11px] font-medium text-status-info hover:underline"
                      >
                        Inspect finding →
                      </Link>
                    </div>
                  </div>
                )
              })
            )}
          </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
