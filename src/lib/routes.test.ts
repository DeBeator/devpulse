import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const SRC_DIR = path.resolve(process.cwd(), 'src')
const APP_DIR = path.join(SRC_DIR, 'app')

function walkFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkFiles(full))
    } else {
      out.push(full)
    }
  }
  return out
}

/**
 * Discovers every real Next.js App Router page and route handler under src/app
 * and compiles each into a RegExp matching concrete URL pathnames.
 */
function discoverAppRoutes(): Array<{ pattern: string; regex: RegExp }> {
  const files = walkFiles(APP_DIR).filter((f) => {
    const base = path.basename(f)
    return base === 'page.tsx' || base === 'page.ts' || base === 'route.ts'
  })

  const routes: Array<{ pattern: string; regex: RegExp }> = []

  for (const file of files) {
    const relDir = path.relative(APP_DIR, path.dirname(file))
    const segments = relDir
      .split(path.sep)
      .filter(Boolean)
      // Route groups like (auth) and (dashboard) do not appear in URLs
      .filter((seg) => !(seg.startsWith('(') && seg.endsWith(')')))

    const pattern = '/' + segments.join('/')
    const regexParts = segments.map((seg) => {
      if (seg.startsWith('[...') && seg.endsWith(']')) return '.+'
      if (seg.startsWith('[') && seg.endsWith(']')) return '[^/]+'
      return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    const regex = new RegExp(`^/${regexParts.join('/')}$`)
    routes.push({ pattern, regex })
  }

  return routes
}

/**
 * Extracts internal absolute-path hrefs and redirect targets from a source file.
 */
function extractInternalPaths(source: string): string[] {
  const found: string[] = []

  // Match href="/...", href='/...', href={`/ ...`}, redirect('/...'), router.push('/...'), share_path: `/...`
  const patterns = [
    /\bhref\s*=\s*["'](\/[^"']*)["']/g,
    /\bhref\s*=\s*\{\s*["'](\/[^"']*)["']\s*\}/g,
    /\bhref\s*=\s*\{\s*`(\/[^`]*)`\s*\}/g,
    /\bredirect\(\s*["'](\/[^"']*)["']\s*\)/g,
    /\brouter\.(?:push|replace)\(\s*["'](\/[^"']*)["']/g,
    /\bshare_path:\s*`(\/[^`]*)`/g,
  ]

  for (const regex of patterns) {
    let match: RegExpExecArray | null
    while ((match = regex.exec(source)) !== null) {
      found.push(match[1])
    }
  }

  return found
}

function normalizeTargetPathname(raw: string): string {
  // Replace template interpolations like ${repo.id} with a sample path segment
  const withoutTemplates = raw.replace(/\$\{[^}]+\}/g, 'sample-id')
  // Strip query string and hash
  const clean = withoutTemplates.split('?')[0].split('#')[0]
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.slice(0, -1)
  }
  return clean
}

describe('Internal links and routes integrity', () => {
  const routes = discoverAppRoutes()

  it('matches every internal href and redirect in src/ to a real Next.js route', () => {
    const sourceFiles = walkFiles(SRC_DIR).filter(
      (f) =>
        (f.endsWith('.ts') || f.endsWith('.tsx')) &&
        !f.endsWith('.test.ts') &&
        !f.endsWith('.test.tsx')
    )

    const unmatched: Array<{ file: string; raw: string; pathname: string }> = []
    let checkedCount = 0

    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf-8')
      const paths = extractInternalPaths(content)

      for (const raw of paths) {
        // Skip protocol-relative URLs (//...) if any
        if (raw.startsWith('//')) continue
        const pathname = normalizeTargetPathname(raw)
        checkedCount++
        const matches = routes.some((r) => r.regex.test(pathname))
        if (!matches) {
          unmatched.push({
            file: path.relative(process.cwd(), file),
            raw,
            pathname,
          })
        }
      }
    }

    expect(checkedCount).toBeGreaterThan(20)
    expect(unmatched).toEqual([])
  })

  it('does not import parseRepoTab from a "use client" module in dashboard/[id]/page.tsx', () => {
    const pageSource = fs.readFileSync(
      path.join(APP_DIR, '(dashboard)', 'dashboard', '[id]', 'page.tsx'),
      'utf-8'
    )
    const utilsSource = fs.readFileSync(
      path.join(APP_DIR, '(dashboard)', 'dashboard', '[id]', 'repo-tab-utils.ts'),
      'utf-8'
    )

    expect(pageSource).toContain("from './repo-tab-utils'")
    expect(utilsSource).not.toContain("'use client'")
    expect(utilsSource).not.toContain('"use client"')
  })

  it('preserves query strings (like ?tab=) in src/proxy.ts login redirects', () => {
    const proxySource = fs.readFileSync(path.join(SRC_DIR, 'proxy.ts'), 'utf-8')
    expect(proxySource).toContain('request.nextUrl.search')
  })
})
