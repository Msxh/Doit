import generatedEmojiCatalog from './listEmojiCatalog.generated.json'

const LEGACY_CUSTOM_LIST_ICON_KEYS = [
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
  'cat', 'dog', 'bear', 'fish', 'bird', 'tree', 'leaf', 'sun', 'moon', 'star', 'heart',
  'clipboard', 'bookmark', 'pin', 'alarm', 'timer', 'hourglass', 'repeat', 'flag', 'mail', 'folder', 'key', 'lock', 'shield', 'chart', 'calendar-check', 'notebook', 'paperclip', 'link', 'warning', 'fire',
  'office', 'meeting', 'presentation', 'contract', 'building', 'factory', 'construction', 'palette', 'pen', 'bug', 'analytics', 'database', 'terminal', 'cloud-work', 'wrench', 'gear', 'briefcase', 'invoice',
  'bed', 'bath', 'laundry', 'cleaning', 'cart', 'medicine', 'baby', 'school', 'tea', 'bread', 'icecream', 'burger', 'noodles', 'wine', 'journal', 'art', 'fashion', 'cosmetics', 'tooth', 'soap',
  'grapes', 'melon', 'watermelon', 'orange', 'lemon', 'banana', 'pineapple', 'mango', 'apple', 'pear', 'peach', 'cherries', 'strawberry', 'blueberries', 'kiwi', 'tomato', 'coconut', 'avocado', 'eggplant', 'potato', 'carrot', 'corn', 'pepper', 'cucumber', 'broccoli', 'mushroom', 'peanuts', 'chestnut', 'bread-loaf', 'croissant', 'baguette', 'pretzel', 'pancakes', 'waffle', 'cheese', 'bacon', 'steak', 'shrimp', 'chicken', 'ramen', 'spaghetti', 'curry', 'bento', 'rice', 'dango', 'cookie', 'chocolate', 'popcorn', 'salt', 'sake', 'beer', 'cocktail', 'bubble-tea',
  'yoga', 'gym', 'golf', 'baseball', 'volleyball', 'badminton', 'skate', 'ski', 'surf', 'climb', 'boxing', 'meditation', 'dance', 'trophy', 'skipping', 'fencing',
  'taxi', 'bus', 'subway', 'scooter', 'sailboat', 'station', 'luggage', 'compass', 'ticket', 'globe', 'tent', 'bridge', 'landmark', 'fuel', 'motorcycle', 'helicopter', 'cable-car', 'camping-van',
  'podcast', 'cd', 'record', 'art-palette', 'theater', 'book-open', 'newspaper', 'video-game', 'film-camera', 'tv', 'vhs', 'flashlight',
  'wifi', 'battery', 'plug', 'usb', 'memory', 'hard-drive', 'web', 'code-file', 'ai', 'satellite', 'router', 'qr-code', 'scanner', 'joystick', 'smartwatch', 'tablet', 'drone', 'smart-home',
  'rabbit', 'fox', 'lion', 'monkey', 'butterfly', 'bee', 'cloud', 'rainbow', 'snowflake', 'rain', 'earth', 'ocean', 'cactus', 'mushroom-house', 'cherry-blossom', 'maple-leaf', 'palm-tree', 'turtle', 'whale', 'dolphin', 'owl', 'frog',
  'santa', 'jack-o-lantern', 'christmas-tree', 'sparkler', 'red-envelope', 'lantern', 'moon-cake', 'love-letter', 'wedding', 'birthday-cake', 'valentine', 'four-leaf', 'clover', 'ghost', 'easter-egg', 'confetti-ball'
] as const

