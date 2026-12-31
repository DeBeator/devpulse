import { timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { processJobBatch } from '@/lib/jobs/queue'
import { NextResponse } from 'next/server'

export const maxDuration = 60

function verifySecret(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || !authHeader) return false
  const expected = `Bearer ${secret}`
  const a = Buffer.from(authHeader, 'utf-8')
  const b = Buffer.from(expected, 'utf-8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

async function handleWorker(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET not configured' }, { status: 500 })
  }

  if (!verifySecret(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const supabase = createServiceClient()
    const workerId = `worker-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const summary = await processJobBatch(supabase, workerId, {
      maxSteps: 8,
      maxDurationMs: 45_000,
    })
    return NextResponse.json({ ok: true, ...summary })
  } catch (err) {
    console.error('Worker batch failed:', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Worker failed' },
      { status: 500 }
    )
  }
}

export async function GET(request: Request) {
  return handleWorker(request)
}

export async function POST(request: Request) {
  return handleWorker(request)
}
