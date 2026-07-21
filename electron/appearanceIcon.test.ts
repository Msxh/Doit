// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { APPEARANCE_APP_ICON_COLORS } from '../src/shared/appearanceAppIcon'
import { appearanceAppIconFileName, appearanceAppIconSvg } from './appearanceIcon'

describe('appearance application icons', () => {
  it.each(Object.entries(APPEARANCE_APP_ICON_COLORS))('builds the %s color variant', (name, color) => {
    const svg = appearanceAppIconSvg(name as keyof typeof APPEARANCE_APP_ICON_COLORS)

    expect(svg).toContain(`fill="${color}"`)
    expect(svg).toContain('viewBox="0 0 512 512"')
  })

  it.each(Object.keys(APPEARANCE_APP_ICON_COLORS))('resolves the generated %s ICO', (name) => {
    expect(appearanceAppIconFileName(name as keyof typeof APPEARANCE_APP_ICON_COLORS)).toBe(`generated/app-icons/${name}.ico`)
  })

  it('uses the fixed quadrant-focus geometry without the former checkmark paths', () => {
    const svg = appearanceAppIconSvg('default')

    expect(svg).toContain('<rect width="512" height="512" rx="120" fill="#EAF1EF"/>')
    expect(svg).toContain('<rect x="4" y="4" width="504" height="504" rx="116" fill="none" stroke="#C7D4D1" stroke-width="8"/>')
    expect(svg).toContain('<rect x="106" y="106" width="136" height="136" rx="38" fill="#36C5AA" fill-opacity="0.46"/>')
    expect(svg).toContain('<rect x="270" y="106" width="136" height="136" rx="38" fill="#36C5AA"/>')
    expect(svg).toContain('<rect x="106" y="270" width="136" height="136" rx="38" fill="#36C5AA" fill-opacity="0.68"/>')
    expect(svg).toContain('<rect x="270" y="270" width="136" height="136" rx="38" fill="#36C5AA" fill-opacity="0.28"/>')
    expect(svg).toContain('<circle cx="338" cy="174" r="22" fill="#EAF1EF"/>')
    expect(svg).not.toContain('<path')
    expect(svg).not.toContain('<text')
  })

  it('keeps the packaged application SVG aligned with the default dynamic icon', () => {
    const resourcePath = fileURLToPath(new URL('../resources/icon.svg', import.meta.url))
    const resourceSvg = readFileSync(resourcePath, 'utf8').replace(/>\s+</g, '><').trim()

    expect(resourceSvg).toBe(appearanceAppIconSvg('default'))
  })
})
