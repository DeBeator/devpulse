'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
} from 'framer-motion'

export const APP_EASE = [0.22, 1, 0.36, 1] as const
export const APP_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
}

export function AppSection({
  children,
  delay = 0,
  y = 12,
  className = '',
}: {
  children: ReactNode
  delay?: number
  y?: number
  className?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.38, delay, ease: APP_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  children,
  className = '',
  delay = 0.04,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: 0.045,
            delayChildren: delay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerItem({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.32, ease: APP_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function AnimatedNumber({
  value,
  duration = 0.65,
}: {
  value: number
  duration?: number
}) {
  const prefersReducedMotion = useReducedMotion()
  const motionVal = useMotionValue(prefersReducedMotion ? value : 0)
  const [display, setDisplay] = useState(() =>
    prefersReducedMotion ? value : 0
  )

  useEffect(() => {
    if (prefersReducedMotion) {
      motionVal.set(value)
      return
    }
    const controls = animate(motionVal, value, {
      duration,
      ease: APP_EASE,
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    })
    return () => controls.stop()
  }, [value, duration, motionVal, prefersReducedMotion])

  return <>{prefersReducedMotion ? value : display}</>
}

export function EditorialRule({
  className = '',
  delay = 0.12,
}: {
  className?: string
  delay?: number
}) {
  return (
    <motion.div
      aria-hidden="true"
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ duration: 0.5, delay, ease: APP_EASE }}
      className={`origin-left h-px bg-foreground/20 ${className}`}
    />
  )
}
