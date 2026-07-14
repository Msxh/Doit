import { describe, expect, it } from 'vitest'
import { CUSTOM_LIST_ICON_KEYS, LIST_ICON_META, isCustomListIcon, normalizeListIcon } from './listIcons'

describe('list icon contract', () => {
  it('provides complete glyph, label, and tone metadata', () => {
    for (const key of [...CUSTOM_LIST_ICON_KEYS, 'inbox'] as const) {
      expect(LIST_ICON_META[key].label).toBeTruthy()
      expect(LIST_ICON_META[key].glyph).toBeTruthy()
      expect(['neutral', 'red', 'green', 'blue', 'orange', 'violet']).toContain(LIST_ICON_META[key].tone)
    }
  })

  it('protects system and custom fallbacks', () => {
    expect(normalizeListIcon('inbox', true)).toBe('inbox')
    expect(normalizeListIcon('legacy-system', true)).toBe('inbox')
    expect(normalizeListIcon('legacy-custom')).toBe('list')
    expect(isCustomListIcon('work')).toBe(true)
    expect(isCustomListIcon('inbox')).toBe(false)
  })
})