export type LegacyCustomListIconKey = typeof LEGACY_CUSTOM_LIST_ICON_KEYS[number]
export type CustomListIconKey = LegacyCustomListIconKey | `emoji-u${string}`
export type SystemListIconKey = 'inbox'
export type ListIconKey = CustomListIconKey | SystemListIconKey
const legacyCustomIconKeySet = new Set<string>(LEGACY_CUSTOM_LIST_ICON_KEYS)
export const CUSTOM_LIST_ICON_KEYS = [
  ...LEGACY_CUSTOM_LIST_ICON_KEYS,
  ...generatedEmojiCatalog.entries
    .map((entry) => entry.key as CustomListIconKey)
    .filter((key) => !legacyCustomIconKeySet.has(key))
] as [CustomListIconKey, ...CustomListIconKey[]]
export type ListIconTone = 'neutral' | 'red' | 'green' | 'blue' | 'orange' | 'violet'
export type ListIconGlyph =
  | 'List' | 'Inbox' | 'BriefcaseBusiness' | 'House' | 'BookOpen' | 'PersonStanding'
  | 'Sparkles' | 'ShoppingBag' | 'Plane' | 'FolderKanban' | 'CalendarDays' | 'WalletCards'
  | 'Utensils' | 'UsersRound' | 'HeartPulse' | 'Headphones' | 'Library' | 'Lightbulb'
  | 'Code2' | 'Camera' | 'Clapperboard' | 'PawPrint' | 'Car' | 'Flower2'

export const LIST_ICON_CATEGORIES = [
  { id: 'common', label: '常用' },
  { id: 'study', label: '学习' },
  { id: 'work', label: '工作' },
  { id: 'emoji', label: '表情' },
  { id: 'people', label: '人物' },
  { id: 'nature', label: '动物与自然' },
  { id: 'food', label: '食物与饮料' },
  { id: 'travel', label: '旅行与地点' },
  { id: 'activity', label: '活动' },
  { id: 'objects', label: '物品' },
  { id: 'symbols', label: '符号' },
  { id: 'flags', label: '旗帜' }
] as const

export type ListIconCategoryId = typeof LIST_ICON_CATEGORIES[number]['id']
type LegacyListIconCategoryId = 'general' | 'work' | 'life' | 'food' | 'activity' | 'travel' | 'media' | 'device' | 'nature' | 'festive'

export interface ListIconMeta {
  label: string
  glyph: ListIconGlyph
  tone: ListIconTone
  emoji?: string
  assetId?: string
  categories?: readonly ListIconCategoryId[]
  category?: LegacyListIconCategoryId
  keywords?: readonly string[]
}

const emoji = (label: string, emoji: string, category: LegacyListIconCategoryId, keywords: readonly string[] = []): ListIconMeta => ({ label, emoji, category, keywords, glyph: 'List', tone: 'neutral' })

type EmojiIconDefinition = readonly [LegacyCustomListIconKey, string, string, LegacyListIconCategoryId, readonly string[]]

