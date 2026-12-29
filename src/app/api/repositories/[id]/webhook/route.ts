import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    {
      error:
        'Per-repository webhooks have been replaced by the DevPulse GitHub App webhook. Install the GitHub App to receive automatic updates.',
    },
    { status: 410 }
  )
}
