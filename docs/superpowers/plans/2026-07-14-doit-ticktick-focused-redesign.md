# Doit 滴答式聚焦桌面重设计 Implementation Plan

> **For implementation:** Execute the checked steps directly unless the user explicitly requests an execution skill or delegated workers. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把现有硬三栏 Doit 桌面端重构为已确认的 C 聚焦式布局，并加入滴答风格彩色清单图标、右侧模态轻抽屉、任务快捷菜单和全局一致的彩色优先级语义。

**Architecture:** 以 `App` 为壳层编排器，新增一级 `ActivityRail`，把现有 `Sidebar` 收敛为任务模块导航，并用 store 保存上次任务位置。共享层集中定义 `ListIconKey`、`LIST_ICON_META` 和 `PRIORITY_META`；数据库继续复用已有 `lists.icon` 列。任务更多菜单使用 body portal + fixed 定位，详情继续复用现有 task/note 编辑逻辑但改为模态覆盖抽屉。

**Tech Stack:** Electron 42、React 19、TypeScript 5.9、SQLite/better-sqlite3、TanStack Query、Zustand、dnd-kit、Vitest、Testing Library、CSS。

**Spec:** `docs/superpowers/specs/2026-07-14-doit-ticktick-focused-redesign-design.md`

**Repository constraints:** `D:\dida` 不是 Git 仓库，不创建 worktree、不安排 commit。遵循项目规则，不采用 TDD；先实现再补测试。除非用户再次明确要求，本计划执行阶段不运行 compile/build/package/install/launch，自动化验证命令由用户手动执行。

---

## File map

### Shared contracts and metadata

- Create `src/shared/listIcons.ts`: 图标 key 白名单、元数据、运行时规范化和默认回退。
- Create `src/shared/priority.ts`: 全局优先级 label、token、rank 的单一来源。
- Modify `src/shared/types.ts`: 收窄 `ListDTO.icon`，给 create/update 输入加入 icon。
- Create `src/renderer/taskDates.ts`: 任务菜单与详情共用的本地全天日期 patch helper。

### Persistence and IPC

- Modify `electron/database.ts`: create/update/read 持久化 icon，并在服务层验证和回退。
- Modify `electron/listSchemas.ts`: create/update icon schema。
- Modify `electron/preload.ts`: 签名随 shared contracts 自动收敛，无新 channel。
- Modify `electron/database.test.ts`、`electron/listSchemas.test.ts`: 图标全生命周期、inbox 保护、未知值回退。

### Shell and navigation

- Create `src/renderer/components/ActivityRail.tsx`: 一级任务/四象限/日历/搜索/设置图标轨。
- Create `src/renderer/components/ActivityRail.test.tsx`: 排序、当前项、搜索/设置事件和 ARIA。
- Modify `src/renderer/components/Sidebar.tsx`: 只负责任务模块导航，使用语义图标，底部固定已完成/回收站。
- Modify `src/renderer/components/Sidebar.test.tsx`: 新层级、图标、滚动/底部结构。
- Modify `src/renderer/components/TitleBar.tsx`: 36px 顶栏和拖拽/no-drag 区。
- Create `src/renderer/components/TitleBar.test.tsx`: 拖拽边界和窗口/搜索按钮交互结构。
- Modify `src/renderer/store.ts`: 保存上次任务 view/listId，并提供返回任务模块动作。
- Modify `src/renderer/store.test.ts`: 模块切换位置保持。
- Modify `src/renderer/App.tsx`: 新 shell、模块显示矩阵、响应式任务导航和 openEntity 回写。

### Task workspace and interaction

- Create `src/renderer/components/ListIcon.tsx`: 统一渲染清单语义 glyph 与 tone。
- Create `src/renderer/components/TaskActionsMenu.tsx`: 日期、优先级和现有任务动作菜单。
- Create `src/renderer/components/FloatingMenu.tsx`: portal、flip/shift、滚动重定位和键盘行为。
- Create matching component tests for icon/menu/positioning.
- Modify `src/renderer/components/ListPane.tsx`: 40px 行、优先级色、三点菜单和焦点锚点。
- Modify `src/renderer/components/DetailPanel.tsx`: 模态覆盖抽屉和 task/note/status 内容矩阵。
- Modify `src/renderer/components/ListSettingsDialog.tsx`: 图标选择器与预览。

### Cross-view presentation

