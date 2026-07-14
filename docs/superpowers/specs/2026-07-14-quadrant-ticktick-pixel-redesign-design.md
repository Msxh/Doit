# 四象限滴答式像素复刻设计

**日期：** 2026-07-14  
**状态：** 设计已由用户分段确认，规格审查修订中
**视觉依据：** 用户提供的滴答清单四象限截图  
**选定方案：** A——四象限专属像素复刻

## 1. 目标

四象限激活时，重做截图中可见的完整工作区：窄图标轨、单行页面标题、2×2 象限面板、日期分组和无卡片任务行。其他任务、清单、日历和搜索页面保持当前外壳，不做全应用重构。

改版必须继续使用 Doit 的真实任务、清单和更新 API，保留任务详情、完成、拖拽和错误提示。视觉复刻不能以静态假数据或无行为控件实现。

## 2. 已确认边界

### 2.1 包含

- 四象限路由专属的 48px 模块图标轨。
- 64px 页面标题区，只显示“四象限”和右侧更多按钮。
- 四块纯白象限面板、12px 圆角、12px 网格间距，无完整描边和重阴影。
- 滴答式彩色罗马数字象限标识。
- `过期 / 今天 / 明天 / 更远 / 无日期`日期分组。
- 39px 无卡片任务行、彩色空心复选框、行尾清单和具体日期。
- 任务点击、完成、跨象限拖拽、分组折叠及更新失败恢复。
- 960px 最小窗口、键盘和屏幕阅读器可用性。

### 2.2 不包含

- 不重做其他页面的宽侧栏、标题栏或任务列表。
- 不复制滴答清单的品牌图片、头像或专有图标资产。
- 不新增账户、同步、习惯、番茄钟、通知中心或帮助中心等业务系统。
- 不新增数据库列或 migration。
- 不改变“高优先级＝重要、今天或逾期＝紧急”的现有象限业务规则。
- 不执行编译、构建、打包、安装或应用启动命令；构建验证由用户手动完成。

## 3. 页面结构

### 3.1 路由级外壳切换

`App` 只在 `view === 'quadrant'` 时启用 `quadrant-mode`，并显式传入标题栏变体：

```ts
<TitleBar
  title={activeTitle}
  onSearch={() => openSearch(true)}
  variant={view === 'quadrant' ? 'immersive' : 'default'}
/>
```

`TitleBar` 的接口新增 `variant?: 'default' | 'immersive'`，默认值为 `default`。沉浸变体的布局契约如下：

1. 原宽 `Sidebar` 替换为新的 `QuadrantRail`。
2. `QuadrantView` 占满图标轨右侧工作区。
3. `quadrant-mode .workspace` 高度为整个视口；48px 图标轨从窗口顶部贯穿到底部。普通模式继续使用 `height: calc(100% - var(--titlebar-height))`。
4. `TitleBar` 沉浸变体使用 `position: fixed; top: 0; right: 0; left: 48px; height: 32px`，脱离文档流、背景和边框透明、仅作为窗口控制覆盖层；品牌、上下文和搜索框 `display: none`。标题栏容器 `pointer-events: none`，右上角 138px × 32px 的 `.window-controls` 恢复 `pointer-events: auto`；窗口控制在其热区 hover、`focus-within` 或按钮键盘聚焦时显示。
5. `quadrant-mode` 下现有 `.modal-layer` 的顶部偏移改为 `0`，使搜索、设置和规则对话框遮罩覆盖完整视口；普通模式继续使用 `var(--titlebar-height)` 偏移。
6. 四象限页面标题的非交互空白区提供 `-webkit-app-region: drag`；更多按钮、任务行、规则对话框和窗口按钮明确使用 `no-drag`。
7. 离开四象限后恢复现有 `TitleBar + Sidebar + main` 结构以及当前应用状态。

该切换集中在 `App`，不把“是否四象限”判断散落到普通清单组件。

### 3.2 `QuadrantRail`

新增独立组件 `src/renderer/components/QuadrantRail.tsx`，只负责四象限沉浸模式的模块导航，不读取任务数据。

建议接口：

```ts
interface QuadrantRailProps {
  onNavigate: (view: ViewId) => void
  onSearch: () => void
  onRefresh: () => Promise<void>
  refreshing: boolean
  onSettings: () => void
  onShowRules: (trigger: HTMLElement) => void
}
```

可见入口全部绑定现有或本设计内的真实行为：任务、今天、最近 7 天、四象限、日历、搜索、刷新、设置和四象限规则说明。当前四象限入口使用品牌蓝；其余图标使用中性灰。每个按钮包含 `aria-label` 和 tooltip，不添加无行为装饰按钮。

