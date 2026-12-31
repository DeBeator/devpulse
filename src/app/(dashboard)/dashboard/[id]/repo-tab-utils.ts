export type RepoTabId =
  | 'fix-list'
  | 'score'
  | 'security'
  | 'insights'
  | 'report'
  | 'assistant'
  | 'settings'

export const VALID_REPO_TABS: readonly RepoTabId[] = [
  'fix-list',
  'score',
  'security',
  'insights',
  'report',
  'assistant',
  'settings',
] as const

export function parseRepoTab(value?: string | null): RepoTabId {
  if (value && (VALID_REPO_TABS as readonly string[]).includes(value)) {
    return value as RepoTabId
  }
  return 'fix-list'
}
