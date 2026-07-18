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

export const LIST_ICON_META: Record<ListIconKey, { label: string; glyph: ListIconGlyph; tone: ListIconTone; emoji?: string }> = {
  list: { label: '普通清单', glyph: 'List', tone: 'neutral', emoji: '☰' },
  inbox: { label: '收集箱', glyph: 'Inbox', tone: 'blue' },
  work: { label: '工作', glyph: 'BriefcaseBusiness', tone: 'red', emoji: '💼' },
  personal: { label: '个人', glyph: 'House', tone: 'green', emoji: '🏡' },
  study: { label: '学习', glyph: 'BookOpen', tone: 'blue', emoji: '📖' },
  fitness: { label: '锻炼', glyph: 'PersonStanding', tone: 'orange', emoji: '🏃' },
  wish: { label: '心愿', glyph: 'Sparkles', tone: 'violet', emoji: '🦄' },
  shopping: { label: '购物', glyph: 'ShoppingBag', tone: 'green', emoji: '🛍️' },
  travel: { label: '旅行', glyph: 'Plane', tone: 'blue', emoji: '✈️' },
  project: { label: '项目', glyph: 'FolderKanban', tone: 'violet', emoji: '🗂️' },
  calendar: { label: '日程', glyph: 'CalendarDays', tone: 'blue', emoji: '🗓️' },
  finance: { label: '财务', glyph: 'WalletCards', tone: 'green', emoji: '💳' },
  food: { label: '餐饮', glyph: 'Utensils', tone: 'orange', emoji: '🍜' },
  family: { label: '家庭', glyph: 'UsersRound', tone: 'red', emoji: '👨‍👩‍👧‍👦' },
  health: { label: '健康', glyph: 'HeartPulse', tone: 'red', emoji: '❤️' },
  music: { label: '音乐', glyph: 'Headphones', tone: 'violet', emoji: '🎧' },
  reading: { label: '阅读', glyph: 'Library', tone: 'blue', emoji: '📚' },
  idea: { label: '灵感', glyph: 'Lightbulb', tone: 'orange', emoji: '💡' },
  coding: { label: '开发', glyph: 'Code2', tone: 'blue', emoji: '💻' },
  camera: { label: '摄影', glyph: 'Camera', tone: 'violet', emoji: '📷' },
  movie: { label: '影视', glyph: 'Clapperboard', tone: 'red', emoji: '🎬' },
  pet: { label: '宠物', glyph: 'PawPrint', tone: 'orange', emoji: '🐾' },
  car: { label: '出行', glyph: 'Car', tone: 'blue', emoji: '🚗' },
  garden: { label: '园艺', glyph: 'Flower2', tone: 'green', emoji: '🌱' }
}

const customIconKeys = new Set<string>(CUSTOM_LIST_ICON_KEYS)

export function isCustomListIcon(value: unknown): value is CustomListIconKey {
  return typeof value === 'string' && customIconKeys.has(value)
}

export function normalizeListIcon(value: unknown, system = false): ListIconKey {
  if (system) return 'inbox'
  return isCustomListIcon(value) ? value : 'list'
}
