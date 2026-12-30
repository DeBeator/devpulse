'use client'

import type { ReactNode } from 'react'
import { motion, MotionConfig } from 'framer-motion'

export const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const

export function LandingMotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}

export function EditorialReveal({
  children,
  delay = 0,
  y = 20,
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
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.55, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function HeroStampPop({
  children,
  delay = 0.2,
  rotate = -4,
}: {
  children: ReactNode
  delay?: number
  rotate?: number
}) {
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.65, rotate: rotate * 2 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      whileHover={{ scale: 1.12, rotate }}
      transition={{
        type: 'spring',
        stiffness: 360,
        damping: 20,
        delay,
      }}
      className="inline-flex items-center cursor-default"
    >
      {children}
    </motion.span>
  )
}

export function HeroFadeUp({
  children,
  delay = 0,
  y = 18,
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
      transition={{ duration: 0.6, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function FloatingArrowWrap({ children }: { children: ReactNode }) {
  return (
    <motion.span
      animate={{ y: [0, 4, 0] }}
      transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      className="inline-flex"
    >
      {children}
    </motion.span>
  )
}

export function TerminalLogStream({
  lines,
}: {
  lines: Array<{ text: string; className: string }>
}) {
  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.3 }}
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.11, delayChildren: 0.1 },
        },
      }}
      className="font-mono text-xs space-y-2.5 leading-relaxed"
    >
      {lines.map((line) => (
        <motion.p
          key={line.text}
          variants={{
            hidden: { opacity: 0, x: -8 },
            visible: {
              opacity: 1,
              x: 0,
              transition: { duration: 0.35, ease: EDITORIAL_EASE },
            },
          }}
          className={line.className}
        >
          {line.text}
        </motion.p>
      ))}
    </motion.div>
  )
}

export function OffsetPrintCard({
  accentColor,
  delay = 0,
  children,
}: {
  accentColor: string
  delay?: number
  children: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.55, delay, ease: EDITORIAL_EASE }}
      className="relative group"
    >
      <div
        aria-hidden="true"
        style={{ backgroundColor: accentColor }}
        className="absolute inset-0 -left-2.5 top-2.5 transition-transform duration-300 ease-out group-hover:-translate-x-1 group-hover:translate-y-1"
      />
      <motion.div
        whileHover={{ x: 3, y: -3 }}
        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
        className="relative h-full bg-[#FFFDF9] dark:bg-[#1E1815] border border-[#2C1E18]/15 dark:border-[#F5ECE2]/15 p-6 flex flex-col justify-between gap-5"
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

export function InteractiveHoverLift({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <motion.div
      whileHover={{ y: -3, rotate: -1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className={className}
    >
      {children}
    </motion.div>
  )
}