刷新按钮在 Promise pending 时设置 `disabled`、`aria-busy="true"` 并阻止重复触发。刷新同时重试任务和清单查询；失败由 App 显示 Toast，成功不额外打扰用户。

`App` 持有唯一的 `rulesDialogOpen` 和 `rulesDialogReturnFocus` 状态。图标轨规则按钮与 `QuadrantView` 更多菜单都调用同一个 `onShowRules(trigger)`；App 打开共享的 `QuadrantRulesDialog`。对话框关闭后把焦点还给传入的触发元素，元素已卸载时回退到“四象限”标题。这样两个入口共享同一内容和状态，不各自维护不一致的 popover。

### 3.3 主工作区尺寸

- 图标轨：48px，右侧 1px 低对比分隔线。
- 工作区背景：`#f7f7f7` 对应的主题 token；深色主题使用既有深色 token，不写死白底。
- 页面标题区：64px，左右内边距与网格对齐。
- 页面标题位于 64px 区域左侧；更多按钮固定在该区域右下 32px 高的半区，即 `top: 32px; right: 4px; height: 32px`。因此它与仅占 `top: 0..32px` 的窗口控制热区在垂直方向完全分离，不需要依赖透明层穿透。
- 主网格：2 列 × 2 行，列宽和行高平均分配，间距 12px，外边距 14px。
- 象限面板：白色/`var(--surface)`，12px 圆角，无完整边框、无常驻重阴影。
- 每个面板独立纵向滚动；页面整体不滚动。
- 960px 最小窗口仍保持两列；标题、清单和日期在空间不足时按优先级截断，不改变网格结构。

### 3.4 象限视觉

| 象限 | 标题 | 颜色 |
|---|---|---|
| I | 重要且紧急 | 红 `#ff5361` 或对应主题变量 |
| II | 重要不紧急 | 橙 `#ffad00` 或对应主题变量 |
| III | 不重要但紧急 | 蓝 `#506dff` 或对应主题变量 |
| IV | 不重要不紧急 | 绿 `#00c58a` 或对应主题变量 |

标题使用 15px 彩色圆形底和白色罗马数字，后接 13px 同色文本。颜色还用于该象限的任务复选框，但不为整行或整块面板染色。

## 4. 日期与分组

### 4.1 分组模型

在 `src/shared/quadrant.ts` 增加纯函数和类型：

```ts
export type QuadrantDateGroup = 'overdue' | 'today' | 'tomorrow' | 'later' | 'no-date'

export interface ResolvedQuadrantDue {
  dateKey: string
  timestamp: number
  allDay: boolean
}

export function resolveQuadrantDue(
  task: Pick<TaskDTO, 'dueAt' | 'localDate' | 'allDay'>
): ResolvedQuadrantDue | null

export function getQuadrantDateGroup(
  task: Pick<TaskDTO, 'dueAt' | 'localDate' | 'allDay'>,
  now?: Date
): QuadrantDateGroup
```

判定使用本地日期 key：

- 无 `dueAt` 且无 `localDate`：`no-date`。
- 到期日早于今天：`overdue`。
- 等于今天：`today`。
- 等于明天：`tomorrow`。
- 晚于明天：`later`。

面板固定按 `overdue → today → tomorrow → later → no-date` 排列，只渲染非空组。组标题分别为“过期、今天、明天、更远、无日期”。有效到期时刻统一通过 `resolveQuadrantDue()` 取得：`allDay=true` 时优先解析有效 `localDate` 为本地日开始，缺失或无效时回退到有效 `dueAt`；`allDay=false` 时只使用有效 `dueAt`，忽略可能残留的 `localDate`。同一日期的全天任务排在定时任务之前。组内再按有效到期时刻、现有 `position`、`id` 依次排序；无日期组按 `position`、`id` 排列。没有符合规则的有效日期时返回 `null` 并安全落入 `no-date`。

`isUrgent()` 和 `getQuadrant()` 的 task 参数同步增加 `allDay`，并改为调用 `resolveQuadrantDue()` 取得 `dateKey`；象限判定、日期分组、排序和显示由此使用完全相同的异常字段语义。正常数据库记录的业务规则不变：高优先级代表重要，到期日为今天或已过期代表紧急。

### 4.2 具体日期格式

在新增的 `src/renderer/quadrantPresentation.ts` 中提供四象限专用纯函数，不能复用当前会把日期替换为“今天/明天”的 `formatDate()`：