- Modify `BoardView.tsx`、`TimelineView.tsx`、`QuadrantView.tsx`、`SearchResultsView.tsx`、`SearchDialog.tsx`、`CalendarView.tsx`: 统一优先级元数据和新排版语义。
- Modify `src/renderer/styles.css`: 36/48/210 shell、聚焦工作表面、覆盖导航、轻抽屉、菜单、图标和跨视图样式。

---

## Chunk 1: 图标契约、优先级元数据与日期 helper

### Task 1: 建立清单图标单一契约

**Files:**
- Create: `src/shared/listIcons.ts`
- Modify: `src/shared/types.ts`
- Modify: `src/renderer/components/ListSettingsDialog.tsx`
- Modify: `src/renderer/components/ListSettingsDialog.test.tsx`
- Test: `src/shared/listIcons.test.ts`

- [ ] **Step 1:** 在 `listIcons.ts` 定义并导出：

```ts
export const CUSTOM_LIST_ICON_KEYS = ['list', 'work', 'personal', 'study', 'fitness', 'wish', 'shopping', 'travel', 'project'] as const
export type CustomListIconKey = typeof CUSTOM_LIST_ICON_KEYS[number]
export type SystemListIconKey = 'inbox'
export type ListIconKey = CustomListIconKey | SystemListIconKey
export type ListIconTone = 'neutral' | 'red' | 'green' | 'blue' | 'orange' | 'violet'

export const LIST_ICON_META: Record<ListIconKey, { label: string; glyph: string; tone: ListIconTone }> = {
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
}
export function normalizeListIcon(value: unknown, system = false): ListIconKey
export function isCustomListIcon(value: unknown): value is CustomListIconKey
```

- [ ] **Step 2:** 约定 `normalizeListIcon('inbox', true) === 'inbox'`；系统行遇到未知值也回退 `inbox`；未知自定义值回退 `list`；自定义输入永不接受 `inbox`。
- [ ] **Step 3:** 在 `types.ts` 导入/再导出 icon types；把 `ListDTO.icon` 改为 `ListIconKey`，`CreateListInput.icon` 改为必填 `CustomListIconKey`。
- [ ] **Step 4:** 在图标选择器尚未于 Task 14 落地前，先让 `ListSettingsDialog` 的 create payload 明确传 `icon: 'list'`；同步更新其测试以及所有 `CreateListInput` / `ListDTO` fixture、数据库 helper 和创建调用。
- [ ] **Step 5:** 用 `rg -n "CreateListInput|lists\.create\(|createList\(" src electron` 检查旧调用，确保 Chunk 1 末尾不存在缺少 icon 的类型断裂。
- [ ] **Step 6:** 补纯函数测试，覆盖每个 key、glyph/tone、系统 inbox、未知系统值和未知自定义值。

### Task 2: 持久化 icon 并闭合输入验证

**Files:**
- Modify: `electron/listSchemas.ts`
- Modify: `electron/database.ts`
- Modify: `electron/listSchemas.test.ts`
- Modify: `electron/database.test.ts`

- [ ] **Step 1:** `createListSchema` 增加必填 `icon: z.enum(CUSTOM_LIST_ICON_KEYS)`；update partial 自动继承。
- [ ] **Step 2:** `createList()` INSERT 使用 `config.icon`，不再写死 `'list'`。
- [ ] **Step 3:** `updateList()` 合并并更新 icon；系统 inbox 继续拒绝编辑。
- [ ] **Step 4:** `validateListConfiguration()` 调用 `isCustomListIcon()`，让绕过 IPC 的数据库调用同样被拒绝。
- [ ] **Step 5:** `hydrateList()` 使用 `normalizeListIcon(row.icon, Boolean(row.system))`，确保 inbox 不降级、未知旧值安全回退。
- [ ] **Step 6:** 数据库测试覆盖 create → update → close/reopen read-back、非法 icon、旧 list、系统 inbox 和 raw 未知值；raw 未知自定义值 hydrate 为 `list` 后，普通 update 必须把规范化后的 `list` 写回数据库。

### Task 3: 建立全局优先级元数据

**Files:**
- Create: `src/shared/priority.ts`
- Create: `src/shared/priority.test.ts`
- Modify: `src/renderer/components/ListPane.tsx`
- Create: `src/renderer/components/ListPane.test.tsx`
- Modify: `src/renderer/components/BoardView.tsx`
- Modify: `src/renderer/components/BoardView.test.tsx`

