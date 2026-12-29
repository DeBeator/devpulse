import { GoogleGenerativeAI } from '@google/generative-ai'
import { createClient } from '@/lib/supabase/server'
import { buildSystemPrompt } from '@/lib/ai/context'
import { guardRepositoryAccess } from '@/lib/github/require-repo-access'
import { NextRequest, NextResponse } from 'next/server'

const MAX_MESSAGE_LENGTH = 2000
const MAX_HISTORY_ITEMS = 10
const MAX_REQUESTS_PER_HOUR = 20

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      return NextResponse.json(
        { error: 'AI assistant is not configured (GEMINI_API_KEY missing).' },
        { status: 503 }
      )
    }

    const { id } = await params
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Per-user rate limit: 20 requests per rolling hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count: recentCount } = await supabase
      .from('ai_usage_logs')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', oneHourAgo)

    if ((recentCount ?? 0) >= MAX_REQUESTS_PER_HOUR) {
      return NextResponse.json(
        {
          error: `Rate limit reached (${MAX_REQUESTS_PER_HOUR} AI requests per hour). Please try again later.`,
        },
        { status: 429 }
      )
    }

    const body = (await request.json()) as {
      message?: unknown
      history?: unknown
    }

    if (typeof body.message !== 'string' || !body.message.trim()) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    const message = body.message.trim()
    if (message.length > MAX_MESSAGE_LENGTH) {
      return NextResponse.json(
        { error: `Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.` },
        { status: 400 }
      )
    }

    const rawHistory = Array.isArray(body.history) ? body.history : []
    const cleanHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = []

    for (const item of rawHistory.slice(-MAX_HISTORY_ITEMS)) {
      if (
        typeof item !== 'object' ||
        item === null ||
        typeof (item as { content?: unknown }).content !== 'string'
      ) {
        continue
      }
      const role = (item as { role?: unknown }).role === 'assistant' ? 'model' : 'user'
      const text = (item as { content: string }).content.slice(0, MAX_MESSAGE_LENGTH)
      // Gemini requires history to start with a 'user' turn and alternate roles
      if (cleanHistory.length === 0 && role !== 'user') continue
      if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === role) {
        continue
      }
      cleanHistory.push({ role, parts: [{ text }] })
    }
    // If history ends on 'user', drop trailing user turn before sendMessage
    if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === 'user') {
      cleanHistory.pop()
    }

    const { data: repository } = await supabase
      .from('repositories')
      .select('id, github_id, installation_id, access_verified_at, access_revoked, name, full_name, description, language')
      .eq('id', id)
      .eq('user_id', user.id)
      .single()

    if (!repository) {
      return NextResponse.json({ error: 'Repository not found' }, { status: 404 })
    }

    const denied = await guardRepositoryAccess(request, supabase, repository)
    if (denied) return denied

    const [
      healthRes,
      insightsRes,
      findingsRes,
      commitsRes,
      prsRes,
      issuesRes,
      releasesRes,
      contributorsRes,
    ] = await Promise.all([
      supabase
        .from('health_scores')
        .select('overall, activity, pull_requests, issues, security, releases, contributors, documentation, calculated_at')
        .eq('repository_id', id)
        .order('calculated_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('insights')
        .select('severity, category, title, description, recommendation')
        .eq('repository_id', id)
        .eq('status', 'active'),
      supabase
        .from('security_findings')
        .select('severity')
        .eq('repository_id', id)
        .eq('status', 'open'),
      supabase
        .from('commits')
        .select('id', { count: 'exact', head: true })
        .eq('repository_id', id),
      supabase
        .from('pull_requests')
        .select('state, merged, opened_at')
        .eq('repository_id', id),
      supabase.from('issues').select('state').eq('repository_id', id),
      supabase
        .from('releases')
        .select('id', { count: 'exact', head: true })
        .eq('repository_id', id),
      supabase
        .from('contributors')
        .select('id', { count: 'exact', head: true })
        .eq('repository_id', id),
    ])

    const prs = prsRes.data ?? []
    const now = new Date()
    const stalePRs = prs.filter(
      (pr) =>
        pr.state === 'open' &&
        new Date(pr.opened_at) < new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
    )
    const findings = findingsRes.data ?? []

    const context = {
      repository: {
        name: repository.name,
        full_name: repository.full_name,
        description: repository.description,
        language: repository.language,
      },
      health: healthRes.data ?? null,
      insights: insightsRes.data ?? [],
      security: {
        findings_count: findings.length,
        critical_count: findings.filter((f) => f.severity === 'critical').length,
        high_count: findings.filter((f) => f.severity === 'high').length,
      },
      stats: {
        total_commits: commitsRes.count ?? 0,
        open_prs: prs.filter((pr) => pr.state === 'open').length,
        merged_prs: prs.filter((pr) => pr.merged).length,
        stale_prs: stalePRs.length,
        open_issues: (issuesRes.data ?? []).filter((i) => i.state === 'open').length,
        closed_issues: (issuesRes.data ?? []).filter((i) => i.state === 'closed').length,
        total_releases: releasesRes.count ?? 0,
        contributor_count: contributorsRes.count ?? 0,
      },
    }

    // Record usage before calling Gemini
    await supabase.from('ai_usage_logs').insert({
      user_id: user.id,
      repository_id: id,
    })

    const systemPrompt = buildSystemPrompt(context)
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      systemInstruction: systemPrompt,
    })

    const chat = model.startChat({ history: cleanHistory })
    const result = await chat.sendMessage(message)
    const reply = result.response.text()

    return NextResponse.json({ reply })
  } catch (error) {
    console.error('AI request failed:', error)
    return NextResponse.json({ error: 'AI request failed' }, { status: 500 })
  }
}
