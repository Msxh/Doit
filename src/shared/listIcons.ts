export const CUSTOM_LIST_ICON_KEYS = [
  'list', 'work', 'personal', 'study', 'fitness', 'wish', 'shopping', 'travel', 'project',
  'calendar', 'finance', 'food', 'family', 'health', 'music', 'reading', 'idea',
  'coding', 'camera', 'movie', 'pet', 'car', 'garden'
] as const

export type CustomListIconKey = typeof CUSTOM_LIST_ICON_KEYS[number]
export type SystemListIconKey = 'inbox'
export type ListIconKey = CustomListIconKey | SystemListIconKey
export type ListIconTone = 'neutral' | 'red' | 'green' | 'blue' | 'orange' | 'violet'
export type ListIconGlyph =
  | 'List' | 'Inbox' | 'BriefcaseBusiness' | 'House' | 'BookOpen' | 'PersonStanding'
  | 'Sparkles' | 'ShoppingBag' | 'Plane' | 'FolderKanban' | 'CalendarDays' | 'WalletCards'
  | 'Utensils' | 'UsersRound' | 'HeartPulse' | 'Headphones' | 'Library' | 'Lightbulb'
  | 'Code2' | 'Camera' | 'Clapperboard' | 'PawPrint' | 'Car' | 'Flower2'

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
  project: { label: '项目', glyph: 'FolderKanban', tone: 'violet' },
  calendar: { label: '日程', glyph: 'CalendarDays', tone: 'blue' },
  finance: { label: '财务', glyph: 'WalletCards', tone: 'green' },
  food: { label: '餐饮', glyph: 'Utensils', tone: 'orange' },
  family: { label: '家庭', glyph: 'UsersRound', tone: 'red' },
  health: { label: '健康', glyph: 'HeartPulse', tone: 'red' },
  music: { label: '音乐', glyph: 'Headphones', tone: 'violet' },
  reading: { label: '阅读', glyph: 'Library', tone: 'blue' },
  idea: { label: '灵感', glyph: 'Lightbulb', tone: 'orange' },
  coding: { label: '开发', glyph: 'Code2', tone: 'blue' },
  camera: { label: '摄影', glyph: 'Camera', tone: 'violet' },
  movie: { label: '影视', glyph: 'Clapperboard', tone: 'red' },
  pet: { label: '宠物', glyph: 'PawPrint', tone: 'orange' },
  car: { label: '出行', glyph: 'Car', tone: 'blue' },
  garden: { label: '园艺', glyph: 'Flower2', tone: 'green' }
}

const customIconKeys = new Set<string>(CUSTOM_LIST_ICON_KEYS)

export function isCustomListIcon(value: unknown): value is CustomListIconKey {
  return typeof value === 'string' && customIconKeys.has(value)
}

export function normalizeListIcon(value: unknown, system = false): ListIconKey {
  if (system) return 'inbox'
  return isCustomListIcon(value) ? value : 'list'
}
