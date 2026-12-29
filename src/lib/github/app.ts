import { Octokit } from '@octokit/rest'
import { createAppAuth } from '@octokit/auth-app'

function getAppConfig() {
  const appId = process.env.GITHUB_APP_ID
  const rawKey = process.env.GITHUB_APP_PRIVATE_KEY
  if (!appId || !rawKey) return null

  const privateKey = rawKey.replace(/\\n/g, '\n')
  return { appId, privateKey }
}

export function isGitHubAppConfigured(): boolean {
  return getAppConfig() !== null
}

export function getGitHubAppInstallUrl(): string | null {
  const slug = process.env.NEXT_PUBLIC_GITHUB_APP_SLUG || process.env.GITHUB_APP_SLUG
  if (!slug) return null
  return `https://github.com/apps/${encodeURIComponent(slug)}/installations/new`
}

/**
 * Create an Octokit client authenticated as the GitHub App itself (JWT).
 */
export function createAppOctokit(): Octokit {
  const config = getAppConfig()
  if (!config) {
    throw new Error(
      'GitHub App is not configured. Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.'
    )
  }

  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: config.appId,
      privateKey: config.privateKey,
    },
    userAgent: 'DevPulse/1.0',
  })
}

/**
 * Create an Octokit client authenticated with a short-lived installation token
 * generated on the server. Tokens are never persisted to the database.
 */
export async function getInstallationOctokit(
  installationId: number
): Promise<Octokit> {
  const config = getAppConfig()
  if (!config) {
    throw new Error(
      'GitHub App is not configured. Set GITHUB_APP_ID and GITHUB_APP_PRIVATE_KEY.'
    )
  }

  const auth = createAppAuth({
    appId: config.appId,
    privateKey: config.privateKey,
  })

  const { token } = await auth({
    type: 'installation',
    installationId,
  })

  return new Octokit({
    auth: token,
    userAgent: 'DevPulse/1.0',
  })
}

export interface InstallationRepoItem {
  id: number
  installation_id: number
  name: string
  full_name: string
  description: string | null
  private: boolean
  html_url: string
  default_branch: string
  language: string | null
  stargazers_count: number
  forks_count: number
  open_issues_count: number
  updated_at: string | null
}

/**
 * List repositories accessible to a specific GitHub App installation.
 */
export async function listInstallationRepositories(
  installationId: number
): Promise<InstallationRepoItem[]> {
  const octokit = await getInstallationOctokit(installationId)
  const repos: InstallationRepoItem[] = []
  let page = 1

  while (page <= 10) {
    const { data } = await octokit.apps.listReposAccessibleToInstallation({
      per_page: 100,
      page,
    })

    if (data.repositories.length === 0) break

    for (const repo of data.repositories) {
      repos.push({
        id: repo.id,
        installation_id: installationId,
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description ?? null,
        private: repo.private,
        html_url: repo.html_url,
        default_branch: repo.default_branch,
        language: repo.language ?? null,
        stargazers_count: repo.stargazers_count,
        forks_count: repo.forks_count,
        open_issues_count: repo.open_issues_count,
        updated_at: repo.updated_at ?? null,
      })
    }

    if (data.repositories.length < 100) break
    page++
  }

  return repos
}
