import { createClient } from '@/lib/supabase/server'
import {
  getGitHubAppInstallUrl,
  isGitHubAppConfigured,
  type InstallationRepoItem,
} from '@/lib/github/app'
import {
  getGitHubUserToken,
  listUserInstallations,
  listUserInstallationRepositories,
} from '@/lib/github/user-installations'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const installUrl = getGitHubAppInstallUrl()
    const appConfigured = isGitHubAppConfigured()

    if (!appConfigured) {
      return NextResponse.json({
        repositories: [],
        installations: [],
        install_url: installUrl,
        needs_install: true,
        app_configured: false,
      })
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()
    const userToken = getGitHubUserToken(request, session?.provider_token)

    if (!userToken) {
      return NextResponse.json(
        {
          error: 'Your GitHub session expired. Sign in again.',
          reauth_required: true,
          install_url: installUrl,
        },
        { status: 401 }
      )
    }

    // List installations accessible to THIS signed-in user via GET /user/installations
    const instList = await listUserInstallations(userToken)
    if (!instList.ok) {
      if (instList.expired) {
        return NextResponse.json(
          {
            error: 'Your GitHub session expired. Sign in again.',
            reauth_required: true,
            install_url: installUrl,
          },
          { status: 401 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to load GitHub App installations' },
        { status: 502 }
      )
    }

    const activeInstallations = instList.installations.filter((i) => !i.suspended)

    if (activeInstallations.length === 0) {
      return NextResponse.json({
        repositories: [],
        installations: [],
        install_url: installUrl,
        needs_install: true,
        app_configured: true,
      })
    }

    // List ONLY repositories this user can access via GET /user/installations/{id}/repositories
    const allRepos: InstallationRepoItem[] = []
    for (const inst of activeInstallations) {
      const repoRes = await listUserInstallationRepositories(userToken, inst.id)
      if (!repoRes.ok) {
        if (repoRes.expired) {
          return NextResponse.json(
            {
              error: 'Your GitHub session expired. Sign in again.',
              reauth_required: true,
              install_url: installUrl,
            },
            { status: 401 }
          )
        }
        continue
      }
      allRepos.push(...repoRes.repositories)
    }

    const seen = new Set<number>()
    const uniqueRepos = allRepos.filter((r) => {
      if (seen.has(r.id)) return false
      seen.add(r.id)
      return true
    })

    return NextResponse.json({
      repositories: uniqueRepos,
      installations: activeInstallations,
      install_url: installUrl,
      needs_install: false,
      app_configured: true,
    })
  } catch (error) {
    console.error('Failed to fetch GitHub repositories:', error)
    return NextResponse.json(
      { error: 'Failed to fetch repositories' },
      { status: 500 }
    )
  }
}
