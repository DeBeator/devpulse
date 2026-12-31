import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getGitHubAppInstallUrl } from '@/lib/github/app'
import AppShell from './app-shell'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: installations } = await supabase
    .from('github_installations')
    .select('installation_id, account_login, account_type')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(2)

  let githubAccessUrl =
    getGitHubAppInstallUrl() ?? 'https://github.com/settings/installations'

  if (installations && installations.length === 1) {
    const inst = installations[0]
    if (inst.account_type === 'Organization' && inst.account_login) {
      githubAccessUrl = `https://github.com/organizations/${encodeURIComponent(inst.account_login)}/settings/installations/${inst.installation_id}`
    } else {
      githubAccessUrl = `https://github.com/settings/installations/${inst.installation_id}`
    }
  } else if (installations && installations.length > 1) {
    githubAccessUrl = 'https://github.com/settings/installations'
  }

  const avatarUrl = user.user_metadata?.avatar_url as string | undefined
  const fullName = user.user_metadata?.full_name as string | undefined
  const initials = fullName
    ? fullName
        .split(' ')
        .map((n: string) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user.email?.[0].toUpperCase() ?? 'U'

  return (
    <AppShell
      userLabel={fullName ?? user.email ?? 'Signed in'}
      initials={initials}
      avatarUrl={avatarUrl}
      githubAccessUrl={githubAccessUrl}
    >
      {children}
    </AppShell>
  )
}
