import { describe, it, expect } from 'vitest'
import { scanContent } from 'vaultless/dist/scanner.js'

describe('vaultless scanner import', () => {
  it('loads vaultless/dist/scanner.js directly and detects hardcoded secrets', () => {
    const findings = scanContent('const key = "AKIA1234567890ABCDEF"\n')
    expect(findings.length).toBeGreaterThan(0)
    expect(findings[0].type).toBe('AWS access key')
    expect(findings[0].line).toBe(1)
  })
})
