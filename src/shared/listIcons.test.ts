import { describe, expect, it } from 'vitest'
import {
  CUSTOM_LIST_ICON_KEYS, findListIcons, LIST_ICON_CATALOG_KEYS, LIST_ICON_CATEGORIES,
  LIST_ICON_CATEGORY_KEYS, LIST_ICON_META, isCustomListIcon, normalizeListIcon
} from './listIcons'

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

  it('provides a searchable, categorized emoji catalog without weakening validation', () => {
    expect(LIST_ICON_CATALOG_KEYS.length).toBeGreaterThan(1800)
    expect(new Set(LIST_ICON_CATALOG_KEYS).size).toBe(LIST_ICON_CATALOG_KEYS.length)
    expect(new Set(LIST_ICON_CATALOG_KEYS.map((key) => LIST_ICON_META[key].emoji)).size).toBeGreaterThanOrEqual(900)
    expect(new Set(CUSTOM_LIST_ICON_KEYS).size).toBe(CUSTOM_LIST_ICON_KEYS.length)
    expect(findListIcons('吉他')).toEqual(['guitar'])
    expect(findListIcons('🎸')).toEqual(['guitar'])
    expect(findListIcons('guitar')).toEqual(['guitar'])
    expect(findListIcons('', 'study')).toContain('reading')
    expect(findListIcons('', 'work')).toContain('computer')
    expect(findListIcons('', 'food')).toContain('bubble-tea')
    expect(findListIcons('猕猴桃', 'food')).toEqual(['kiwi'])
    expect(new Set(findListIcons('音乐')).size).toBe(findListIcons('音乐').length)
    expect(isCustomListIcon('guitar')).toBe(true)
  })

  it('keeps curated categories compact while exposing complete standard categories', () => {
    expect(LIST_ICON_CATEGORIES.map((category) => category.id)).toEqual([
      'common', 'study', 'work', 'emoji', 'people', 'nature', 'food', 'travel',
      'activity', 'objects', 'symbols', 'flags'
    ])
    expect(LIST_ICON_CATEGORY_KEYS.common.length).toBeGreaterThanOrEqual(120)
    expect(LIST_ICON_CATEGORY_KEYS.study.length).toBeGreaterThan(LIST_ICON_CATEGORY_KEYS.common.length)
    expect(LIST_ICON_CATEGORY_KEYS.work.length).toBeGreaterThan(LIST_ICON_CATEGORY_KEYS.common.length)
    expect(LIST_ICON_CATEGORY_KEYS.people.length).toBeGreaterThan(300)
    expect(LIST_ICON_CATEGORY_KEYS.flags.length).toBeGreaterThan(250)
    for (const category of LIST_ICON_CATEGORIES) {
      const keys = LIST_ICON_CATEGORY_KEYS[category.id]
      expect(keys.length).toBeGreaterThanOrEqual(80)
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it('keeps historical keys valid and maps every catalog item to a local asset id', () => {
    for (const legacyKey of ['list', 'work', 'guitar', 'bubble-tea', 'smart-home', 'confetti-ball']) {
      expect(isCustomListIcon(legacyKey)).toBe(true)
    }
    expect(LIST_ICON_META.family.assetId).toBeUndefined()
    expect(LIST_ICON_META.family.emoji).toBe('👨‍👩‍👧‍👦')
    for (const key of LIST_ICON_CATALOG_KEYS) {
      expect(LIST_ICON_META[key].emoji).toBeTruthy()
      expect(LIST_ICON_META[key].assetId).toMatch(/^[a-z0-9-]+$/)
    }
  })
})
