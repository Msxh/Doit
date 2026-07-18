// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { appearanceAppIconSvg } from './appearanceIcon'

describe('appearance application icons', () => {
  it('builds the selected TickTick-style rose application icon', () => {
    const svg = appearanceAppIconSvg('rose')

    expect(svg).toContain('fill="#D85F73"')
    expect(svg).toContain('stroke="#fff"')
    expect(svg).toContain('viewBox="0 0 512 512"')
  })
})
