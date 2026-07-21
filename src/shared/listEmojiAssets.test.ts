import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LIST_ICON_CATALOG_KEYS, LIST_ICON_META } from './listIcons'

const assetRoot = resolve(process.cwd(), 'src/renderer/assets/fluent-emoji-flat')

describe('local Fluent emoji resources', () => {
  it('has one local SVG resource for every catalog item', () => {
    const assetIds = new Set(LIST_ICON_CATALOG_KEYS.map((key) => LIST_ICON_META[key].assetId as string))
    expect(assetIds.size).toBe(LIST_ICON_CATALOG_KEYS.length)
    expect(readdirSync(assetRoot).filter((file) => file.endsWith('.svg'))).toHaveLength(assetIds.size)
    for (const assetId of assetIds) {
      expect(assetId).not.toMatch(/(?:^|-)1f3f[b-f](?:-|$)/)
      expect(existsSync(resolve(assetRoot, `${assetId}.svg`)), assetId).toBe(true)
    }
  })

  it('contains no runtime network references, animation, or 3D variants', () => {
    for (const file of readdirSync(assetRoot)) {
      expect(file).toMatch(/^[a-z0-9-]+\.svg$/)
      expect(file.toLocaleLowerCase()).not.toMatch(/(?:^|-)3d(?:-|\.svg$)|animated|animation/)
      const svg = readFileSync(resolve(assetRoot, file), 'utf8')
      expect(svg).not.toMatch(/(?:href|src)=["']https?:/i)
      expect(svg).not.toMatch(/<(?:script|animate|animateTransform)\b/i)
      const embeddedPng = svg.match(/data:image\/png;base64,([^"']+)/)?.[1]
      if (embeddedPng) {
        expect([...Buffer.from(embeddedPng, 'base64').subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
      }
    }
  })

  it('includes the upstream third-party notices', () => {
    expect(existsSync(resolve(process.cwd(), 'THIRD_PARTY_NOTICES.md'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'resources/licenses/fluent-emoji-MIT.txt'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'resources/licenses/noto-region-flags-PUBLIC-DOMAIN.txt'))).toBe(true)
  })
})
