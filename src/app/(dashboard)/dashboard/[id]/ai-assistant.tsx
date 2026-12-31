'use client'

import { useState, useRef, useEffect } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Send, Bot, User, AlertCircle } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { SectionMarker } from '@/components/app/section-marker'
import { APP_EASE } from '@/components/app/motion'

interface Message {
  role: 'user' | 'assistant'
  content: string
}

const SUGGESTED_QUESTIONS = [
  'Summarize this repository health',
  'What should I fix first?',
  'Why is my score low?',
  'Draft a short client update',
]

const THINKING_PHASES = [
  'Reading repository context',
  'Reviewing health scores & insights',
  'Weighing open PRs & issues',
  'Drafting response',
]

function AssistantSparkMark({ active }: { active: boolean }) {
  const prefersReducedMotion = useReducedMotion()

  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="h-4 w-4 text-status-accent shrink-0"
      animate={
        active && !prefersReducedMotion
          ? {
              rotate: [0, 90, 180, 270, 360],
              scale: [1, 1.12, 0.96, 1.08, 1],
            }
          : { rotate: 0, scale: 1 }
      }
      transition={
        active && !prefersReducedMotion
          ? {
              rotate: { duration: 6, repeat: Infinity, ease: 'linear' },
              scale: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' },
            }
          : { duration: 0.2 }
      }
    >
      <path
        d="M12 2.5V21.5M2.5 12H21.5M5.28 5.28L18.72 18.72M18.72 5.28L5.28 18.72"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </motion.svg>
  )
}

function AssistantThinkingState() {
  const [phaseIndex, setPhaseIndex] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt)
    }, 100)

    const phaseTimer = window.setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % THINKING_PHASES.length)
    }, 2400)

    return () => {
      window.clearInterval(timer)
      window.clearInterval(phaseTimer)
    }
  }, [])

  const seconds = (elapsedMs / 1000).toFixed(1)

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={`Assistant is working: ${THINKING_PHASES[phaseIndex]}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.24, ease: APP_EASE }}
      className="flex items-start gap-3"
    >
      <div className="h-7 w-7 border border-border bg-secondary flex items-center justify-center shrink-0">
        <AssistantSparkMark active />
      </div>

      <div className="flex-1 max-w-[85%] border border-border bg-secondary/45 px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 h-5 flex items-center overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.span
                key={THINKING_PHASES[phaseIndex]}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.24, ease: APP_EASE }}
                className="text-xs font-medium tracking-[0.01em] assistant-text-shimmer truncate"
              >
                {THINKING_PHASES[phaseIndex]}…
              </motion.span>
            </AnimatePresence>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-muted-foreground/80 shrink-0">
            {seconds}s
          </span>
        </div>

        <div aria-hidden="true" className="space-y-1.5 pt-0.5">
          <div className="h-1.5 w-3/4 bg-foreground/10 skeleton-shimmer" />
          <div className="h-1.5 w-1/2 bg-foreground/10 skeleton-shimmer" />
        </div>
      </div>
    </motion.div>
  )
}

export default function AIAssistant({
  repositoryId,
}: {
  repositoryId: string
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  async function sendMessage(text: string) {
    if (!text.trim() || loading) return

    const userMessage: Message = { role: 'user', content: text }
    const newMessages = [...messages, userMessage]
    setMessages(newMessages)
    setInput('')
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/repositories/${repositoryId}/ai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: messages,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error ?? 'AI request failed')
      }

      setMessages([
        ...newMessages,
        { role: 'assistant', content: data.reply },
      ])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setMessages(newMessages)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="pb-4 border-b border-border space-y-1.5">
        <SectionMarker>Optional Gemini assistant</SectionMarker>
        <h2 className="font-serif text-2xl font-light tracking-[-0.015em]">
          Repository assistant
        </h2>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Receives only repository scores, active insights, and aggregate counts. Source code and secret values are never sent.
        </p>
      </div>

      <div className="flex flex-col h-[420px]">
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {messages.length === 0 ? (
            <div className="space-y-3 pt-2">
              <p className="text-sm text-muted-foreground">
                Ask a question about this repository or start from a prompt below:
              </p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <motion.button
                    key={q}
                    type="button"
                    whileTap={{ scale: 0.98 }}
                    onClick={() => sendMessage(q)}
                    className="min-h-[44px] text-xs px-3.5 py-2 border border-border bg-background hover:bg-accent/70 transition-colors text-foreground"
                  >
                    {q}
                  </motion.button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: APP_EASE }}
                className={`flex items-start gap-3 ${
                  msg.role === 'user' ? 'flex-row-reverse' : ''
                }`}
              >
                <div
                  className={`h-7 w-7 border border-border flex items-center justify-center shrink-0 ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-secondary text-foreground'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </div>
                <div
                  className={`px-3.5 py-2.5 text-sm max-w-[85%] border ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-secondary/60 text-foreground border-border'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <div className="prose prose-sm dark:prose-invert max-w-none">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  ) : (
                    msg.content
                  )}
                </div>
              </motion.div>
            ))
          )}

          <AnimatePresence>
            {loading && <AssistantThinkingState key="assistant-thinking" />}
          </AnimatePresence>

          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: APP_EASE }}
              className="flex items-center gap-2 text-xs text-status-danger border border-status-danger-border bg-status-danger-bg px-3 py-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </motion.div>
          )}

          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendMessage(input)
          }}
          className="flex items-center gap-2 pt-3 border-t border-border mt-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about this repository…"
            aria-label="Ask about this repository"
            className="flex-1 min-h-[44px] text-sm bg-background border border-border px-3 py-2 text-foreground placeholder:text-muted-foreground"
            disabled={loading}
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3.5 py-2 bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </motion.button>
        </form>
      </div>
    </div>
  )
}