- [ ] **Step 1:** 定义 `PRIORITY_META: Record<Priority, { label: string; token: string; rank: number }>`，high/medium/low/none 分别使用现有 priority token 与 muted token。
- [ ] **Step 2:** 导出 `priorityClass(priority)` 或等价稳定 helper，避免组件拼接不一致。
- [ ] **Step 3:** 本 Chunk 只把 `ListPane.priorityRank` 与 Board 列配置的 label/rank 迁移到 shared，并更新对应测试；其它视图的视觉消费统一留给 Task 15，避免超出本段文件边界。
- [ ] **Step 4:** 补元数据完整性和顺序测试。

### Task 4: 提取全天任务日期 patch

**Files:**
- Create: `src/renderer/taskDates.ts`
- Create: `src/renderer/taskDates.test.ts`
- Modify: `src/renderer/components/DetailPanel.tsx`

- [ ] **Step 1:** 定义 `DateShortcutKind = 'today' | 'tomorrow' | 'next-week'`，实现 `localDateToEndIso(day, timeZone)`、`nextWeekStart(now, weekStartsOn, timeZone)` 和 `buildAllDayPatch(day, timeZone)`；当前 settings 模型没有时区字段，运行时统一使用 `Intl.DateTimeFormat().resolvedOptions().timeZone`，纯函数测试再显式注入固定 IANA 时区。
- [ ] **Step 2:** 实现 `buildDateShortcutPatch(kind, now, weekStartsOn, timeZone)`；today/tomorrow/next-week 按目标时区的日历日计算，禁止用固定 24 小时毫秒偏移；实现 `clearTaskDatePatch()` 返回 `allDay=false` 且 localDate/startAt/dueAt 为 null。
- [ ] **Step 3:** 让 DetailPanel 的日期选择和切换到全天复用 `buildAllDayPatch()`；从全天切回定时只设置 `allDay=false`、`localDate=null`，保留已有 `dueAt`，不得误用 `clearTaskDatePatch()` 清空日期。删除组件内重复 `localDateToEndIso`。
- [ ] **Step 4:** 使用固定 `now` 与显式 `timeZone` 覆盖 today/tomorrow、周日/周一 weekStartsOn、下周跨月、DST 前后、选择日期和清除字段测试。

### Chunk 1 review checklist

- [ ] icon key 只有一个 shared 来源，inbox 不降级。
- [ ] 数据库与 IPC 都拒绝非法自定义 icon。
- [ ] 所有优先级消费共享元数据。
- [ ] 日期 helper 输出符合规格字段矩阵。

User-run verification:

```powershell
pnpm test -- src/shared/listIcons.test.ts src/shared/priority.test.ts src/renderer/taskDates.test.ts electron/listSchemas.test.ts electron/database.test.ts src/renderer/components/ListSettingsDialog.test.tsx src/renderer/components/ListPane.test.tsx src/renderer/components/BoardView.test.tsx
pnpm typecheck
```

---

## Chunk 2: C 版应用外壳与模态轻抽屉

### Task 5: 实现一级 ActivityRail

**Files:**
- Create: `src/renderer/components/ActivityRail.tsx`
- Create: `src/renderer/components/ActivityRail.test.tsx`
- Modify: `src/renderer/App.tsx`

- [ ] **Step 1:** 定义 props：active module、onTasks、onQuadrant、onCalendar、onSearch、onSettings。
- [ ] **Step 2:** 渲染 48px 语义图标轨：Doit 标识；任务/四象限/日历；底部搜索/设置。
- [ ] **Step 3:** 当前模块使用 `aria-current="page"`，全部图标按钮提供中文 aria-label 和 tooltip。
- [ ] **Step 4:** App 把 ActivityRail 放在 workspace 第一列，任务模块外不渲染 Sidebar。
- [ ] **Step 5:** 测试按钮顺序、事件和互斥当前项。

### Task 6: 把 Sidebar 收敛为任务导航栏

**Files:**
- Modify: `src/renderer/components/Sidebar.tsx`
- Modify: `src/renderer/components/Sidebar.test.tsx`
- Create: `src/renderer/components/ListIcon.tsx`
- Create: `src/renderer/components/ListIcon.test.tsx`

