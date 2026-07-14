export const CUSTOM_LIST_ICON_KEYS = [
  'list', 'work', 'personal', 'study', 'fitness', 'wish', 'shopping', 'travel', 'project'
] as const

export type CustomListIconKey = typeof CUSTOM_LIST_ICON_KEYS[number]
export type SystemListIconKey = 'inbox'
export type ListIconKey = CustomListIconKey | SystemListIconKey
export type ListIconTone = 'neutral' | 'red' | 'green' | 'blue' | 'orange' | 'violet'
export type ListIconGlyph = 'List' | 'Inbox' | 'BriefcaseBusiness' | 'House' | 'BookOpen' | 'PersonStanding' | 'Sparkles' | 'ShoppingBag' | 'Plane' | 'FolderKanban'

export const LIST_ICON_META: Record<ListIconKey, { label: string; glyph: ListIconGlyph; tone: ListIconTone }> = {
  list: { label: '普通清单', glyph: 'List', tone: 'neutral' },
  inbox: { label: '收集箱', glyph: 'Inbox', tone: 'blue' },
  work: { label: '工作', glyph: 'BriefcaseBusiness', tone: 'red' },
  personal: { label: '个人', glyph: 'House', tone: 'green' },
  study: { label: '学习', glyph: 'BookOpen', tone: 'blue' },
  fitness: { label: '锻炼', glyph: 'PersonStanding', tone: 'orange' },
  wish: { label: '心愿', glyph: 'Sparkles', tone: 'violet' },
  shopping: { label: '购物', glyph: 'ShoppingBag', tone: 'green' },
  travel: { label: '旅行', glyph: 'Plane', tone: 'blue' },
  project: { label: '项目', glyph: 'FolderKanban', tone: 'violet' }
}

const customIconKeys = new Set<string>(CUSTOM_LIST_ICON_KEYS)

export function isCustomListIcon(value: unknown): value is CustomListIconKey {
  return typeof value === 'string' && customIconKeys.has(value)
}

export function normalizeListIcon(value: unknown, system = false): ListIconKey {
  if (system) return 'inbox'
  return isCustomListIcon(value) ? value : 'list'
}
