'use client'

import { useTheme } from 'next-themes'
import { useSyncExternalStore } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Sun, Moon } from 'lucide-react'
import { APP_EASE } from '@/components/app/motion'

const emptySubscribe = () => () => {}

export default function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  if (!mounted) {
    return <div className="h-11 w-11" aria-hidden="true" />
  }

  const isDark = resolvedTheme === 'dark'

  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.94 }}
      transition={{ duration: 0.15, ease: APP_EASE }}
      className="h-11 w-11 inline-flex items-center justify-center text-foreground hover:bg-accent/70 transition-colors overflow-hidden"
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ opacity: 0, rotate: -75, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: 75, scale: 0.7 }}
            transition={{ duration: 0.2, ease: APP_EASE }}
            className="inline-flex items-center justify-center"
          >
            <Sun className="h-4 w-4" aria-hidden="true" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ opacity: 0, rotate: 75, scale: 0.7 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={{ opacity: 0, rotate: -75, scale: 0.7 }}
            transition={{ duration: 0.2, ease: APP_EASE }}
            className="inline-flex items-center justify-center"
          >
            <Moon className="h-4 w-4" aria-hidden="true" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}