- [ ] **Step 1:** 移除 Sidebar 内四象限/日历与设置，保留今天、最近 7 天、收集箱、任务、文件夹/清单、已完成、回收站。
- [ ] **Step 2:** 容器拆成 scroll body 和 fixed footer，保证低高度不重叠。
- [ ] **Step 3:** 用 `ListIcon` 替换颜色点；ListIcon 只消费 `LIST_ICON_META`，同时输出可读 title/aria-hidden 组合。
- [ ] **Step 4:** 保留清单编辑/删除菜单和文件夹展开逻辑。
- [ ] **Step 5:** 更新测试覆盖图标 glyph、计数、底部结构、菜单焦点和现有事件。

### Task 7: 保存任务模块位置并实现模块矩阵

**Files:**
- Modify: `src/renderer/store.ts`
- Create or modify: `src/renderer/store.test.ts`
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/entityRouting.ts`

- [ ] **Step 1:** store 增加 `{ lastTaskView, lastTaskListId }`；只有任务域 view 更新它，quadrant/calendar/search/settings 不覆盖。
- [ ] **Step 2:** 增加 `openTaskModule()` 恢复上次任务位置。
- [ ] **Step 3:** App 按规格状态表：tasks 显示 Sidebar；quadrant/calendar 隐藏 Sidebar 并占满 rail 右侧。
- [ ] **Step 4:** 搜索取消回到触发前模块；搜索/提醒选择调用 openEntity 并更新 lastTask 位置。
- [ ] **Step 5:** 目标清单 refetch 后不存在时回退 all + Toast，不打开空抽屉。
- [ ] **Step 6:** store/entity routing 测试覆盖任务位置保持；`App.test.tsx` 集成覆盖 tasks 显示 Sidebar、quadrant/calendar 隐藏、返回任务恢复 view/listId、搜索取消和设置关闭保留原模块、搜索/提醒 `openEntity`、失效清单回退 all + Toast 且不打开抽屉。

### Task 8: 压缩 TitleBar 与拖拽区

**Files:**
- Modify: `src/renderer/components/TitleBar.tsx`
- Modify: `src/renderer/styles.css`
- Create: `src/renderer/components/TitleBar.test.tsx`

- [ ] **Step 1:** TitleBar 高度改为 36px；品牌/空白区 drag，搜索/按钮 no-drag。
- [ ] **Step 2:** 搜索使用浅灰无描边表面，保留 Ctrl+K 和窗口控制。
- [ ] **Step 3:** 删除旧 title context 占位对列宽的强耦合。
- [ ] **Step 4:** 检查最大化、最小化和搜索点击区域不落入 drag region。
- [ ] **Step 5:** 组件测试断言 drag/no-drag 类名边界、搜索事件与三个窗口控制事件；手工验收逐个点击搜索、最小化、最大化/还原、关闭，确保不触发窗口拖动。

### Task 9: 实现 960–1179px 覆盖导航

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/components/Sidebar.tsx`
- Modify: `src/renderer/styles.css`
- Test: `src/renderer/App.test.tsx`

- [ ] **Step 1:** 使用 `matchMedia('(max-width: 1179px)')` 建立会话内 navOpen 状态，不持久化；每次媒体条件变化都把 navOpen 重置为 false，再按当前宽度采用常驻或关闭覆盖栏的默认状态。
- [ ] **Step 2:** 窄宽任务页标题栏显示导航按钮；`aria-expanded` 反映覆盖栏状态。
- [ ] **Step 3:** 覆盖栏打开后聚焦当前项，Escape/选择/遮罩关闭并返回触发器。
- [ ] **Step 4:** 1180px 以上恢复常驻导航；quadrant/calendar 始终不显示任务导航。
- [ ] **Step 5:** 测试 960/1179/1180 模拟媒体状态、焦点行为和 1179→1180→1179 往返时不会意外重新展开覆盖栏。

### Task 10: 把 DetailPanel 改为模态覆盖抽屉

