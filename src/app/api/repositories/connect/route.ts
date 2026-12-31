import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isGitHubAppConfigured } from '@/lib/github/app'
import {
  getGitHubUserToken,
  listUserInstallations,
  listUserInstallationRepositories,
} from '@/lib/github/user-installations'
import {
  setGitHubTokenCookies,
  tryRefreshRequestGitHubToken,
  type RefreshedGitHubTokens,
} from '@/lib/github/token-cookie'
import { enqueueJob, processJobBatch } from '@/lib/jobs/queue'
import { after, NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

interface ConnectRepositoryBody {
  repository_id: number
  installation_id: number
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()
    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!isGitHubAppConfigured()) {
      return NextResponse.json(
        { error: 'GitHub App is not configured on the server.' },
        { status: 503 }
      )
    }

    const body = (await request.json()) as Partial<ConnectRepositoryBody>
    const repositoryId = Number(body.repository_id)
    const installationId = Number(body.installation_id)

    if (
      !Number.isInteger(repositoryId) ||
      repositoryId <= 0 ||
      !Number.isInteger(installationId) ||
      installationId <= 0
    ) {
      return NextResponse.json(
        { error: 'repository_id and installation_id are required integers' },
        { status: 400 }
      )
    }

    // Re-check live with GitHub using the USER token (never the installation token list)
    const {
      data: { session },
    } = await supabase.auth.getSession()
    let userToken = getGitHubUserToken(request, user.id, session?.provider_token)
    let refreshedTokens: RefreshedGitHubTokens | null = null

    if (!userToken) {
      refreshedTokens = await tryRefreshRequestGitHubToken(request, user.id)
      userToken = refreshedTokens?.accessToken ?? null
    }

    if (!userToken) {
      return NextResponse.json(
        {
          error: 'Your GitHub session expired. Sign in again.',
          reauth_required: true,
        },
        { status: 401 }
      )
    }

    let instList = await listUserInstallations(userToken)
    if (!instList.ok && instList.expired && !refreshedTokens) {
      refreshedTokens = await tryRefreshRequestGitHubToken(request, user.id)
      if (refreshedTokens) {
        userToken = refreshedTokens.accessToken
        instList = await listUserInstallations(userToken)
      }
    }

    if (!instList.ok) {
      if (instList.expired) {
        return NextResponse.json(
          {
            error: 'Your GitHub session expired. Sign in again.',
            reauth_required: true,
          },
          { status: 401 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to verify GitHub installation access.' },
        { status: 502 }
      )
    }

    const verifiedInstallation = instList.installations.find(
      (i) => i.id === installationId
    )
    if (!verifiedInstallation || verifiedInstallation.suspended) {
      return NextResponse.json(
        { error: 'Your GitHub account does not have access to this installation.' },
        { status: 403 }
      )
    }

    // Verify THIS user has access to repository_id via GET /user/installations/{id}/repositories
    const userReposRes = await listUserInstallationRepositories(
      userToken,
      installationId
    )
    if (!userReposRes.ok) {
      if (userReposRes.expired) {
        return NextResponse.json(
          {
            error: 'Your GitHub session expired. Sign in again.',
            reauth_required: true,
          },
          { status: 401 }
        )
      }
      return NextResponse.json(
        { error: 'Your GitHub account does not have access to this installation.' },
        { status: 403 }
      )
    }

    const ghRepo = userReposRes.repositories.find((r) => r.id === repositoryId)
    if (!ghRepo) {
      return NextResponse.json(
        { error: 'You do not have GitHub access to this repository.' },
        { status: 403 }
      )
    }

    const serviceClient = createServiceClient()
    const nowIso = new Date().toISOString()

    await serviceClient.from('github_installations').upsert(
      {
        user_id: user.id,
        installation_id: verifiedInstallation.id,
        account_login: verifiedInstallation.account_login,
        account_type: verifiedInstallation.account_type,
        suspended: verifiedInstallation.suspended,
      },
      { onConflict: 'user_id,installation_id' }
    )

    const { data: existing } = await serviceClient
      .from('repositories')
      .select('id, installation_id, access_revoked')
      .eq('user_id', user.id)
      .eq('github_id', ghRepo.id)
      .maybeSingle()

    let repository
    if (existing) {
      if (!existing.installation_id || existing.access_revoked) {
        const { data: relinked, error: relinkErr } = await serviceClient
          .from('repositories')
          .update({
            installation_id: installationId,
            access_verified_at: nowIso,
            access_revoked: false,
            name: ghRepo.name,
            full_name: ghRepo.full_name,
            description: ghRepo.description,
            private: ghRepo.private,
            html_url: ghRepo.html_url,
            default_branch: ghRepo.default_branch,
            language: ghRepo.language,
            stargazers_count: ghRepo.stargazers_count,
            forks_count: ghRepo.forks_count,
            open_issues_count: ghRepo.open_issues_count,
            sync_status: 'pending',
            sync_error: null,
          })
          .eq('id', existing.id)
          .eq('user_id', user.id)
          .select()
          .single()

        if (relinkErr || !relinked) {
          return NextResponse.json(
            { error: 'Failed to relink repository' },
            { status: 500 }
          )
        }
        repository = relinked
      } else {
        return NextResponse.json(
          { error: 'Repository already connected' },
          { status: 409 }
        )
      }
    } else {
      const { data: inserted, error: insertError } = await serviceClient
        .from('repositories')
        .insert({
          user_id: user.id,
          github_id: ghRepo.id,
          installation_id: installationId,
          access_verified_at: nowIso,
          access_revoked: false,
          name: ghRepo.name,
          full_name: ghRepo.full_name,
          description: ghRepo.description,
          private: ghRepo.private,
          html_url: ghRepo.html_url,
          default_branch: ghRepo.default_branch,
          language: ghRepo.language,
          stargazers_count: ghRepo.stargazers_count,
          forks_count: ghRepo.forks_count,
          open_issues_count: ghRepo.open_issues_count,
          sync_status: 'pending',
        })
        .select()
        .single()

      if (insertError || !inserted) {
        console.error('Failed to connect repository:', insertError)
        return NextResponse.json(
          { error: 'Failed to connect repository' },
          { status: 500 }
        )
      }
      repository = inserted
    }

    try {
      await enqueueJob(serviceClient, repository.id, 'sync')
      await enqueueJob(serviceClient, repository.id, 'scan')
      after(async () => {
        try {
          await processJobBatch(
            createServiceClient(),
            `after-connect-${randomUUID().slice(0, 8)}`,
            {
              repositoryId: repository.id,
              onlyRepository: true,
              maxSteps: 8,
              maxDurationMs: 45_000,
            }
          )
        } catch (err) {
          console.error('Background connect after() failed:', err)
        }
      })
    } catch (queueError) {
      console.error('Failed to enqueue initial jobs after connect:', queueError)
    }

    const { data: updatedRepo } = await serviceClient
      .from('repositories')
      .select('*')
      .eq('id', repository.id)
      .single()

    const response = NextResponse.json({ repository: updatedRepo ?? repository })
    if (refreshedTokens) {
      setGitHubTokenCookies(response, user.id, {
        accessToken: refreshedTokens.accessToken,
        accessTtlSeconds: refreshedTokens.accessExpiresIn,
        refreshToken: refreshedTokens.refreshToken,
        refreshTtlSeconds: refreshedTokens.refreshExpiresIn,
      })
    }
    return response
  } catch (error) {
    console.error('Failed to connect repository:', error)
    return NextResponse.json(
      { error: 'Failed to connect repository' },
      { status: 500 }
    )
  }
}
