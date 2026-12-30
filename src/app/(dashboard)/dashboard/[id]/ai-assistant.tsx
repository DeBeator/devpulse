'use client'

import { useState, useRef, useEffect } from 'react'
import { Send, Bot, User, AlertCircle } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import { SectionMarker } from '@/components/app/section-marker'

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
  }, [messages])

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
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="min-h-[44px] text-xs px-3.5 py-2 border border-border bg-background hover:bg-accent/70 transition-colors text-foreground"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => (
              <div
                key={i}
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
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-start gap-3">
              <div className="h-7 w-7 border border-border bg-secondary flex items-center justify-center shrink-0">
                <Bot className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="border border-border px-3.5 py-2.5 text-xs font-mono bg-secondary/60 text-muted-foreground">
                Thinking…
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 text-xs text-status-danger border border-status-danger-border bg-status-danger-bg px-3 py-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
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
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-3.5 py-2 bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  )
}