```ts
export function formatQuadrantDueDate(
  task: Pick<TaskDTO, 'dueAt' | 'localDate' | 'allDay'>,
  now?: Date
): string
```

该函数调用 `resolveQuadrantDue()`，无有效日期时返回空字符串；因此分组、排序和显示不会各自实现一套冲突的日期解析。

- 当前年份全天任务：`8月20日`。
- 跨年份全天任务：`2027年8月20日`。
- 当前年份定时任务：`8月20日 14:30`。
- 跨年份定时任务：`2027年8月20日 14:30`。
- `localDate` 优先用于全天日期，避免时区换算跨日。
- 非全天任务使用 `dueAt` 的本地时间。
- 过期日期使用危险色；其余具体日期使用参考图中的蓝色。

分组标题只表达位置，不替代任务行的具体日期。

### 4.3 折叠状态

每个 `quadrantId + dateGroup` 有独立本地折叠状态，首次出现默认展开，不写入数据库或设置。组件每次重新分组后必须从折叠集合中删除已不存在的组 key；因此组消失后再次出现时一定按默认展开处理。右上角更多菜单提供“全部展开”和“全部折叠”。

`QuadrantView` 使用单一 `now` 快照完成一次渲染中的象限、分组、过期颜色和格式判断，避免跨毫秒读取产生不一致。未传入测试用 `now` 时，组件通过递归 `setTimeout` 安排到下一次本地午夜后的首次刷新；每次触发后基于当时的本地时区重新计算下一次午夜，因此可正确跨越正常午夜和夏令时边界。组件卸载时清除 timer。应用运行期间手动更改系统时区不承诺即时感知；下一次 timer、任务刷新或组件重挂载时使用新时区。这样在系统时区稳定的正常使用下，任务没有变化时也会在午夜后自动更新象限和日期组。

## 5. 任务行与交互

### 5.1 行结构

任务行高度 39px，包含：

1. 象限色空心圆角复选框。
2. 单行任务标题。
3. 行尾所属清单名称和具体日期。
4. hover/focus-within 时显示拖拽把手；静态状态不占显著视觉重量。

清单名称通过 `task.listId` 映射 `ListDTO.name`。找不到清单时隐藏清单元信息，不显示错误占位，也不影响任务标题和日期。

### 5.2 点击与完成

- 点击标题/任务主体调用现有 `onSelect(task.id)`，继续打开 `DetailPanel`。
- 点击复选框必须阻止任务主体点击，调用 App 已有 `toggleTaskCompletion(task)`。
- 完成成功后任务从 active 查询和象限中消失；失败沿用 App Toast，并保留或刷新到数据库真实状态。
- 复选框使用真实 `button`，以 `aria-label="完成“任务标题”"` 表达动作，不用只读图形伪装。

### 5.3 跨象限移动

继续使用现有 DnD Kit `PointerSensor + KeyboardSensor`。拖动结束时：

- 未命中有效象限或仍在原象限：不写入。
- 命中其他象限：调用现有 `quadrantPatch(target)` 与 `onUpdate(id, patch, revision)`。
- 更新成功：查询失效后根据真实任务重新计算象限和日期组。
- 更新失败：App 显示 Toast；组件不保留乐观假位置，查询刷新后恢复真实状态。

移除当前常驻象限 `<select>`；键盘移动由 DnD Kit 键盘传感器和可聚焦拖拽把手承担。拖拽把手提供包含任务名的 `aria-label`。

### 5.4 更多菜单

右上角“…”是可操作按钮，菜单仅包含本页面已有状态操作：

- 全部展开。
- 全部折叠。
- 四象限规则说明。

规则说明内容固定为“高优先级代表重要，今天或逾期代表紧急”。选择该菜单项后关闭菜单，并通过 `onShowRules(trigger)` 打开 App 级共享 `QuadrantRulesDialog`；关闭对话框后焦点返回原菜单按钮。菜单本身支持 Escape 关闭并把焦点返回更多按钮，点击外部关闭；不得添加未实现的排序、筛选或同步动作。

## 6. 组件与数据流

### 6.1 `App`

负责路由级结构和副作用回调：

- 判断 `view === 'quadrant'` 并选择普通或沉浸外壳。
- 向 `QuadrantView` 传入 `tasks`、`lists`、`taskLoading`、`listLoading`、`taskError`、`listError`、`onRetry`、`onSelect`、`onUpdate`、`onToggleCompletion` 和 `onShowRules`。
- 向 `QuadrantRail` 传入导航、搜索、刷新 pending 状态、设置和规则说明回调。
- 持有共享 `QuadrantRulesDialog` 的打开状态和焦点返回目标。
- 保留现有查询 key 和数据库 API，不创建四象限专用数据源。

