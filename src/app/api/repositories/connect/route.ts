import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import {
  isGitHubAppConfigured,
  listInstallationRepositories,
} from '@/lib/github/app'
import {
  getGitHubUserToken,
  verifyUserCanAccessInstallation,
} from '@/lib/github/user-installations'
import { enqueueJob } from '@/lib/jobs/queue'
import { NextRequest, NextResponse } from 'next/server'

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

    // Re-check live with GitHub GET /user/installations using the user's GitHub token
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const userToken = getGitHubUserToken(request, session?.provider_token)

    if (!userToken) {
      return NextResponse.json(
        {
          error:
            'GitHub session token expired. Please sign in with GitHub again to verify installation access.',
          reauth_required: true,
        },
        { status: 401 }
      )
    }

    const verifiedInstallation = await verifyUserCanAccessInstallation(
      userToken,
      installationId
    )

    if (!verifiedInstallation || verifiedInstallation.suspended) {
      return NextResponse.json(
        { error: 'Your GitHub account does not have access to this installation.' },
        { status: 403 }
      )
    }

    // Verify repository is accessible under this installation and read authoritative details from GitHub
    const accessibleRepos = await listInstallationRepositories(installationId)
    const ghRepo = accessibleRepos.find((r) => r.id === repositoryId)

    if (!ghRepo) {
      return NextResponse.json(
        { error: 'Repository is not accessible via this GitHub App installation.' },
        { status: 403 }
      )
    }

    // Perform writes using service role after verifying user identity & GitHub access
    const serviceClient = createServiceClient()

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
      .select('id, installation_id')
      .eq('user_id', user.id)
      .eq('github_id', ghRepo.id)
      .maybeSingle()

    let repository
    if (existing) {
      if (!existing.installation_id) {
        const { data: relinked, error: relinkErr } = await serviceClient
          .from('repositories')
          .update({
            installation_id: installationId,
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
    } catch (queueError) {
      console.error('Failed to enqueue initial jobs after connect:', queueError)
    }

    const { data: updatedRepo } = await serviceClient
      .from('repositories')
      .select('*')
      .eq('id', repository.id)
      .single()

    return NextResponse.json({ repository: updatedRepo ?? repository })
  } catch (error) {
    console.error('Failed to connect repository:', error)
    return NextResponse.json(
      { error: 'Failed to connect repository' },
      { status: 500 }
    )
  }
}
