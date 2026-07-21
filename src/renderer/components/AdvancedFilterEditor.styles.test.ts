import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readFileSync(resolve(process.cwd(), 'src/renderer/styles.css'), 'utf8')

describe('advanced filter editor layout contract', () => {
  it('wraps long condition chains without horizontal overflow', () => {
    expect(styles).toMatch(/\.filter-chain-list\s*\{[^}]*flex-wrap:\s*wrap/s)
    expect(styles).toMatch(/\.filter-chain-condition\s*>\s*button\s*>\s*span\s*\{[^}]*text-overflow:\s*ellipsis;[^}]*white-space:\s*nowrap/s)
    expect(styles).toMatch(/\.filter-chain-editor\s*\{[^}]*flex:\s*1/s)
  })

  it('keeps condition editors above the modal and their values independently scrollable', () => {
    expect(styles).toMatch(/\.floating-menu\.filter-condition-editor-menu\s*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*2\)/s)
    expect(styles).toMatch(/body:has\(\.filter-condition-editor-menu\)\s+\.floating-menu\.settings-select-menu\s*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*3\)/s)
    expect(styles).toMatch(/\.filter-condition-multi\s*\{[^}]*max-height:\s*152px;[^}]*overflow:\s*auto/s)
    expect(styles).toMatch(/\.filter-preview-dialog\s*\{[^}]*max-height:\s*100%;[^}]*overflow:\s*auto/s)
  })

  it('stacks condition editor labels on narrow windows', () => {
    expect(styles).toMatch(/@media\s*\(max-width:\s*700px\)[\s\S]*\.filter-condition-editor-fields\s*>\s*label,\s*\.filter-condition-editor-value\s*\{[^}]*grid-template-columns:\s*1fr/s)
  })
})
