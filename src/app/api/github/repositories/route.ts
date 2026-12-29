import { createClient } from '@/lib/supabase/server'
import {
  getGitHubAppInstallUrl,
  isGitHubAppConfigured,
  listInstallationRepositories,
  type InstallationRepoItem,
} from '@/lib/github/app'
import { NextResponse } from 'next/server'

export async function GET() {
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

    const { data: installations, error: instError } = await supabase
      .from('github_installations')
      .select('installation_id, account_login, account_type, suspended')
      .eq('user_id', user.id)
      .eq('suspended', false)

    if (instError) {
      return NextResponse.json(
        { error: 'Failed to load GitHub App installations' },
        { status: 500 }
      )
    }

    if (!appConfigured) {
      return NextResponse.json({
        repositories: [],
        installations: installations ?? [],
        install_url: installUrl,
        needs_install: true,
        app_configured: false,
      })
    }

    if (!installations || installations.length === 0) {
      return NextResponse.json({
        repositories: [],
        installations: [],
        install_url: installUrl,
        needs_install: true,
        app_configured: true,
      })
    }

    const allRepos: InstallationRepoItem[] = []
    for (const inst of installations) {
      try {
        const repos = await listInstallationRepositories(inst.installation_id)
        allRepos.push(...repos)
      } catch (err) {
        console.error(
          `Failed to list repos for installation ${inst.installation_id}:`,
          err
        )
      }
    }

    // Deduplicate by repo id
    const seen = new Set<number>()
    const uniqueRepos = allRepos.filter((r) => {
      if (seen.has(r.id)) return false
      seen.add(r.id)
      return true
    })

    return NextResponse.json({
      repositories: uniqueRepos,
      installations,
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