`onRetry` 同时调用 `tasksQuery.refetch()` 和 `listsQuery.refetch()`，并返回 Promise。App 使用本地 `refreshing` 状态对图标轨刷新和错误重试去重；若任一查询仍失败则显示 Toast。

### 6.2 `QuadrantView`

只负责四象限内容：

- 使用 `getQuadrant()` 将任务分到象限。
- 使用 `getQuadrantDateGroup()` 将象限内任务分到日期组。
- 管理分组展开状态和更多菜单状态。
- 组合 `QuadrantColumn`、`QuadrantGroup`、`QuadrantTaskRow`。
- 通过 props 把实体读取和写入交回 App。

建议接口：

```ts
interface QuadrantViewProps {
  tasks: TaskDTO[]
  lists: ListDTO[]
  taskLoading: boolean
  listLoading: boolean
  taskError: boolean
  listError: boolean
  onRetry: () => Promise<void>
  onSelect: (id: string) => void
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onToggleCompletion: (task: TaskDTO) => Promise<void>
  onShowRules: (trigger: HTMLElement) => void
  now?: Date
}
```

`now` 仅用于确定性测试；生产未传入时使用组件的本地午夜刷新时钟。

### 6.3 子组件边界

- `QuadrantColumn`：一个 droppable 象限容器和独立滚动区。
- `QuadrantGroup`：组标题、计数、折叠控制和该组任务列表。
- `QuadrantTaskRow`：任务展示、选择、完成和 draggable 行。
- `QuadrantRail`：页面外壳导航，不依赖 `QuadrantView` 内部状态。
- `QuadrantRulesDialog`：App 级共享规则对话框，接受 `open`、`onClose` 和可访问标题；不读取任务数据。

上述子组件可保留在 `QuadrantView.tsx`，但若文件超过可读范围，应拆出 `QuadrantTaskRow.tsx`；不为了形式提前拆出大量单行文件。

## 7. 错误、空状态与边界

- `taskLoading=true` 时保留四面板结构并显示低对比骨架行，不能先显示“空象限”。
- `taskLoading=false` 且 `listLoading=true` 时立即显示任务标题和具体日期，暂时隐藏清单名称；清单查询完成后只补充元信息，不重新隐藏任务。
- 任务查询失败时用工作区级错误状态替代网格，显示“任务加载失败”和“重试”按钮；不能把错误数据当空数组呈现。
- 清单查询失败但任务查询成功时仍渲染任务和日期，只隐藏所有清单名称，并在标题区显示一条紧凑、可关闭或重试的非阻塞提示。重试同时请求任务和清单。
- `onRetry` pending 时重试按钮和图标轨刷新按钮均 disabled，并设置 `aria-busy`；失败使用 App Toast，成功后错误提示随 query 状态消失。
- 象限无任务时保持白色空面板，不显示虚线大框；droppable 容器仍覆盖面板内容区。
- 日期组为空时完全不渲染。
- 无效或缺失清单映射只隐藏清单元信息。
- 数据库更新、完成或 revision 冲突继续由 App Toast 报错，并失效查询恢复真实状态。
- 拖拽进行时降低行透明度；不得改变其他行高造成布局跳动。
- 任务标题、清单名和日期分别设置 `min-width: 0` 与省略策略；日期优先保留，标题优先于清单名。
- 深色主题沿用现有 token，四个象限色必须在深色背景达到可辨识对比度。
- `prefers-reduced-motion` 下禁用非必要过渡。

## 8. 可访问性

- 四个象限为带 `aria-labelledby` 的 `section`。
- 日期组标题使用按钮并同步 `aria-expanded`、`aria-controls`。
- 当前四象限导航使用 `aria-current="page"`。
- 图标轨、更多菜单、完成按钮和拖拽把手均有可读名称。
- DOM 中 `TitleBar` 仍位于工作区之前，因此沉浸模式的键盘顺序明确为：窗口控制 → 图标轨 → 页面标题操作 → 各象限组标题 → 任务操作。透明窗口按钮在接收键盘焦点时立即显示，不使用正数 `tabIndex` 改写自然顺序。
- 打开菜单后支持上下键、Home、End、Enter 和 Escape；关闭后返回触发按钮。
- 颜色之外同时使用罗马数字、文本、复选框形状和日期文本传达语义。
- `QuadrantRulesDialog` 使用 `role="dialog"`、`aria-modal="true"` 和标题关联；打开后焦点进入关闭按钮，焦点约束在对话框内，Escape 和遮罩关闭并返回原触发器。打开规则对话框前由 App 关闭搜索或设置弹窗，三者互斥，不形成嵌套模态层。

