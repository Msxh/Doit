import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/renderer/styles.css'), 'utf8')

describe('desktop layer and semantic color contracts', () => {
  it('keeps the immersive title bar below the detail drawer', () => {
    expect(css).toMatch(/\.quadrant-mode \.titlebar-immersive\s*\{[^}]*z-index:\s*calc\(var\(--z-drawer\) - 2\)/s)
    expect(css).toMatch(/\.detail-panel\s*\{[^}]*z-index:\s*var\(--z-drawer\)/s)
  })

  it('keeps the official white activity rail unchanged in quadrant mode and task priorities independent from quadrant colors', () => {
    const railRules = [...css.matchAll(/\.quadrant-mode \.activity-rail\s*\{([^}]*)\}/gs)]
    const activeRules = [...css.matchAll(/\.quadrant-mode \.activity-button\.active\s*\{([^}]*)\}/gs)]
    expect(railRules.some((rule) => /background:\s*#fff/.test(rule[1]))).toBe(true)
    expect(activeRules.at(-1)?.[1]).toMatch(/background:\s*transparent[^}]*color:\s*#4b78f5/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-high\s*\{[^}]*var\(--priority-high\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-medium\s*\{[^}]*var\(--priority-medium\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-low\s*\{[^}]*var\(--priority-low\)/s)
  })

  it('keeps the calendar view dock visible and centered above the bottom edge', () => {
    const dockRules = [...css.matchAll(/\.calendar-dock-zone\s*\{([^}]*)\}/gs)]
    expect(dockRules.at(-1)?.[1]).toMatch(/position:\s*absolute/)
    expect(dockRules.at(-1)?.[1]).toMatch(/display:\s*flex/)
    expect(dockRules.at(-1)?.[1]).toMatch(/bottom:\s*18px/)
  })
})