**Files:**
- Modify: `src/renderer/components/DetailPanel.tsx`
- Modify: `src/renderer/components/DetailPanel.test.tsx`
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/components/ListPane.tsx`
- Modify: `src/renderer/components/BoardView.tsx`
- Modify: `src/renderer/components/TimelineView.tsx`
- Modify: `src/renderer/components/QuadrantView.tsx`
- Modify: `src/renderer/components/SearchResultsView.tsx`
- Modify: `src/renderer/styles.css`

- [ ] **Step 1:** aside 加 `role=dialog`、`aria-modal=true`、标题关联；打开时聚焦关闭按钮并建立 Tab/Shift+Tab 焦点循环。
- [ ] **Step 2:** App 把 `TitleBar + workspace` 包进单一 `.app-shell-background`，DetailPanel 的遮罩/抽屉作为其 sibling（或 body portal）渲染；抽屉打开时只给整个 background shell 设置 inert 和 aria-hidden，确保 TitleBar、ActivityRail、Sidebar、main 全部不可交互且不会把抽屉自身 inert。
- [ ] **Step 3:** 340px 抽屉覆盖工作区，宽屏轻遮罩、窄屏深遮罩；180–220ms ease-out，reduced-motion 禁用位移。
- [ ] **Step 4:** App 在打开详情前保存实际 `document.activeElement`；各来源视图标题增加统一 `data-detail-focus-fallback` 与 `tabIndex=-1`。关闭时若原元素仍 connected 则返回原元素，否则聚焦当前视图标题，最后才回退 `main`；提醒等无 DOM 来源的打开路径直接使用标题回退。
- [ ] **Step 5:** 明确 task 状态矩阵：active 可编辑标题/描述/日期/优先级/清单/重复/提醒/标签和子任务，并可移至回收站；completed 展示全部属性，只允许恢复、移动清单、标签、优先级和移至回收站，标题/描述/日期/重复/提醒/子任务只读且不显示添加子任务/完成；trash 全字段只读且只显示恢复。App 继续向 DetailPanel 提供恢复/删除回调，并让 completed footer 同时呈现恢复与移至回收站。
- [ ] **Step 6:** 明确 note 状态矩阵：active 编辑标题/正文/清单/标签并可删除；trash 标题/正文/清单/标签只读且只显示恢复，不渲染任务属性。
- [ ] **Step 7:** 测试 dialog 语义、完整 background inert、焦点陷阱、Escape/遮罩、实际来源元素返回、来源卸载标题回退、提醒无来源回退和 task/note/status 全矩阵。

### Chunk 2 review checklist

- [ ] C 版 shell 在结构上不再是旧三栏。
- [ ] 模块切换与 last task 位置闭环。
- [ ] 960px 覆盖导航可用。
- [ ] 抽屉背景不可交互且焦点返回正确。

User-run verification:

```powershell
pnpm test -- src/renderer/components/ActivityRail.test.tsx src/renderer/components/Sidebar.test.tsx src/renderer/components/ListIcon.test.tsx src/renderer/components/TitleBar.test.tsx src/renderer/components/DetailPanel.test.tsx src/renderer/App.test.tsx src/renderer/store.test.ts
pnpm typecheck
```

---

## Chunk 3: 聚焦任务列表、任务菜单与全局视觉统一

### Task 11: 实现聚焦工作表面和 40px 任务行

**Files:**
- Modify: `src/renderer/components/ListPane.tsx`
- Modify: `src/renderer/styles.css`

- [ ] **Step 1:** 主背景使用 background token，ListPane 作为单一 surface，14–18px 外边距、10–12px 圆角、无完整描边。
- [ ] **Step 2:** 标题栏 54–58px、标题 20/700、quick add 34–36px、任务行约 40px。
- [ ] **Step 3:** 任务标题 13/500，辅助信息 10–11/400；日期行尾品牌蓝，过期危险色。
- [ ] **Step 4:** 根据 `PRIORITY_META` 给复选框与旗帜小图标着色，选中行保持中性浅灰。
- [ ] **Step 5:** 空状态去除大插画和卡片框，仅保留短说明与主操作。

### Task 12: 实现 FloatingMenu 基础设施

**Files:**
- Create: `src/renderer/components/FloatingMenu.tsx`
- Create: `src/renderer/components/FloatingMenu.test.tsx`

- [ ] **Step 1:** 定义可复用 API：root menu 接受 `anchor/open/onClose/restoreFocus`，submenu 接受 `parentMenuId/anchor/open/onCloseTree`；所有层使用 `createPortal(..., document.body)`，从各自 anchor `getBoundingClientRect()` 计算 fixed 坐标。
- [ ] **Step 2:** 实现 8px viewport safe area、下/上 flip、水平 shift、max-height 与内部 overflow。
- [ ] **Step 3:** 监听 resize、capture scroll 和 ResizeObserver；anchor 断开时 onClose。
- [ ] **Step 4:** root/submenu 都实现上下箭头、Home/End、Enter；ArrowRight 从“移动到/标签”触发器打开子菜单并聚焦首项，ArrowLeft 关闭当前子菜单并返回父触发器，Escape 只关闭最深层、再次 Escape 关闭整树；Tab/Shift+Tab 关闭整树但不阻止浏览器原生焦点前进。
- [ ] **Step 5:** outside-click、任务/路由变化和执行动作关闭整棵菜单树；Escape/执行动作关闭时恢复 root trigger，outside-click/Tab 不强制抢回焦点。submenu 与 root 共用 flip/shift/8px safe area。
- [ ] **Step 6:** 覆盖顶部、底部、右侧、960px、滚动、anchor 卸载、子菜单左右边缘、父子键盘切换、Tab、outside-click 和关闭焦点策略测试。

### Task 13: 实现 TaskActionsMenu

**Files:**
- Create: `src/renderer/components/TaskActionsMenu.tsx`
- Create: `src/renderer/components/TaskActionsMenu.test.tsx`
- Modify: `src/renderer/components/ListPane.tsx`
- Modify: `src/renderer/components/ListPane.test.tsx`
- Modify: `src/renderer/components/DetailPanel.tsx`
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/App.test.tsx`

