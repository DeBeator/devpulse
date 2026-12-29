/**
 * Security scanning powered by Vaultless by FarukDev.
 * https://github.com/1FarukDev/Vaultless
 */

import { Octokit } from '@octokit/rest'

export const SCAN_MAX_FILES = 250
export const SCAN_MAX_FILE_BYTES = 200_000
const SCAN_CONCURRENCY = 10

const BINARY_OR_IGNORED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.bmp', '.avif',
  '.mp4', '.mov', '.avi', '.webm', '.mp3', '.wav', '.ogg',
  '.pdf', '.zip', '.tar', '.gz', '.tgz', '.7z', '.rar',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.pyc', '.class',
])

const IGNORED_FILENAMES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'Cargo.lock',
  'Gemfile.lock',
  'poetry.lock',
])

export interface SecurityFinding {
  file_path: string
  line_number: number | null
  secret_type: string
  severity: 'critical' | 'high' | 'medium' | 'low'
}

export interface ScanResult {
  files_scanned: number
  total_candidate_files: number
  skipped_by_cap: number
  skipped_by_size: number
  failed_files: number
  is_capped: boolean
  is_partial: boolean
  cap_reason: string | null
  findings: SecurityFinding[]
  scan_mode: 'quick' | 'deep'
}

interface VaultlessExport {
  scanContent?: (content: string, filename?: string) => Array<{
    line: number
    type: string
    preview?: string
  }>
  scan?: (content: string, filename?: string) => Array<{
    line: number
    type: string
    preview?: string
  }>
  default?: VaultlessExport
}

function getSeverity(type: string): 'critical' | 'high' | 'medium' | 'low' {
  const lower = type.toLowerCase()
  const critical = ['token', 'api_key', 'aws_key', 'openai_key', 'github_token', 'private_key']
  const high = ['password', 'secret']
  const medium = ['db_uri', 'connection_string']
  if (critical.some((t) => lower.includes(t))) return 'critical'
  if (high.some((t) => lower.includes(t))) return 'high'
  if (medium.some((t) => lower.includes(t))) return 'medium'
  return 'low'
}

function shouldSkipPath(filePath: string): boolean {
  if (
    filePath.includes('node_modules/') ||
    filePath.includes('.git/') ||
    filePath.includes('dist/') ||
    filePath.includes('.next/') ||
    filePath.includes('build/') ||
    filePath.includes('vendor/')
  ) {
    return true
  }

  const base = filePath.split('/').pop() ?? ''
  if (IGNORED_FILENAMES.has(base)) return true

  const dotIdx = base.lastIndexOf('.')
  if (dotIdx >= 0) {
    const ext = base.slice(dotIdx).toLowerCase()
    if (BINARY_OR_IGNORED_EXTENSIONS.has(ext)) return true
  }

  return false
}

async function loadVaultlessScanner(): Promise<
  (content: string, filename?: string) => Array<{ line: number; type: string }>
> {
  const pkgRoot = 'vaultless'
  const pkgScanner = 'vaultless/dist/scanner.js'
  let vaultless: VaultlessExport | undefined
  try {
    vaultless = (await import(/* webpackIgnore: true */ /* @vite-ignore */ pkgRoot)) as VaultlessExport
  } catch {
    // fallback below
  }

  let scanContent =
    vaultless?.scanContent ??
    vaultless?.default?.scanContent ??
    vaultless?.scan ??
    vaultless?.default?.scan ??
    null

  if (!scanContent) {
    try {
      const scannerModule = (await import(
        /* webpackIgnore: true */ /* @vite-ignore */ pkgScanner
      )) as VaultlessExport
      scanContent =
        scannerModule.scanContent ??
        scannerModule.default?.scanContent ??
        null
    } catch {
      // handled below
    }
  }

  if (!scanContent) {
    throw new Error('Vaultless scanner could not be loaded')
  }

  return scanContent
}

export async function scanRepository(
  octokit: Octokit,
  owner: string,
  repo: string,
  mode: 'quick' | 'deep' = 'quick'
): Promise<ScanResult> {
  const scanContent = await loadVaultlessScanner()

  const { data: tree } = await octokit.git.getTree({
    owner,
    repo,
    tree_sha: 'HEAD',
    recursive: '1',
  })

  const treeTruncated = Boolean(tree.truncated)

  const eligibleBlobs = tree.tree.filter(
    (item) => item.type === 'blob' && item.path && item.sha && !shouldSkipPath(item.path)
  )

  const sizeEligible = eligibleBlobs.filter(
    (item) => (item.size ?? 0) <= SCAN_MAX_FILE_BYTES
  )
  const skippedBySize = eligibleBlobs.length - sizeEligible.length

  const maxFiles = mode === 'deep' ? SCAN_MAX_FILES * 2 : SCAN_MAX_FILES
  const filesToScan = sizeEligible.slice(0, maxFiles)
  const skippedByCap = Math.max(0, sizeEligible.length - filesToScan.length)

  const findings: SecurityFinding[] = []
  let filesScanned = 0
  let failedFiles = 0

  for (let i = 0; i < filesToScan.length; i += SCAN_CONCURRENCY) {
    const batch = filesToScan.slice(i, i + SCAN_CONCURRENCY)
    await Promise.all(
      batch.map(async (file) => {
        if (!file.path || !file.sha) return
        try {
          const { data: blob } = await octokit.git.getBlob({
            owner,
            repo,
            file_sha: file.sha,
          })

          const content = Buffer.from(blob.content, 'base64').toString('utf-8')
          filesScanned++

          // Do not store or return source line previews — only location, type, severity
          const fileFindings = scanContent(content, file.path)
          for (const finding of fileFindings) {
            findings.push({
              file_path: file.path,
              line_number: finding.line ?? null,
              secret_type: finding.type,
              severity: getSeverity(finding.type),
            })
          }
        } catch {
          failedFiles++
        }
      })
    )
  }

  const reasons: string[] = []
  if (treeTruncated) reasons.push('Repository file tree was truncated by GitHub API')
  if (skippedByCap > 0) {
    reasons.push(`File limit reached (${maxFiles} files scanned, ${skippedByCap} skipped)`)
  }
  if (skippedBySize > 0) {
    reasons.push(`${skippedBySize} file${skippedBySize === 1 ? '' : 's'} exceeded ${Math.round(SCAN_MAX_FILE_BYTES / 1000)}KB limit`)
  }
  if (failedFiles > 0) {
    reasons.push(`${failedFiles} file${failedFiles === 1 ? '' : 's'} could not be read`)
  }

  const isCapped = treeTruncated || skippedByCap > 0 || skippedBySize > 0
  const isPartial = isCapped || failedFiles > 0

  return {
    files_scanned: filesScanned,
    total_candidate_files: eligibleBlobs.length,
    skipped_by_cap: skippedByCap,
    skipped_by_size: skippedBySize,
    failed_files: failedFiles,
    is_capped: isCapped,
    is_partial: isPartial,
    cap_reason: reasons.length > 0 ? reasons.join('. ') : null,
    findings,
    scan_mode: mode,
  }
}