const EXTENDED_EMOJI_ICONS = [
  ['clipboard', '剪贴板', '📋', 'general', ['待办', '任务']], ['bookmark', '书签', '🔖', 'general', ['收藏']], ['pin', '图钉', '📌', 'general', ['置顶']], ['alarm', '闹钟', '⏰', 'general', ['提醒']], ['timer', '计时器', '⏲️', 'general', ['倒计时']], ['hourglass', '沙漏', '⌛', 'general', ['时间']], ['repeat', '循环', '🔁', 'general', ['重复']], ['flag', '旗帜', '🚩', 'general', ['标记']], ['mail', '邮件', '✉️', 'general', ['信箱']], ['folder', '文件夹', '📁', 'general', ['目录']], ['key', '钥匙', '🔑', 'general', ['密码']], ['lock', '锁', '🔒', 'general', ['安全']], ['shield', '盾牌', '🛡️', 'general', ['保护']], ['chart', '统计图', '📈', 'general', ['数据']], ['calendar-check', '日历勾选', '📅', 'general', ['日程']], ['notebook', '笔记本', '📓', 'general', ['笔记']], ['paperclip', '回形针', '📎', 'general', ['附件']], ['link', '链接', '🔗', 'general', ['网址']], ['warning', '提醒', '⚠️', 'general', ['警告']], ['fire', '火焰', '🔥', 'general', ['热度']],
  ['office', '办公楼', '🏢', 'work', ['公司']], ['meeting', '会议', '👥', 'work', ['沟通']], ['presentation', '演示', '📊', 'work', ['汇报']], ['contract', '合同', '📝', 'work', ['文档']], ['building', '大楼', '🏬', 'work', ['商业']], ['factory', '工厂', '🏭', 'work', ['制造']], ['construction', '施工', '👷', 'work', ['工程']], ['palette', '调色板', '🎨', 'work', ['设计']], ['pen', '钢笔', '🖊️', 'work', ['写作']], ['bug', '程序错误', '🐛', 'work', ['开发']], ['analytics', '数据分析', '📉', 'work', ['报表']], ['database', '数据库', '🗄️', 'work', ['数据']], ['terminal', '终端', '🧑‍💻', 'work', ['程序']], ['cloud-work', '云服务', '☁️', 'work', ['云端']], ['wrench', '扳手', '🔧', 'work', ['维修']], ['gear', '齿轮', '⚙️', 'work', ['设置']], ['briefcase', '公文包', '💼', 'work', ['职业']], ['invoice', '账单', '🧾', 'work', ['报销']],
  ['bed', '睡眠', '🛏️', 'life', ['床']], ['bath', '洗澡', '🛁', 'life', ['卫浴']], ['laundry', '洗衣', '🧺', 'life', ['衣物']], ['cleaning', '清洁', '🧹', 'life', ['家务']], ['cart', '购物车', '🛒', 'life', ['采购']], ['medicine', '药物', '💊', 'life', ['健康']], ['baby', '宝宝', '👶', 'life', ['儿童']], ['school', '学校', '🏫', 'life', ['教育']], ['tea', '茶', '🍵', 'life', ['饮品']], ['bread', '面包', '🍞', 'life', ['早餐']], ['icecream', '冰淇淋', '🍦', 'life', ['甜品']], ['burger', '汉堡', '🍔', 'life', ['快餐']], ['noodles', '面条', '🍜', 'life', ['餐饮']], ['wine', '红酒', '🍷', 'life', ['饮品']], ['journal', '日记', '📔', 'life', ['记录']], ['art', '艺术', '🖼️', 'life', ['画画']], ['fashion', '服饰', '👗', 'life', ['衣服']], ['cosmetics', '化妆品', '🧴', 'life', ['护肤']], ['tooth', '牙齿', '🦷', 'life', ['口腔']], ['soap', '肥皂', '🧼', 'life', ['洗护']],
  ['grapes', '葡萄', '🍇', 'food', ['水果']], ['melon', '甜瓜', '🍈', 'food', ['水果']], ['watermelon', '西瓜', '🍉', 'food', ['水果']], ['orange', '橘子', '🍊', 'food', ['水果']], ['lemon', '柠檬', '🍋', 'food', ['水果']], ['banana', '香蕉', '🍌', 'food', ['水果']], ['pineapple', '菠萝', '🍍', 'food', ['水果']], ['mango', '芒果', '🥭', 'food', ['水果']], ['apple', '苹果', '🍎', 'food', ['水果']], ['pear', '梨', '🍐', 'food', ['水果']], ['peach', '桃子', '🍑', 'food', ['水果']], ['cherries', '樱桃', '🍒', 'food', ['水果']], ['strawberry', '草莓', '🍓', 'food', ['水果']], ['blueberries', '蓝莓', '🫐', 'food', ['水果']], ['kiwi', '猕猴桃', '🥝', 'food', ['水果']], ['tomato', '番茄', '🍅', 'food', ['蔬菜']], ['coconut', '椰子', '🥥', 'food', ['水果']], ['avocado', '牛油果', '🥑', 'food', ['水果']], ['eggplant', '茄子', '🍆', 'food', ['蔬菜']], ['potato', '土豆', '🥔', 'food', ['蔬菜']], ['carrot', '胡萝卜', '🥕', 'food', ['蔬菜']], ['corn', '玉米', '🌽', 'food', ['蔬菜']], ['pepper', '辣椒', '🌶️', 'food', ['蔬菜']], ['cucumber', '黄瓜', '🥒', 'food', ['蔬菜']], ['broccoli', '西兰花', '🥦', 'food', ['蔬菜']], ['mushroom', '蘑菇', '🍄', 'food', ['蔬菜']], ['peanuts', '花生', '🥜', 'food', ['坚果']], ['chestnut', '栗子', '🌰', 'food', ['坚果']], ['bread-loaf', '吐司', '🥖', 'food', ['面包']], ['croissant', '牛角包', '🥐', 'food', ['面包']], ['baguette', '法棍', '🥖', 'food', ['面包']], ['pretzel', '椒盐卷饼', '🥨', 'food', ['面包']], ['pancakes', '松饼', '🥞', 'food', ['早餐']], ['waffle', '华夫饼', '🧇', 'food', ['早餐']], ['cheese', '奶酪', '🧀', 'food', ['乳制品']], ['bacon', '培根', '🥓', 'food', ['早餐']], ['steak', '牛排', '🥩', 'food', ['肉类']], ['shrimp', '虾', '🦐', 'food', ['海鲜']], ['chicken', '炸鸡', '🍗', 'food', ['肉类']], ['ramen', '拉面', '🍜', 'food', ['面条']], ['spaghetti', '意面', '🍝', 'food', ['面条']], ['curry', '咖喱饭', '🍛', 'food', ['米饭']], ['bento', '便当', '🍱', 'food', ['午餐']], ['rice', '米饭', '🍚', 'food', ['主食']], ['dango', '团子', '🍡', 'food', ['甜点']], ['cookie', '饼干', '🍪', 'food', ['甜点']], ['chocolate', '巧克力', '🍫', 'food', ['甜点']], ['popcorn', '爆米花', '🍿', 'food', ['零食']], ['salt', '盐', '🧂', 'food', ['调料']], ['sake', '清酒', '🍶', 'food', ['饮品']], ['beer', '啤酒', '🍺', 'food', ['饮品']], ['cocktail', '鸡尾酒', '🍸', 'food', ['饮品']], ['bubble-tea', '奶茶', '🧋', 'food', ['饮品']],
  ['yoga', '瑜伽', '🧘', 'activity', ['运动']], ['gym', '健身', '🏋️', 'activity', ['训练']], ['golf', '高尔夫', '⛳', 'activity', ['球类']], ['baseball', '棒球', '⚾', 'activity', ['球类']], ['volleyball', '排球', '🏐', 'activity', ['球类']], ['badminton', '羽毛球', '🏸', 'activity', ['球类']], ['skate', '滑板', '🛹', 'activity', ['运动']], ['ski', '滑雪', '⛷️', 'activity', ['冬季']], ['surf', '冲浪', '🏄', 'activity', ['水上运动']], ['climb', '攀岩', '🧗', 'activity', ['登山']], ['boxing', '拳击', '🥊', 'activity', ['格斗']], ['meditation', '冥想', '🧘‍♀️', 'activity', ['静心']], ['dance', '跳舞', '💃', 'activity', ['舞蹈']], ['trophy', '奖杯', '🏆', 'activity', ['冠军']], ['skipping', '跳绳', '🤾', 'activity', ['训练']], ['fencing', '击剑', '🤺', 'activity', ['运动']],
  ['taxi', '出租车', '🚕', 'travel', ['交通']], ['bus', '公交车', '🚌', 'travel', ['交通']], ['subway', '地铁', '🚇', 'travel', ['交通']], ['scooter', '踏板车', '🛵', 'travel', ['交通']], ['sailboat', '帆船', '⛵', 'travel', ['水路']], ['station', '车站', '🚉', 'travel', ['交通']], ['luggage', '行李箱', '🧳', 'travel', ['旅行']], ['compass', '指南针', '🧭', 'travel', ['导航']], ['ticket', '车票', '🎟️', 'travel', ['票务']], ['globe', '地球', '🌍', 'travel', ['世界']], ['tent', '帐篷', '⛺', 'travel', ['露营']], ['bridge', '桥梁', '🌉', 'travel', ['城市']], ['landmark', '地标', '🗽', 'travel', ['景点']], ['fuel', '加油', '⛽', 'travel', ['汽车']], ['motorcycle', '摩托车', '🏍️', 'travel', ['交通']], ['helicopter', '直升机', '🚁', 'travel', ['飞行']], ['cable-car', '缆车', '🚠', 'travel', ['山地']], ['camping-van', '房车', '🚐', 'travel', ['自驾']],
  ['podcast', '播客', '🎙️', 'media', ['音频']], ['cd', '光盘', '💿', 'media', ['音乐']], ['record', '唱片', '📀', 'media', ['音乐']], ['art-palette', '绘画', '🎨', 'media', ['艺术']], ['theater', '剧院', '🎭', 'media', ['戏剧']], ['book-open', '打开的书', '📖', 'media', ['阅读']], ['newspaper', '报纸', '📰', 'media', ['新闻']], ['video-game', '电子游戏', '🎮', 'media', ['游戏']], ['film-camera', '电影摄影机', '📽️', 'media', ['视频']], ['tv', '电视机', '📺', 'media', ['视频']], ['vhs', '录像带', '📼', 'media', ['收藏']], ['flashlight', '手电筒', '🔦', 'media', ['工具']],
  ['wifi', '无线网络', '📶', 'device', ['网络']], ['battery', '电池', '🔋', 'device', ['电量']], ['plug', '插头', '🔌', 'device', ['充电']], ['usb', 'U盘', '💽', 'device', ['存储']], ['memory', '内存芯片', '🧠', 'device', ['硬件']], ['hard-drive', '硬盘', '🗃️', 'device', ['存储']], ['web', '网页', '🌐', 'device', ['网络']], ['code-file', '代码', '🧑‍💻', 'device', ['编程']], ['ai', '人工智能', '🦾', 'device', ['AI']], ['satellite', '卫星', '🛰️', 'device', ['通信']], ['router', '网络路由', '📡', 'device', ['网络']], ['qr-code', '二维码', '🔳', 'device', ['扫码']], ['scanner', '扫描', '📠', 'device', ['文档']], ['joystick', '摇杆', '🕹️', 'device', ['游戏']], ['smartwatch', '智能手表', '⌚', 'device', ['穿戴']], ['tablet', '平板电脑', '📲', 'device', ['电脑']], ['drone', '无人机', '🛸', 'device', ['飞行']], ['smart-home', '智能家居', '🏠', 'device', ['家居']],
  ['rabbit', '兔子', '🐰', 'nature', ['动物']], ['fox', '狐狸', '🦊', 'nature', ['动物']], ['lion', '狮子', '🦁', 'nature', ['动物']], ['monkey', '猴子', '🐵', 'nature', ['动物']], ['butterfly', '蝴蝶', '🦋', 'nature', ['昆虫']], ['bee', '蜜蜂', '🐝', 'nature', ['昆虫']], ['cloud', '云朵', '☁️', 'nature', ['天气']], ['rainbow', '彩虹', '🌈', 'nature', ['天气']], ['snowflake', '雪花', '❄️', 'nature', ['天气']], ['rain', '下雨', '🌧️', 'nature', ['天气']], ['earth', '地球', '🌏', 'nature', ['自然']], ['ocean', '海浪', '🌊', 'nature', ['海洋']], ['cactus', '仙人掌', '🌵', 'nature', ['植物']], ['mushroom-house', '蘑菇屋', '🍄', 'nature', ['植物']], ['cherry-blossom', '樱花', '🌸', 'nature', ['花朵']], ['maple-leaf', '枫叶', '🍁', 'nature', ['叶子']], ['palm-tree', '棕榈树', '🌴', 'nature', ['植物']], ['turtle', '乌龟', '🐢', 'nature', ['动物']], ['whale', '鲸鱼', '🐳', 'nature', ['海洋']], ['dolphin', '海豚', '🐬', 'nature', ['海洋']], ['owl', '猫头鹰', '🦉', 'nature', ['动物']], ['frog', '青蛙', '🐸', 'nature', ['动物']],
  ['santa', '圣诞老人', '🎅', 'festive', ['圣诞']], ['jack-o-lantern', '南瓜灯', '🎃', 'festive', ['万圣节']], ['christmas-tree', '圣诞树', '🎄', 'festive', ['圣诞']], ['sparkler', '仙女棒', '🎇', 'festive', ['烟花']], ['red-envelope', '红包', '🧧', 'festive', ['春节']], ['lantern', '灯笼', '🏮', 'festive', ['元宵']], ['moon-cake', '月饼', '🥮', 'festive', ['中秋']], ['love-letter', '情书', '💌', 'festive', ['爱情']], ['wedding', '婚礼', '💒', 'festive', ['结婚']], ['birthday-cake', '生日蛋糕', '🎂', 'festive', ['生日']], ['valentine', '爱心礼物', '💝', 'festive', ['情人节']], ['four-leaf', '四叶草', '🍀', 'festive', ['幸运']], ['clover', '三叶草', '☘️', 'festive', ['幸运']], ['ghost', '幽灵', '👻', 'festive', ['万圣节']], ['easter-egg', '彩蛋', '🥚', 'festive', ['节日']], ['confetti-ball', '彩带球', '🎊', 'festive', ['庆祝']]
] satisfies readonly EmojiIconDefinition[]