- [ ] **Step 1:** ListPane task row hover/focus 显示三点兄弟按钮，不能嵌套在行按钮中。
- [ ] **Step 2:** 仅 active task 渲染日期区。App 把 `settingsQuery.data?.weekStartsOn ?? 1` 与 `Intl.DateTimeFormat().resolvedOptions().timeZone` 传给菜单；今天/明天/下周/清除调用 `taskDates` helper。“选择日期”使用带可读 label 的原生 `input[type=date]` 菜单行，选中后调用 `buildAllDayPatch(day, timeZone)` 并关闭菜单；completed/trash 不渲染日期区。
- [ ] **Step 3:** 优先级横向 flags 使用 `menuitemradio`、`aria-checked`、PRIORITY_META 和 tooltip。
- [ ] **Step 4:** 实现已有动作：active 添加子任务/完成/置顶/移动/标签/删除；completed 恢复/移动/标签/优先级/删除；trash 只恢复。“添加子任务”关闭菜单、打开该任务详情并聚焦现有“新子任务标题”输入，不在菜单中另造编辑器；DetailPanel 保存时继续发送保留现有条目的完整 subtasks 集合。
- [ ] **Step 5:** “移动到”子菜单只列 `contentType === 'task' || 'mixed'` 的清单；“标签”切换基于当前 `task.tags` 生成完整 tag ID 集合。所有 task update 动作携带当前 revision；完成/恢复/删除调用现有专用 API。
- [ ] **Step 6:** App 捕获更新失败后显示 Toast 并 invalidate `['tasks']` 恢复数据库状态；路由、selection 或任务 revision 变化时关闭菜单，防止对陈旧实体继续操作。
- [ ] **Step 7:** 重复任务菜单只改基础 task，不调用 occurrence API。
- [ ] **Step 8:** `TaskActionsMenu.test.tsx` 覆盖日期/优先级 payload、清单过滤、完整 tag IDs、子任务聚焦意图和状态动作矩阵；`ListPane.test.tsx` 覆盖三点按钮与行按钮为 siblings、hover/focus 可见和 focus anchor；`App.test.tsx` 覆盖 revision rejection 的 Toast、tasks invalidate/回滚及菜单随路由关闭。

### Task 14: 为清单弹窗加入图标选择器

**Files:**
- Modify: `src/renderer/components/ListSettingsDialog.tsx`
- Modify: `src/renderer/components/ListSettingsDialog.test.tsx`
- Modify: `src/renderer/App.tsx`

- [ ] **Step 1:** create 默认 icon=list；edit 每次打开从 list.icon 回显。
- [ ] **Step 2:** 在颜色之前加入 9 个图标按钮，使用 `aria-pressed` 和 meta label。
- [ ] **Step 3:** 图标按钮与右侧预览统一复用 Task 6 的 `ListIcon`，Lucide glyph 解析只存在于该组件；弹窗只从 `LIST_ICON_META` 读取 label/tone，不读取任务数据。
- [ ] **Step 4:** create/update payload 包含 icon；错误时保留选择。
- [ ] **Step 5:** 测试默认、选择、编辑回显、payload、键盘和错误保留。

### Task 15: 统一跨视图优先级语义

