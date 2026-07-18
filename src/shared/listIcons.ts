export const CUSTOM_LIST_ICON_KEYS = [
  'list', 'work', 'personal', 'study', 'fitness', 'wish', 'shopping', 'travel', 'project',
  'calendar', 'finance', 'food', 'family', 'health', 'music', 'reading', 'idea',
  'coding', 'camera', 'movie', 'pet', 'car', 'garden',
  'guitar', 'backpack', 'dress-shoe', 'sneaker', 'hiking-boot', 'heels', 'sandal', 'crown',
  'bouquet', 'top-hat', 'graduation-cap', 'baseball-cap', 'safety-helmet', 'medal', 'ring',
  'lipstick', 'handbag', 'watch', 'glasses', 'umbrella', 'gift', 'party', 'balloon',
  'soccer', 'basketball', 'tennis', 'swim', 'bike', 'run', 'mountain', 'camping',
  'airplane', 'train', 'ship', 'hotel', 'map', 'beach', 'passport', 'rocket',
  'coffee', 'cake', 'pizza', 'sushi', 'fruit', 'cook', 'plant', 'flower',
  'diamond', 'bell', 'speaker-muted', 'speaker', 'megaphone', 'music-note', 'microphone',
  'radio', 'saxophone', 'piano', 'trumpet', 'violin', 'drum', 'game', 'headset',
  'phone', 'mobile', 'computer', 'laptop', 'printer', 'keyboard', 'mouse', 'disk',
  'calculator', 'camera-video', 'film', 'television', 'controller', 'search', 'robot',
  'toolbox', 'hammer', 'microscope', 'telescope', 'lightning', 'target', 'checkmark',
  'cat', 'dog', 'bear', 'fish', 'bird', 'tree', 'leaf', 'sun', 'moon', 'star', 'heart'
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

export const LIST_ICON_CATEGORIES = [
  { id: 'all', label: '全部图标', symbol: '◷' },
  { id: 'general', label: '常用', symbol: '☺' },
  { id: 'work', label: '工作', symbol: '🧰' },
  { id: 'life', label: '生活', symbol: '🎒' },
  { id: 'activity', label: '运动', symbol: '⚽' },
  { id: 'travel', label: '出行', symbol: '🚆' },
  { id: 'media', label: '影音音乐', symbol: '🎵' },
  { id: 'device', label: '设备工具', symbol: '💻' },
  { id: 'nature', label: '自然宠物', symbol: '🐼' }
] as const

export type ListIconCategoryId = typeof LIST_ICON_CATEGORIES[number]['id']
type CustomListIconCategoryId = Exclude<ListIconCategoryId, 'all'>

export interface ListIconMeta {
  label: string
  glyph: ListIconGlyph
  tone: ListIconTone
  emoji?: string
  category?: CustomListIconCategoryId
  keywords?: readonly string[]
}

const emoji = (label: string, emoji: string, category: CustomListIconCategoryId, keywords: readonly string[] = []): ListIconMeta => ({ label, emoji, category, keywords, glyph: 'List', tone: 'neutral' })

export const LIST_ICON_META: Record<ListIconKey, ListIconMeta> = {
  list: { label: '普通清单', glyph: 'List', tone: 'neutral', emoji: '☰', category: 'general', keywords: ['列表'] },
  inbox: { label: '收集箱', glyph: 'Inbox', tone: 'blue' },
  work: emoji('工作', '💼', 'general', ['职业', '办公']),
  personal: emoji('个人', '🏡', 'life', ['家庭', '生活']),
  study: emoji('学习', '📖', 'general', ['读书', '课程']),
  fitness: emoji('锻炼', '🏃', 'activity', ['跑步', '运动']),
  wish: emoji('心愿', '🦄', 'general', ['愿望']),
  shopping: emoji('购物', '🛍️', 'life', ['商店']),
  travel: emoji('旅行', '✈️', 'travel', ['旅游']),
  project: emoji('项目', '🗂️', 'general', ['项目管理']),
  calendar: emoji('日程', '🗓️', 'general', ['日期']),
  finance: emoji('财务', '💳', 'life', ['账单', '钱']),
  food: emoji('餐饮', '🍜', 'life', ['吃饭', '美食']),
  family: emoji('家庭', '👨‍👩‍👧‍👦', 'life', ['家人']),
  health: emoji('健康', '❤️', 'life', ['医疗']),
  music: emoji('音乐', '🎧', 'media', ['听歌']),
  reading: emoji('阅读', '📚', 'general', ['书籍']),
  idea: emoji('灵感', '💡', 'general', ['想法']),
  coding: emoji('开发', '💻', 'device', ['编程', '代码']),
  camera: emoji('摄影', '📷', 'media', ['照片']),
  movie: emoji('影视', '🎬', 'media', ['电影']),
  pet: emoji('宠物', '🐾', 'nature', ['动物']),
  car: emoji('出行', '🚗', 'travel', ['汽车']),
  garden: emoji('园艺', '🌱', 'nature', ['植物']),
  guitar: emoji('吉他', '🎸', 'media', ['乐器']),
  backpack: emoji('背包', '🎒', 'life', ['书包']),
  'dress-shoe': emoji('皮鞋', '👞', 'life', ['鞋子']),
  sneaker: emoji('运动鞋', '👟', 'activity', ['鞋子']),
  'hiking-boot': emoji('登山靴', '🥾', 'activity', ['鞋子', '徒步']),
  heels: emoji('高跟鞋', '👠', 'life', ['鞋子']),
  sandal: emoji('凉鞋', '🩴', 'life', ['鞋子']),
  crown: emoji('皇冠', '👑', 'life', ['奖励']),
  bouquet: emoji('花束', '💐', 'life', ['鲜花']),
  'top-hat': emoji('礼帽', '🎩', 'life', ['帽子']),
  'graduation-cap': emoji('学士帽', '🎓', 'general', ['毕业']),
  'baseball-cap': emoji('棒球帽', '🧢', 'life', ['帽子']),
  'safety-helmet': emoji('安全帽', '⛑️', 'work', ['工程', '施工']),
  medal: emoji('奖牌', '🏅', 'activity', ['奖励']),
  ring: emoji('戒指', '💍', 'life', ['首饰']),
  lipstick: emoji('口红', '💄', 'life', ['化妆']),
  handbag: emoji('手提包', '👜', 'life', ['包']),
  watch: emoji('手表', '⌚', 'life', ['时间']),
  glasses: emoji('眼镜', '👓', 'life', ['阅读']),
  umbrella: emoji('雨伞', '☂️', 'life', ['天气']),
  gift: emoji('礼物', '🎁', 'life', ['生日']),
  party: emoji('庆祝', '🎉', 'life', ['派对']),
  balloon: emoji('气球', '🎈', 'life', ['派对']),
  soccer: emoji('足球', '⚽', 'activity', ['球类']),
  basketball: emoji('篮球', '🏀', 'activity', ['球类']),
  tennis: emoji('网球', '🎾', 'activity', ['球类']),
  swim: emoji('游泳', '🏊', 'activity', ['水上运动']),
  bike: emoji('骑行', '🚴', 'activity', ['自行车']),
  run: emoji('跑步', '🏃‍♀️', 'activity', ['锻炼']),
  mountain: emoji('登山', '⛰️', 'activity', ['徒步']),
  camping: emoji('露营', '⛺', 'activity', ['帐篷']),
  airplane: emoji('飞机', '✈️', 'travel', ['旅行']),
  train: emoji('火车', '🚆', 'travel', ['高铁']),
  ship: emoji('轮船', '🚢', 'travel', ['邮轮']),
  hotel: emoji('酒店', '🏨', 'travel', ['住宿']),
  map: emoji('地图', '🗺️', 'travel', ['导航']),
  beach: emoji('海滩', '🏖️', 'travel', ['度假']),
  passport: emoji('护照', '🛂', 'travel', ['签证']),
  rocket: emoji('火箭', '🚀', 'travel', ['启动']),
  coffee: emoji('咖啡', '☕', 'life', ['饮品']),
  cake: emoji('蛋糕', '🍰', 'life', ['甜点']),
  pizza: emoji('披萨', '🍕', 'life', ['美食']),
  sushi: emoji('寿司', '🍣', 'life', ['美食']),
  fruit: emoji('水果', '🍎', 'life', ['饮食']),
  cook: emoji('烹饪', '👩‍🍳', 'life', ['做饭']),
  plant: emoji('盆栽', '🪴', 'nature', ['植物']),
  flower: emoji('鲜花', '🌷', 'nature', ['植物']),
  diamond: emoji('钻石', '💎', 'life', ['珠宝']),
  bell: emoji('铃铛', '🔔', 'media', ['提醒']),
  'speaker-muted': emoji('静音', '🔇', 'media', ['声音']),
  speaker: emoji('扬声器', '🔊', 'media', ['声音']),
  megaphone: emoji('扩音器', '📣', 'media', ['广播']),
  'music-note': emoji('音符', '🎵', 'media', ['音乐']),
  microphone: emoji('麦克风', '🎙️', 'media', ['录音']),
  radio: emoji('收音机', '📻', 'media', ['电台']),
  saxophone: emoji('萨克斯', '🎷', 'media', ['乐器']),
  piano: emoji('钢琴', '🎹', 'media', ['乐器']),
  trumpet: emoji('小号', '🎺', 'media', ['乐器']),
  violin: emoji('小提琴', '🎻', 'media', ['乐器']),
  drum: emoji('鼓', '🥁', 'media', ['乐器']),
  game: emoji('游戏', '🎮', 'media', ['手柄']),
  headset: emoji('耳机', '🎧', 'media', ['音乐']),
  phone: emoji('电话', '☎️', 'device', ['座机']),
  mobile: emoji('手机', '📱', 'device', ['移动']),
  computer: emoji('台式机', '🖥️', 'device', ['电脑']),
  laptop: emoji('笔记本电脑', '💻', 'device', ['电脑']),
  printer: emoji('打印机', '🖨️', 'device', ['打印']),
  keyboard: emoji('键盘', '⌨️', 'device', ['输入']),
  mouse: emoji('鼠标', '🖱️', 'device', ['输入']),
  disk: emoji('软盘', '💾', 'device', ['保存']),
  calculator: emoji('计算器', '🧮', 'device', ['计算']),
  'camera-video': emoji('摄像机', '🎥', 'media', ['视频']),
  film: emoji('胶片', '🎞️', 'media', ['电影']),
  television: emoji('电视', '📺', 'media', ['视频']),
  controller: emoji('游戏机', '🕹️', 'media', ['游戏']),
  search: emoji('搜索', '🔎', 'device', ['查找']),
  robot: emoji('机器人', '🤖', 'device', ['AI']),
  toolbox: emoji('工具箱', '🧰', 'work', ['工具']),
  hammer: emoji('锤子', '🔨', 'work', ['维修']),
  microscope: emoji('显微镜', '🔬', 'device', ['科学']),
  telescope: emoji('望远镜', '🔭', 'device', ['科学']),
  lightning: emoji('闪电', '⚡', 'general', ['快速']),
  target: emoji('目标', '🎯', 'general', ['计划']),
  checkmark: emoji('完成', '✅', 'general', ['任务']),
  cat: emoji('猫咪', '🐱', 'nature', ['宠物']),
  dog: emoji('小狗', '🐶', 'nature', ['宠物']),
  bear: emoji('熊猫', '🐼', 'nature', ['动物']),
  fish: emoji('鱼', '🐟', 'nature', ['动物']),
  bird: emoji('小鸟', '🐦', 'nature', ['动物']),
  tree: emoji('树木', '🌳', 'nature', ['植物']),
  leaf: emoji('叶子', '🍃', 'nature', ['植物']),
  sun: emoji('太阳', '☀️', 'nature', ['天气']),
  moon: emoji('月亮', '🌙', 'nature', ['夜晚']),
  star: emoji('星星', '⭐', 'nature', ['收藏']),
  heart: emoji('爱心', '💗', 'life', ['喜欢'])
}

const customIconKeys = new Set<string>(CUSTOM_LIST_ICON_KEYS)

export function isCustomListIcon(value: unknown): value is CustomListIconKey {
  return typeof value === 'string' && customIconKeys.has(value)
}

export function findListIcons(query = '', category: ListIconCategoryId = 'all'): CustomListIconKey[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('zh-CN')
  return CUSTOM_LIST_ICON_KEYS.filter((key) => {
    const meta = LIST_ICON_META[key]
    if (category !== 'all' && meta.category !== category) return false
    if (!normalizedQuery) return true
    return [key, meta.label, meta.emoji ?? '', ...(meta.keywords ?? [])]
      .join(' ')
      .toLocaleLowerCase('zh-CN')
      .includes(normalizedQuery)
  })
}

export function normalizeListIcon(value: unknown, system = false): ListIconKey {
  if (system) return 'inbox'
  return isCustomListIcon(value) ? value : 'list'
}