type ExtendedEmojiIconKey = typeof EXTENDED_EMOJI_ICONS[number][0]
const EXTENDED_LIST_ICON_META = Object.fromEntries(EXTENDED_EMOJI_ICONS.map(([key, label, icon, category, keywords]) => [key, emoji(label, icon, category, keywords)])) as Record<ExtendedEmojiIconKey, ListIconMeta>

const LEGACY_LIST_ICON_META: Record<LegacyCustomListIconKey | SystemListIconKey, ListIconMeta> = {
  ...EXTENDED_LIST_ICON_META,
  list: { label: '普通清单', glyph: 'List', tone: 'neutral', keywords: ['列表'] },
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

const generatedMetaByKey = Object.fromEntries(generatedEmojiCatalog.entries.map((entry) => [entry.key, {
  label: entry.label,
  glyph: 'List' as const,
  tone: 'neutral' as const,
  emoji: entry.emoji,
  assetId: entry.assetId,
  categories: entry.categories as ListIconCategoryId[],
  keywords: entry.keywords
}])) as Record<`emoji-u${string}`, ListIconMeta>

const legacyAssetIds = generatedEmojiCatalog.legacyAssetIds as Record<string, string>
const legacyMetaWithAssets = Object.fromEntries(LEGACY_CUSTOM_LIST_ICON_KEYS.map((key) => [key, {
  ...LEGACY_LIST_ICON_META[key],
  assetId: legacyAssetIds[key]
}])) as Record<LegacyCustomListIconKey, ListIconMeta>

export const LIST_ICON_META = {
  ...legacyMetaWithAssets,
  ...generatedMetaByKey,
  inbox: LEGACY_LIST_ICON_META.inbox
} as Record<ListIconKey, ListIconMeta>

export const LIST_ICON_CATALOG_KEYS = generatedEmojiCatalog.entries.map((entry) => entry.key as CustomListIconKey)
export const LIST_ICON_CATEGORY_KEYS = generatedEmojiCatalog.categoryKeys as Record<ListIconCategoryId, CustomListIconKey[]>

const customIconKeys = new Set<string>(CUSTOM_LIST_ICON_KEYS)

export function isCustomListIcon(value: unknown): value is CustomListIconKey {
  return typeof value === 'string' && customIconKeys.has(value)
}

export function findListIcons(query = '', category: ListIconCategoryId = 'common'): CustomListIconKey[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('zh-CN')
  if (!normalizedQuery) return [...LIST_ICON_CATEGORY_KEYS[category]]

  return generatedEmojiCatalog.entries
    .filter((entry) => [entry.key, entry.label, entry.emoji, ...entry.keywords]
      .join(' ')
      .toLocaleLowerCase('zh-CN')
      .includes(normalizedQuery))
    .map((entry) => entry.key as CustomListIconKey)
}

export function normalizeListIcon(value: unknown, system = false): ListIconKey {
  if (system) return 'inbox'
  return isCustomListIcon(value) ? value : 'list'
}