**Files:**
- Modify: `src/renderer/components/DetailPanel.tsx`
- Modify: `src/renderer/components/QuadrantView.tsx`
- Modify: `src/renderer/components/BoardView.tsx`
- Modify: `src/renderer/components/TimelineView.tsx`
- Modify: `src/renderer/components/SearchResultsView.tsx`
- Modify: `src/renderer/components/SearchControls.tsx`
- Modify: `src/renderer/components/SearchDialog.tsx`
- Modify: `src/renderer/components/CalendarView.tsx`
- Modify: `src/renderer/styles.css`
- Modify: `src/renderer/components/DetailPanel.test.tsx`
- Create: `src/renderer/components/QuadrantView.test.tsx`
- Modify: `src/renderer/components/BoardView.test.tsx`
- Modify: `src/renderer/components/TimelineView.test.tsx`
- Create: `src/renderer/components/SearchResultsView.test.tsx`
- Create: `src/renderer/components/SearchControls.test.tsx`
- Create: `src/renderer/components/SearchDialog.test.tsx`
- Create: `src/renderer/components/CalendarView.test.tsx`

- [ ] **Step 1:** DetailPanel 优先级属性加入彩色旗帜，select 文字仍可读。
- [ ] **Step 2:** Quadrant 删除彩色 side stripe，改为旗帜/复选框小面积颜色。
- [ ] **Step 3:** Board 列头和卡片、Timeline 名称列、搜索结果复选框消费 PRIORITY_META。
- [ ] **Step 4:** Calendar 继续使用 priority class，但 token 来源统一；事件不整块高饱和染色。
- [ ] **Step 5:** 为每个视图补 high/medium/low/none DOM class 与可读文字/aria-label 测试；测试还断言任务行/卡片没有 priority side stripe class，Calendar event 只收到语义 class 而非整块内联高饱和背景。

### Task 16: 完成新 shell 视觉和主题矩阵

**Files:**
- Modify: `src/renderer/styles.css`
- Review: all shell and workspace components

- [ ] **Step 1:** 定义 36px titlebar、48px rail、210px task nav、340px drawer 局部尺寸变量。
- [ ] **Step 2:** 只保留 titlebar bottom、rail/nav separator、drawer left 和必要行 separator。
- [ ] **Step 3:** 删除旧 sidebar/feature view 中与新结构冲突的宽度、边框和 card shadow 规则，不批量改搜索/设置/恢复/Toast/FullCalendar 内部样式。
- [ ] **Step 4:** 检查 light/dark contrast、hover/current/focus/menu/drawer/drag/reduced-motion。
- [ ] **Step 5:** 用源码搜索确保没有新增彩色侧边条、强制 uppercase、32px+ card radius 或 border+wide-shadow ghost card。

### Task 17: 静态收尾和手动验收清单

**Files:**
- Review: all files above
- Modify: tests only where coverage gaps remain

- [ ] **Step 1:** 搜索旧契约和局部重复映射：

```powershell
rg -n "list-color|style=.+list\.color|background.+list\.color" src/renderer --glob '*.tsx'
rg -n "priorityRank|priority.*#[0-9A-Fa-f]{3,8}|#[0-9A-Fa-f]{3,8}.*priority" src/renderer --glob '*.tsx'
rg -n "border-(left|inline-start).+priority|priority.+border-(left|inline-start)|text-transform:\s*uppercase" src/renderer
rg -n "LIST_ICON_META|PRIORITY_META|TaskActionsMenu|ActivityRail" src electron
```

仅在 `styles.css` 的主题 token 定义区允许优先级色值；组件 TSX 中不得硬编码优先级 hex/rgb/hsl。逐个检查 `list-color` 命中，保留非清单语义用途，删除旧清单颜色点。

- [ ] **Step 2:** 核对所有 createList 调用包含 icon，系统 inbox 仍渲染 inbox 图标。
- [ ] **Step 3:** 核对 task/note/mixed、文件夹、搜索 openEntity、重复任务、快捷键、托盘、已完成/回收站没有被壳层重构删除。
- [ ] **Step 4:** 用户手动运行完整检查：

```powershell
pnpm typecheck
pnpm test
```

- [ ] **Step 5:** 用户手动启动，按 960/1179/1180px、浅色/深色验证模块切换、覆盖导航、图标、抽屉、菜单边缘和四档优先级。
- [ ] **Step 6:** 交付说明明确记录本轮是否实际执行 build/start；默认不执行。
