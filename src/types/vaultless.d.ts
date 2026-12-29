declare module 'vaultless/dist/scanner.js' {
  export interface VaultlessFinding {
    line: number
    type: string
    preview?: string
  }

  export function scanContent(content: string, filename?: string): VaultlessFinding[]
}
