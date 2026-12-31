'use client'

import { useState } from 'react'
import { AlertCircle, Github, Loader2 } from 'lucide-react'

interface LoginActionsProps {
  loginHref: string
  errorCode?: string
}

function getFriendlyError(errorCode?: string): {
  title: string
  detail: string
} | null {
  if (!errorCode) return null
  const normalized = errorCode.toLowerCase()
  if (
    normalized.includes('cancel') ||
    normalized.includes('access_denied') ||
    normalized.includes('denied')
  ) {
    return {
      title: 'Sign-in was cancelled',
      detail:
        'GitHub did not complete authorization. Click below whenever you are ready to try again.',
    }
  }
  return {
    title: 'Could not complete sign-in',
    detail:
      'Something went wrong while signing in with GitHub. Please try again.',
  }
}

export default function LoginActions({
  loginHref,
  errorCode,
}: LoginActionsProps) {
  const [submitting, setSubmitting] = useState(false)
  const friendlyError = getFriendlyError(errorCode)

  function handleContinue() {
    setSubmitting(true)
    window.location.assign(loginHref)
  }

  return (
    <div className="space-y-4">
      {friendlyError && (
        <div
          role="alert"
          className="border border-status-danger-border bg-status-danger-bg p-3.5 text-xs space-y-1.5"
        >
          <div className="flex items-center gap-2 font-medium text-status-danger">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{friendlyError.title}</span>
          </div>
          <p className="text-muted-foreground leading-relaxed">
            {friendlyError.detail}
          </p>
        </div>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={handleContinue}
        className="group w-full min-h-[44px] inline-flex items-center justify-center gap-2.5 px-5 py-3 text-sm font-medium bg-primary text-primary-foreground hover:opacity-92 hover:-translate-y-[1px] active:scale-[0.985] active:translate-y-0 transition-all disabled:opacity-60 disabled:cursor-wait"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Redirecting to GitHub…
          </>
        ) : (
          <>
            <Github
              className="h-4 w-4 transition-transform duration-200 group-hover:scale-110"
              aria-hidden="true"
            />
            {friendlyError ? 'Try again with GitHub' : 'Continue with GitHub'}
          </>
        )}
      </button>
    </div>
  )
}
