import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = readFileSync(resolve(process.cwd(), 'src/renderer/styles.css'), 'utf8')

describe('list icon picker layout contract', () => {
  it('uses a stable compact panel and a nine-column 18px icon grid', () => {
    expect(styles).toMatch(/\.floating-menu\.list-icon-picker\s*\{[^}]*width:\s*min\(310px,/s)
    expect(styles).toMatch(/\.list-icon-picker\s*\{[^}]*height:\s*min\(374px,/s)
    expect(styles).toMatch(/\.list-icon-grid\s*\{[^}]*grid-template-columns:\s*repeat\(9,\s*28px\)/s)
    expect(styles).toMatch(/\.list-icon-grid\s*>\s*button\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px/s)
  })

  it('fits all category buttons on their own row above fixed random and reset controls', () => {
    expect(styles).toMatch(/\.list-icon-category-row\s*\{[^}]*overflow-x:\s*auto/s)
    expect(styles).toMatch(/\.list-icon-category-row\s*button\s*\{[^}]*width:\s*22px/s)
    expect(styles).toMatch(/\.list-icon-category-summary\s*\{[^}]*display:\s*flex/s)
    expect(styles).toMatch(/\.list-icon-category-actions\s*\{[^}]*flex:\s*0 0 auto/s)
  })
})
