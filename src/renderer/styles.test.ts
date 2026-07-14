import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')

describe('desktop layer and semantic color contracts', () => {
  it('keeps the immersive title bar below the detail drawer', () => {
    expect(css).toMatch(/\.quadrant-mode \.titlebar-immersive\s*\{[^}]*z-index:\s*calc\(var\(--z-drawer\) - 2\)/s)
    expect(css).toMatch(/\.detail-panel\s*\{[^}]*z-index:\s*var\(--z-drawer\)/s)
  })

  it('keeps the active quadrant module solid and task priorities independent from quadrant colors', () => {
    expect(css).toMatch(/\.quadrant-mode \.activity-button\.active\s*\{[^}]*background:\s*var\(--primary\)[^}]*color:\s*white/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-high\s*\{[^}]*var\(--priority-high\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-medium\s*\{[^}]*var\(--priority-medium\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-low\s*\{[^}]*var\(--priority-low\)/s)
  })
})