## 9. 测试与人工验收

### 9.1 自动测试范围

扩展 `src/shared/quadrant.test.ts`：

- 五种日期分组。
- 本地日期与 `dueAt` 的边界。
- `allDay / localDate / dueAt` 异常组合在象限与日期分组中使用同一解析结果。
- 月末、年末的明天判定。
- 无日期任务。

新增 `src/renderer/quadrantPresentation.test.ts`：

- 当前年与跨年全天日期。
- 当前年与跨年定时日期。
- 异常 `localDate / dueAt / allDay` 组合的安全回退。
- 同日全天任务排在定时任务之前。

新增 `src/renderer/components/QuadrantView.test.tsx`：

- 四象限标题与任务分配。
- 只显示非空日期组及正确计数。
- 全天、定时、跨年和过期具体日期格式。
- 分组折叠和全部展开/折叠。
- 点击任务调用 `onSelect`。
- 点击复选框只调用 `onToggleCompletion`，不触发 `onSelect`。
- 清单映射存在与缺失两种情况。
- 跨象限更新回调及失败时不保留假位置。
- 图标按钮和折叠状态的可访问名称。
- 组消失后折叠 key 被清理，再次出现时默认展开。
- 本地午夜 timer 触发后重新计算分组，卸载时清理 timer。
- `taskLoading`、`listLoading`、任务错误、清单错误和 retry pending 状态。

补充 `TitleBar` / App 结构测试：沉浸变体不占工作区文档流，图标轨贯穿窗口高度，窗口控制热区与更多按钮不重叠，Tab 顺序符合 DOM，自然聚焦时窗口按钮可见，模态层在四象限模式覆盖完整视口；规则、搜索和设置对话框互斥；离开四象限后恢复普通标题栏和侧栏。

自动测试不得依赖真实系统时间；通过显式 `now` 或 fake timer 固定日期。

### 9.2 人工验收

- 1920×1080 与应用最小 960×640 下，对照参考图检查图标轨、标题、面板、间距和行密度。
- 浅色、深色主题分别检查文本、象限颜色、日期和焦点环。
- 使用鼠标和键盘分别完成跨象限移动。
- 打开详情再关闭，确认四象限列表状态正常。
- 完成任务、模拟更新失败和清单缺失，确认无视觉残留或假状态。
- 检查窗口拖动、最小化、最大化和关闭仍可用。
- 保持应用跨过本地午夜，确认不刷新页面也会重新划分过期、今天、明天和象限。
- 模拟任务查询失败、清单查询失败和重试 pending，确认三种状态不会被误呈现为空象限，且刷新不会并发触发。

按项目规则，本任务不运行编译、构建、打包、安装或应用启动命令；用户负责手动构建验证。

## 10. 预期修改文件

- `src/renderer/App.tsx`
- `src/renderer/components/TitleBar.tsx`
- `src/renderer/components/QuadrantRail.tsx`（新增）
- `src/renderer/components/QuadrantRulesDialog.tsx`（新增）
- `src/renderer/components/QuadrantView.tsx`
- `src/renderer/components/QuadrantView.test.tsx`（新增）
- `src/renderer/quadrantPresentation.ts`（新增）
- `src/renderer/quadrantPresentation.test.ts`（新增）
- `src/renderer/styles.css`
- `src/shared/quadrant.ts`
- `src/shared/quadrant.test.ts`

不修改数据库、IPC、preload、shared task schema 或 Electron 窗口配置。

## 11. 验收标准

- 四象限静态首屏与用户确认的 A 方案布局一致，原宽侧栏和功能型大标题不再出现。
- 四块象限面板的颜色、标题、分组、任务行和行尾元信息与参考图保持一致的视觉层级。
- 每个有日期的任务行始终显示具体日期；定时和跨年信息不会丢失。
- 任务能打开详情、完成、折叠分组和跨象限移动。
- 更新失败不会留下错误象限或错误完成状态。
- 加载失败不会显示为空象限；任务失败可重试，清单失败时任务和日期仍可用。
- 长时间运行跨过本地午夜后，象限、日期分组和过期颜色自动刷新。
- 离开四象限后其他页面恢复现有外壳和行为。
- 960px、键盘、深色主题和减少动态效果设置下可用。
- 未增加虚假导航、静态假数据或无行为控件。
