export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'

export type GeminiErrorCode =
  | 'invalid_key'
  | 'quota_exceeded'
  | 'model_unavailable'
  | 'provider_error'

export interface SafeGeminiError {
  status: number
  code: GeminiErrorCode
  message: string
}

/**
 * Maps raw Gemini SDK / HTTP errors to safe, specific user-facing messages.
 * Never returns raw provider error text, URLs, or API keys.
 */
export function classifyGeminiError(error: unknown): SafeGeminiError {
  const err = error as {
    status?: number
    statusCode?: number
    message?: string
  } | null

  const rawStatus =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.statusCode === 'number'
        ? err.statusCode
        : undefined
  const rawMessage = typeof err?.message === 'string' ? err.message : ''
  const lower = rawMessage.toLowerCase()

  // 1. Invalid / unauthorized API key
  if (
    rawStatus === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('api key expired') ||
    lower.includes('unauthenticated') ||
    (rawStatus === 403 &&
      (lower.includes('api key') || lower.includes('permission_denied')))
  ) {
    return {
      status: 503,
      code: 'invalid_key',
      message:
        'AI assistant is misconfigured: the provider API key is invalid or unauthorized.',
    }
  }

  // 2. Quota / rate limit exceeded
  if (
    rawStatus === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests')
  ) {
    return {
      status: 429,
      code: 'quota_exceeded',
      message:
        'The AI provider quota has been exceeded. Please try again later.',
    }
  }

  // 3. Unavailable / unsupported / overloaded model
  if (
    rawStatus === 404 ||
    rawStatus === 503 ||
    lower.includes('not found for api version') ||
    lower.includes('is not supported for generatecontent') ||
    lower.includes('model not found') ||
    lower.includes('overloaded') ||
    (lower.includes('model') &&
      (lower.includes('unavailable') ||
        lower.includes('deprecated') ||
        lower.includes('does not exist') ||
        lower.includes('not found')))
  ) {
    return {
      status: 503,
      code: 'model_unavailable',
      message:
        'The configured AI model is currently unavailable. Please try again later.',
    }
  }

  return {
    status: 502,
    code: 'provider_error',
    message:
      'The AI assistant could not complete this request right now. Please try again later.',
  }
}
