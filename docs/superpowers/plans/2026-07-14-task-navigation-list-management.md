# 任务导航、清单管理与扁平化改造 Implementation Plan

> **实施说明：** 按复选框顺序执行。除非用户再次明确调用，不使用 TDD 或其他 Superpowers 实施技能。Codex 不执行编译、构建、打包、安装或启动命令；文末命令仅供用户手动验证。

**Goal:** 把“全部”升级为只显示活动任务的“任务”入口，为清单加入完整配置、严格内容类型、智能视图可见性、列表/看板/时间线三种视图，并将主工作区统一为柔和扁平化视觉。

**Architecture:** 在 SQLite `lists` 表上增加三个显式字段，通过 migration 2 无损推断旧清单类型；数据库作为清单类型和智能可见性的最终约束边界。渲染端以 `App` 为编排层，复用 `ListPane`，新增独立的 `ListSettingsDialog`、`BoardView`、`TimelineView`，并把日期映射提取为可单独验证的纯函数。

**Tech Stack:** Electron 42、React 19、TypeScript 5.9、SQLite/better-sqlite3、TanStack Query、Zustand、dnd-kit、Vitest、Testing Library、CSS。

**Spec:** `docs/superpowers/specs/2026-07-14-task-navigation-list-management-design.md`

**Repository constraints:** `D:\dida` 当前不是 Git 仓库，因此不创建 worktree、不安排 commit。测试采用“实现后补测试”，不采用 TDD；自动化命令由用户手动运行。

---

## File map

### Shared contracts and pure logic

- Modify `src/shared/types.ts`: 新增清单枚举、创建/更新输入、扩展 `ListDTO` 与 preload API 类型。
- Create `src/shared/timeline.ts`: 负责把任务日期映射成确定的时间线条目和范围。
- Create `src/shared/timeline.test.ts`: 覆盖全天、本地日期、时区、异常范围和未安排规则。

### Main process and persistence

- Modify `electron/database.ts`: migration 2、清单 CRUD、内容兼容校验、智能视图过滤、内容计数。
- Modify `electron/ipc.ts`: 清单输入 Zod schema、组合不变量、update handler。
- Create `electron/listSchemas.ts`: 集中定义可独立测试的清单 create/update Zod schemas。
- Create `electron/listSchemas.test.ts`: 覆盖 IPC 输入组合校验。
- Modify `electron/preload.ts`: 暴露新的 create/update 清单签名。
- Modify `electron/database.test.ts`: 覆盖迁移、类型生命周期、过滤矩阵、删除与恢复。

### Renderer orchestration and navigation

- Modify `src/renderer/App.tsx`: 清单设置状态、清单 mutations、严格内容查询、视图路由、`openEntity`。
- Modify `src/renderer/store.ts`: 如实现需要，仅加入清单设置弹窗状态；优先使用 `App` 局部状态，避免扩大全局 store。
- Modify `src/renderer/components/Sidebar.tsx`: “任务”导航、清单颜色/计数、更多菜单、新增/编辑入口。
- Modify `src/renderer/components/Sidebar.test.tsx`: 导航顺序、互斥高亮和菜单行为。
- Create `src/renderer/components/ListSettingsDialog.tsx`: 新增/编辑清单表单与实时预览。
- Create `src/renderer/components/ListSettingsDialog.test.tsx`: 默认值、组合限制、编辑回显与错误保留。
- Create `src/renderer/components/QuickAddBar.test.tsx`: 严格类型、mixed 切换和类型变化重置。
- Create `src/renderer/components/DetailPanel.test.tsx`: 目标清单兼容性选项。
- Modify `src/renderer/components/SearchDialog.tsx`: 保留选择协议；必要时补充 busy 状态，实际跳转交由 `App.openEntity`。
- Create `src/renderer/App.test.tsx`: 覆盖搜索/提醒打开普通清单、收集箱、已完成和回收站实体。

### Content views and presentation

- Create `src/renderer/components/QuickAddBar.tsx`: 从 `ListPane` 提取可复用快速新增条。
- Modify `src/renderer/components/ListPane.tsx`: 接受严格内容类型并复用 `QuickAddBar`。
- Create `src/renderer/components/BoardView.tsx`: 四列优先级看板与跨列更新。
- Create `src/renderer/components/BoardView.test.tsx`: 分组、排序、空列和拖放回调。
- Create `src/renderer/components/TimelineView.tsx`: 日期轨道、节点、范围条和未安排区。
- Create `src/renderer/components/TimelineView.test.tsx`: 渲染日期条目、异常节点和打开详情。
- Modify `src/renderer/components/DetailPanel.tsx`: 禁用不兼容目标清单并解释原因。
- Modify `src/renderer/components/QuadrantView.tsx`: 仅配合语义类和视觉层级，不改拖放业务。
- Modify `src/renderer/components/CalendarView.tsx`: 点击统一走 `openEntity`；日期数据过滤由数据库完成。
- Modify `src/renderer/styles.css`: 组件级扁平化样式、新弹窗、看板和时间线样式。

---

## Chunk 1: 数据模型、迁移与 API

### Task 1: 扩展共享清单契约

**Files:**
- Modify: `src/shared/types.ts`
- Modify: `src/renderer/App.tsx` (仅机械迁移 create 调用，完整 UI 在 Chunk 2)
- Modify: `src/renderer/components/Sidebar.tsx` (仅机械迁移 itemCount)
- Modify: `src/renderer/components/Sidebar.test.tsx` (仅机械迁移 DTO fixture)

- [ ] **Step 1: 在 `Priority` 等基础类型附近增加清单枚举。**

```ts
export type ListViewType = 'list' | 'board' | 'timeline'
export type ListContentType = 'task' | 'note' | 'mixed'
export type SmartVisibility = 'all' | 'list-only'
```

- [ ] **Step 2: 用 `itemCount` 替换 `ListDTO.taskCount`，并加入三个配置字段。**

```ts
export interface ListDTO {
  id: ID
  folderId: ID | null
  name: string
  color: string
  icon: string
  system: boolean
  position: number
  itemCount: number
  viewType: ListViewType
  contentType: ListContentType
  smartVisibility: SmartVisibility
}
```

- [ ] **Step 3: 增加创建和更新输入。**

```ts
export interface CreateListInput {
  name: string
  folderId: ID | null
  color: string
  viewType: ListViewType
  contentType: Exclude<ListContentType, 'mixed'>
  smartVisibility: SmartVisibility
}

export type UpdateListInput = Partial<CreateListInput>
```

- [ ] **Step 4: 更新 `DoitAPI.lists` 签名。**

```ts
lists: {
  all(): Promise<Result<{ folders: FolderDTO[]; lists: ListDTO[] }>>
  create(input: CreateListInput): Promise<Result<ListDTO>>
  update(id: ID, patch: UpdateListInput): Promise<Result<ListDTO>>
  createFolder(name: string): Promise<Result<FolderDTO>>
  remove(id: ID): Promise<Result<void>>
}
```

- [ ] **Step 5: 立即机械迁移全部编译级调用点，确保共享契约改变后 Chunk 1 仍可类型检查。**

- Sidebar 把 `taskCount` 读取改成 `itemCount`。
- Sidebar 测试 fixture 增加 `viewType: 'list'`、`contentType: 'mixed'`、`smartVisibility: 'all'`，并把计数改为 `itemCount`。
- App 的旧内联创建临时改为传完整默认配置：蓝色、list、task、all；Chunk 2 再替换为设置弹窗。
- 数据库测试中所有 `createList('名称', folderId)` 改为完整输入 helper。

- [ ] **Step 6: 全局搜索旧字段和旧签名，不能把编译错误留给 Chunk 2。**

Read-only check: `rg -n "taskCount|lists\.create" src electron`

Expected: 不再出现 `taskCount`；`lists.create` 调用都传单个配置对象。

### Task 2: 增加原子 schema migration 2

**Files:**
- Modify: `electron/database.ts`
- Modify: `electron/database.test.ts`

- [ ] **Step 1: 保持基础 `CREATE TABLE lists` 为 v1 形状，初始化 v1 后调用私有 `migrate()`。**

实现顺序必须是：创建 v1 表 → 登记 version 1 → 读取最高版本 → 运行后续迁移。这样全新数据库和旧数据库走同一条 v2 路径。

- [ ] **Step 2: 在单一 `this.db.transaction()` 中实现 migration 2。**

```ts
this.db.exec(`
  ALTER TABLE lists ADD COLUMN view_type TEXT NOT NULL DEFAULT 'list';
  ALTER TABLE lists ADD COLUMN content_type TEXT NOT NULL DEFAULT 'mixed';
  ALTER TABLE lists ADD COLUMN smart_visibility TEXT NOT NULL DEFAULT 'all';
`)
```

随后在同一事务中使用 `EXISTS` 查询推断所有状态的任务/笔记，最后才插入 `schema_migrations(version = 2)`。

- [ ] **Step 3: 写清类型回填 SQL。**

- 系统清单保持 `mixed/list/all`。
- 非系统且存在任务、不存在笔记：`task`。
- 非系统且不存在任务、存在笔记：`note`。
- 非系统且两者都不存在：`task`。
- 两者都存在：`mixed`。

查询不得按 `status` 过滤，确保 completed/deleted 内容参与推断。

- [ ] **Step 4: 保持 migration 幂等。**

只在 `schemaVersion() < 2` 时执行；version 2 已存在时不能重复 `ALTER TABLE`。

- [ ] **Step 5: 在数据库测试中增加全新库和 v1 升级场景。**

为 v1 场景使用测试内共享的完整 v1 schema helper，至少创建初始化会访问的 tables、indexes、FTS 和 settings，避免“最小表”在 migration 之前被现有初始化 SQL 阻断。随后构造 `DoitDatabase` 触发升级，断言新列、version 2 和内容不变。

- [ ] **Step 6: 增加混合/任务/笔记/空清单推断用例，数据包含 active、completed、deleted。**

- [ ] **Step 7: 增加旧备份恢复升级用例。**

用完整 v1 helper 生成源数据库，关闭连接后通过 `copyFileSync` 模拟 `BackupManager.replaceAndRestart()` 把它复制到目标 `doit.db`，再构造 `DoitDatabase(target)`；断言恢复内容保留且 schema version 自动升级为 2。

- [ ] **Step 8: 增加重复初始化与可执行的失败回滚用例。**

在 v1 lists 上预先建立 `BEFORE UPDATE` trigger，并用 `SELECT RAISE(ABORT, 'migration-test')` 阻断类型回填。构造 `DoitDatabase` 应抛错；随后用 raw better-sqlite3 重新打开文件，断言 version 2 未登记，而且 `PRAGMA table_info(lists)` 中三个新列均不存在，证明 ALTER、回填和版本登记整体回滚。测试后关闭并删除临时数据库。

User-run verification: `pnpm test -- electron/database.test.ts`

Expected: migration 相关用例全部 PASS。

### Task 3: 实现清单读取、创建、更新与删除不变量

**Files:**
- Modify: `electron/database.ts`
- Modify: `electron/database.test.ts`

- [ ] **Step 1: 更新 `getLists()` 查询与映射。**

查询返回蛇形新列，并计算 `item_count`：任务清单统计 active tasks，笔记清单统计 active notes，mixed 统计两者之和。映射为 `viewType/contentType/smartVisibility/itemCount`。

- [ ] **Step 2: 把 `createList(name, folderId)` 改为 `createList(input)`。**

写入六项配置；`mixed` 不能由创建输入产生。返回值统一通过查询数据库获得，避免手写 DTO 漏字段。

- [ ] **Step 3: 增加 `updateList(id, patch)`。**

先读取当前清单，合并 patch，验证完整最终状态，再更新允许字段并返回新 DTO。系统收集箱拒绝编辑。

- [ ] **Step 4: 新增私有 `validateListConfiguration()`。**

必须拒绝：

- `note + board/timeline`
- `mixed + board/timeline`
- `note + list-only`
- 新建 `mixed`
- 不存在的 folderId

- [ ] **Step 5: 新增私有 `assertListAccepts(listId, entityKind)`。**

`task` 接受任务，`note` 接受笔记，`mixed` 接受两者；不存在的清单抛 `NOT_FOUND`。

- [ ] **Step 6: 在类型转换前检查全部状态内容。**

转换为 task 时只要存在任意 note 行就拒绝；转换为 note 时只要存在任意 task 行就拒绝。错误文案提示“请先恢复并移动回收站内容，或清空回收站”。

- [ ] **Step 7: 保持 `removeList()` 的安全迁移语义。**

删除自定义清单时，把其中所有状态的任务和笔记移到 `inbox` 后删除；系统收集箱仍拒绝删除。

- [ ] **Step 8: 补数据库测试。**

覆盖合法创建/更新、所有非法组合、系统清单保护、所有状态内容阻止转换、清空回收站后允许转换、删除后内容进入 inbox。

User-run verification: `pnpm test -- electron/database.test.ts`

Expected: 清单 CRUD 和不变量用例全部 PASS。

### Task 4: 把内容生命周期接入清单类型约束

**Files:**
- Modify: `electron/database.ts`
- Modify: `electron/database.test.ts`

- [ ] **Step 1: 在 `createTask()` 插入前调用 `assertListAccepts(targetListId, 'task')`。**

- [ ] **Step 2: 在 `updateTask()` 的 patch 包含 `listId` 时，在事务写入前校验目标清单。**

- [ ] **Step 3: 在 `restoreTask()` 更新状态前校验当前 `list_id`。**

- [ ] **Step 4: 对 `createNote()`、`updateNote()` 和 `restoreNote()`做对称处理。**

- [ ] **Step 5: 保持 inbox/mixed 兼容路径可创建和恢复两类内容。**

- [ ] **Step 6: 增加创建、移动、软删除、完成、恢复的矩阵测试。**

每个实体类型至少覆盖允许目标、拒绝目标和 mixed inbox；任务额外覆盖 completed 后类型转换仍被阻止。

User-run verification: `pnpm test -- electron/database.test.ts`

Expected: 生命周期与目标清单兼容性用例全部 PASS。

### Task 5: 实现智能视图过滤矩阵

**Files:**
- Modify: `electron/database.ts`
- Modify: `electron/database.test.ts`

- [ ] **Step 1: 在 `listTasks()` 仅对聚合视图添加清单关联过滤。**

当没有 `query.listId` 且 view 为 `all/today/next7/quadrant` 时，加入：

```sql
EXISTS (
  SELECT 1 FROM lists l
  WHERE l.id = t.list_id AND l.smart_visibility = 'all'
)
```

具体清单、inbox、completed、trash 不应用该条件。

- [ ] **Step 2: 在 `calendarRange()` 查询中关联 lists 并限制 `smart_visibility = 'all'`。**

保持重复任务、日期范围和 occurrence 逻辑不变。

- [ ] **Step 3: 明确 `search()` 不加入智能可见性过滤。**

- [ ] **Step 4: 增加过滤矩阵测试。**

同一条 list-only 活动任务应从 all/today/next7/quadrant/calendar 排除，但能在 listId 查询和搜索中出现；完成/删除后能在 completed/trash 出现。

User-run verification: `pnpm test -- electron/database.test.ts`

Expected: 九条过滤/绕过路径全部 PASS。

### Task 6: 更新 IPC 与 preload 桥接

**Files:**
- Modify: `electron/ipc.ts`
- Create: `electron/listSchemas.ts`
- Create: `electron/listSchemas.test.ts`
- Modify: `electron/preload.ts`
- Modify: `src/shared/types.ts`

- [ ] **Step 1: 在 `electron/listSchemas.ts` 中建立并导出清单字段 schema。**

```ts
const listViewTypeSchema = z.enum(['list', 'board', 'timeline'])
const listContentTypeSchema = z.enum(['task', 'note'])
const smartVisibilitySchema = z.enum(['all', 'list-only'])
```

- [ ] **Step 2: 建立 create 和 partial update schema，并用 `superRefine` 拒绝输入自身即可判断的非法组合。**

create 必须完整。update 允许 partial；当 patch 同时提供可判断的非法组合时 schema 直接拒绝，只有结合当前数据库状态才能判断的组合由 `updateList()` 合并后拒绝。

- [ ] **Step 3: 把 `doit:lists:create` 改为单个输入对象，新增 `doit:lists:update`。**

- [ ] **Step 4: 在 preload 的 `lists` 对象暴露 `update(id, patch)` 并迁移 create 签名。**

- [ ] **Step 5: 编写 `electron/listSchemas.test.ts`。**

覆盖 create `note + list-only`、create `note + board`、create `mixed`、update patch 同时含 `contentType: note` 与 `smartVisibility: list-only`。数据库测试继续覆盖两类依赖当前值的路径：直接把既有 note 清单更新为 list-only；把既有 list-only task 清单只 patch 为 note。

- [ ] **Step 6: 使用 `rg` 核对 channel 名称在 IPC 和 preload 完全一致。**

Read-only check: `rg -n "doit:lists:(create|update)" electron`

Expected: create/update 各有一个 handler 和一个 preload invoke。

- [ ] **Step 7: 用户手动执行 schema 测试和类型检查。**

User-run verification:

```powershell
pnpm test -- electron/listSchemas.test.ts electron/database.test.ts
pnpm typecheck
```

Expected: schema/database suites PASS；0 TypeScript errors。Chunk 1 不把旧 DTO 或旧 create 签名留到 Chunk 2。

---

## Chunk 2: 导航、清单设置与实体打开

### Task 7: 重构 Sidebar 导航层级和清单操作入口

**Files:**
- Modify: `src/renderer/components/Sidebar.tsx`
- Modify: `src/renderer/components/Sidebar.test.tsx`

- [ ] **Step 1: 从 `smartItems` 移除 all，把 `{ id: 'all', label: '任务', icon: ListTodo }` 放到 `featureItems` 首位。**

- [ ] **Step 2: 为功能项提供可选激活判断。**

“任务”必须使用 `view === 'all' && !listId`；四象限和日历继续按 view 判断。

- [ ] **Step 3: 把 Sidebar props 改为事件式接口。**

```ts
onAddList: () => void
onEditList: (list: ListDTO) => void
onRemoveList: (list: ListDTO) => void
```

保留 `onCreateFolder(name)` 与现有文件夹内联创建。

- [ ] **Step 4: 清单行使用 `list.color` 和 `list.itemCount`。**

颜色标记必须有 `aria-hidden`；计数使用“内容数量”语义，不写“任务数量”。

- [ ] **Step 5: 自定义清单行使用兄弟按钮结构，避免嵌套交互控件。**

新增 `ListNavRow` 容器，内部放一个导航按钮和一个兄弟“更多”按钮，不能把更多按钮嵌入 NavButton。菜单至少包含“编辑清单”“删除清单”。

- [ ] **Step 6: 完成菜单 ARIA 和焦点行为。**

触发器带 `aria-haspopup="menu"`、`aria-expanded` 和 `aria-controls`；菜单带 `role="menu"`，选项带 `role="menuitem"`。打开时焦点进入第一项，Escape/外部点击/选择后关闭，键盘关闭后焦点返回触发器。

- [ ] **Step 7: 更新 Sidebar 测试。**

覆盖顺序“收集箱/今天/最近7天 → 任务/四象限/日历”、任务与具体清单互斥 `aria-current`、itemCount、兄弟按钮 DOM、菜单 ARIA、Escape 焦点恢复、打开新增/编辑/删除事件。

User-run verification: `pnpm test -- src/renderer/components/Sidebar.test.tsx`

Expected: Sidebar tests PASS。

### Task 8: 实现 ListSettingsDialog

**Files:**
- Create: `src/renderer/components/ListSettingsDialog.tsx`
- Create: `src/renderer/components/ListSettingsDialog.test.tsx`

- [ ] **Step 1: 定义清晰 props。**

```ts
interface Props {
  open: boolean
  mode: 'create' | 'edit'
  list: ListDTO | null
  folders: FolderDTO[]
  saving: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: CreateListInput | UpdateListInput) => Promise<void>
}
```

- [ ] **Step 2: 建立可重置的本地表单状态。**

create 默认：蓝色、list、无文件夹、task、all。edit 每次打开按 `list` 回显，不沿用上一次草稿。

- [ ] **Step 3: 实现名称、预设色/自定义色、视图类型、文件夹、清单类型、智能可见性控件。**

名称必填；自定义色只接受 `#RRGGBB`；folder 允许 null。

- [ ] **Step 4: 实现组合联动和 mixed 普通编辑。**

- 选择 note：自动设 view=list、smartVisibility=all，禁用 board/timeline，隐藏智能可见性。
- 编辑 mixed：view 固定 list，显示智能可见性与兼容提示。类型控件包含当前只读语义“兼容混合（保留）”以及 task/note 迁移目标；保持兼容混合时，update patch 省略 `contentType`，因此可单独修改名称、颜色、文件夹或可见性。只有用户明确选择 task/note 时才提交类型迁移。
- create 永不提供 mixed。

- [ ] **Step 5: 实现右侧骨架预览。**

预览只消费表单值，不读取任务数据；分别绘制 list/board/timeline 示意，颜色跟随选中颜色。

- [ ] **Step 6: 实现弹窗语义和焦点陷阱。**

弹窗容器使用 `role="dialog"`、`aria-modal="true"`、`aria-labelledby` 指向“添加清单/编辑清单”标题。打开时记录 `document.activeElement` 并聚焦名称输入；Tab/Shift+Tab 循环于弹窗可聚焦元素；Escape 或背景点击关闭；提交期间禁用；错误显示但不清空表单；关闭后焦点返回原触发按钮。

- [ ] **Step 7: 编写组件测试。**

覆盖默认值、编辑回显、note 联动、mixed 保持时 patch 省略 contentType、mixed 显式迁移、自定义颜色、错误保留、dialog ARIA、Tab 循环、Escape 与焦点恢复、提交 payload。

User-run verification: `pnpm test -- src/renderer/components/ListSettingsDialog.test.tsx`

Expected: dialog tests PASS。

### Task 9: 在 App 接入清单 CRUD 和内容查询策略

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/store.ts` only if local state is insufficient

- [ ] **Step 1: 把 `VIEW_TITLES.all` 改为“任务”。**

- [ ] **Step 2: 用 App 局部状态管理设置弹窗。**

推荐形状：`{ mode: 'create' | 'edit'; list: ListDTO | null } | null`，不加入 Zustand。

- [ ] **Step 3: 增加 create/update/remove list mutations。**

成功后失效 `['lists']`；创建成功后导航到新清单；更新当前清单后保持选中；删除当前清单后导航到“任务”。失败时使用 Toast，并让弹窗保留输入。

- [ ] **Step 4: 按完整视图矩阵计算 `activeList` 和 `activeContentType`。**

- 有自定义 listId：取 DTO contentType。
- inbox 和 trash：mixed。
- all、today、next7、completed、quadrant：task。
- calendar 不渲染 ListPane，但实体类型仍视为 task。

- [ ] **Step 5: 按完整矩阵修正 notes query key、status 和参数。**

统一使用 `['notes', view, listId]`：

- inbox：enabled，传 `listId='inbox'`、status=active。
- trash：enabled，传 `listId=undefined`、status=deleted。
- 自定义 note/mixed 清单：enabled，传实际 listId、status=active。
- all、today、next7、completed、quadrant、calendar 以及自定义 task 清单：disabled。

- [ ] **Step 6: 按完整矩阵控制 tasks query。**

自定义 note 清单和 calendar 不请求任务；trash 请求 deleted tasks；completed 只请求 completed tasks；inbox、all、today、next7、quadrant 及 task/mixed 自定义清单保持对应查询。具体 listId 继续传入数据库以绕过智能过滤。

- [ ] **Step 7: 把 Sidebar 新事件和 `ListSettingsDialog` 接到 mutations。**

- [ ] **Step 8: 删除旧的清单名称内联创建路径，不影响文件夹快速创建。**

- [ ] **Step 9: 用源码检查确保 `all` 的用户可见文案只剩“任务”。**

Read-only check: `rg -n "全部|VIEW_TITLES|featureItems" src/renderer`

Expected: “全部”仅在确实表达数量/范围的非导航文案中存在，导航标题为“任务”。

### Task 10: 实现统一 openEntity 路由

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/components/SearchDialog.tsx` only if busy feedback is needed
- Modify: `src/renderer/components/CalendarView.tsx`
- Create: `src/renderer/App.test.tsx`

- [ ] **Step 1: 在 App 中实现 `openEntity({ kind, id })` 并计算精确目标查询。**

先调用 get：task 根据 status 路由 completed/trash/active，note 根据 status 路由 trash/active；活动且 listId=inbox 时 `setView('inbox')`，其他活动实体 `setView('all', entity.listId)`。

- [ ] **Step 2: 使用 `queryClient.fetchQuery` 等待精确目标集合进入缓存后再 selection。**

为以下目标建立与 App 主查询完全相同的 key/queryFn：

- active inbox task：`['tasks', 'inbox', null]`，view=inbox。
- active custom task：`['tasks', 'all', listId]`，view=all + listId。
- completed task：`['tasks', 'completed', null]`。
- deleted task：`['tasks', 'trash', null]`。
- active inbox note：`['notes', 'inbox', null]`，notes.list('inbox', 'active')。
- active custom note：`['notes', 'all', listId]`，notes.list(listId, 'active')。
- deleted note：`['notes', 'trash', null]`，notes.list(undefined, 'deleted')。

顺序是 get → 计算目标 → setView → await fetchQuery(targetOptions) → select。这样目标查询即使尚未挂载也已缓存。任何 get/fetch 失败都 Toast 且不打开空详情。

- [ ] **Step 3: 搜索选择改为调用 `openEntity`，关闭搜索只在成功启动打开流程后执行。**

- [ ] **Step 4: `window.doit.events.onOpenTask` 改为调用 `openEntity`。**

- [ ] **Step 5: CalendarView 的 onSelect 直接交给 `openEntity({ kind: 'task', id })`，不再无条件跳 all。**

- [ ] **Step 6: 编写 App 集成测试。**

用 QueryClientProvider 和 window.doit mocks 覆盖：普通 task list、list-only task、inbox task、inbox note、completed task、deleted task、deleted note、get/fetch 失败 Toast；断言 selection 发生前对应 fetch 已 resolve。

User-run verification: `pnpm test -- src/renderer/App.test.tsx`

Expected: openEntity routing tests PASS。

### Task 11: 让 ListPane 按清单类型提供新增能力

**Files:**
- Create: `src/renderer/components/QuickAddBar.tsx`
- Create: `src/renderer/components/QuickAddBar.test.tsx`
- Modify: `src/renderer/components/ListPane.tsx`

- [ ] **Step 1: 把现有 quick-add 表单提取到 `QuickAddBar`。**

它接收 `contentType: ListContentType`、提交回调、focus signal 和 disabled/readOnly；mixed 才显示任务/笔记切换。

- [ ] **Step 2: 在严格 task/note 类型中固定 kind，并在 prop 改变时重置内部 kind。**

- [ ] **Step 3: 保留 N 快捷键聚焦、Enter 提交、提交中禁用和成功后重新聚焦。**

- [ ] **Step 4: `ListPane` 增加 `contentType` prop，移除自身重复的快速新增状态。**

- [ ] **Step 5: 保持 completed/trash 不显示新增条。**

- [ ] **Step 6: 更新所有 ListPane 调用点并用 `rg` 检查 props 一致。**

Read-only check: `rg -n "<ListPane|contentType=" src/renderer`

Expected: 每个 ListPane 调用都显式传入 contentType。

- [ ] **Step 7: 编写 QuickAddBar 测试。**

覆盖 task 固定任务、note 固定笔记、mixed 显示切换、contentType prop 改变后 kind 重置、Enter 提交、提交中禁用；ListPane 测试或调用断言覆盖 completed/trash 隐藏新增条。

User-run verification: `pnpm test -- src/renderer/components/QuickAddBar.test.tsx`

Expected: QuickAddBar tests PASS。

### Task 12: 限制详情面板目标清单

**Files:**
- Modify: `src/renderer/components/DetailPanel.tsx`
- Create: `src/renderer/components/DetailPanel.test.tsx`

- [ ] **Step 1: 为 task 的清单下拉禁用 `contentType === 'note'` 的清单。**

- [ ] **Step 2: 为 note 的清单下拉禁用 `contentType === 'task'` 的清单。**

- [ ] **Step 3: 禁用项名称增加“（仅笔记）”或“（仅任务）”。**

- [ ] **Step 4: inbox 和 mixed 始终可选；当前值即使来自兼容旧数据也必须继续显示。**

- [ ] **Step 5: 后端错误仍走现有保存失败 Toast，前端限制不替代数据库校验。**

- [ ] **Step 6: 编写 DetailPanel 清单兼容性测试。**

任务详情断言 note 清单 disabled 且标注“仅笔记”；笔记详情断言 task 清单 disabled 且标注“仅任务”；inbox/mixed 可选；当前兼容旧值继续显示。

User-run verification: `pnpm test -- src/renderer/components/DetailPanel.test.tsx`

Expected: DetailPanel tests PASS；此命令由用户执行。

---

## Chunk 3: 看板、时间线与扁平化视觉

### Task 13: 实现时间线纯函数

**Files:**
- Create: `src/shared/timeline.ts`
- Create: `src/shared/timeline.test.ts`

- [ ] **Step 1: 定义最小输出模型。**

```ts
export interface TimelineItem {
  task: TaskDTO
  startDay: string | null
  endDay: string | null
  kind: 'span' | 'point' | 'unscheduled' | 'invalid'
  allDay: boolean
}

export interface TimelineModel {
  rangeStart: string
  rangeEnd: string
  days: string[]
  scheduled: TimelineItem[]
  unscheduled: TimelineItem[]
}
```

导出函数签名为：

```ts
export function buildTimelineModel(
  tasks: TaskDTO[],
  now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
): TimelineModel
```

运行时默认使用 Windows 本地时区；测试必须显式传入固定 IANA 时区，不能依赖测试进程环境变量。

- [ ] **Step 2: 实现 `localDate` 最高优先级。**

只要 localDate 存在，无论 allDay，输出单日全天 point，并忽略 timestamps 的展示位置。

- [ ] **Step 3: 实现 timestamp 回退并使用显式 `timeZone`。**

无 localDate 时，使用 `Intl.DateTimeFormat(..., { timeZone }).formatToParts()` 把 startAt/dueAt 转为目标时区日键；双日期合法为 span，同日仍是 span 的单日宽度，单日期为 point，全空为 unscheduled。

- [ ] **Step 4: 实现 startAt > dueAt 的 invalid 节点。**

在 dueAt 日定位，不改写 TaskDTO；返回 kind=invalid 供 UI 显示警告。

- [ ] **Step 5: 实现确定范围。**

任务最小/最大日各扩展 3 天，再与当前自然月首末日取并集；无日期任务时范围等于当前自然月。

- [ ] **Step 6: 重复任务只映射基础任务，不展开 occurrences；模型保留 task.repeatRule 供 UI 显示标记。**

- [ ] **Step 7: 编写固定系统时间与时区的纯函数测试。**

覆盖 localDate 两种 allDay、全天缺 localDate、显式传 `Asia/Shanghai` 与另一个固定时区的换日、同日、跨日、单 start、单 due、invalid、repeat、unscheduled、3 天缓冲和空列表。

User-run verification: `pnpm test -- src/shared/timeline.test.ts`

Expected: timeline pure-function tests PASS。

### Task 14: 实现 BoardView

**Files:**
- Create: `src/renderer/components/BoardView.tsx`
- Create: `src/renderer/components/BoardView.test.tsx`

- [ ] **Step 1: 定义 props。**

```ts
interface Props {
  title: string
  tasks: TaskDTO[]
  loading: boolean
  onSelect: (id: string) => void
  onCreateTask: (title: string) => Promise<unknown>
  onUpdate: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  onRefresh: () => Promise<void>
}
```

- [ ] **Step 2: 建立 high/medium/low/none 四列配置和分组。**

每列内部排序为 pinned desc、position asc，不引入额外用户排序状态。

- [ ] **Step 3: 在顶部复用 `QuickAddBar`，contentType 固定 task。**

- [ ] **Step 4: 用 DndContext 和 droppable 列实现跨列拖动，并闭合拒绝路径。**

拖到不同列调用并 `await onUpdate(task.id, { priority: target }, task.revision)`；同列不调用。拖放入口用 `void move(...).catch(async () => { await onRefresh() })` 或等价 try/catch 消费 Promise，避免未处理 rejection。App 的 `updateTask` 继续显示保存失败 Toast，`onRefresh` 失效并重新请求 tasks，恢复数据库真实状态。

- [ ] **Step 5: 卡片展示标题、截止日期、最多两个标签和子任务进度；点击打开详情。**

- [ ] **Step 6: 空列保持可投放，loading 使用轻量 skeleton。**

- [ ] **Step 7: 编写测试。**

覆盖四列分组、置顶/position 顺序、空列、点击选择、拖放更新 payload，以及 onUpdate reject 时 onRefresh 被调用且没有未处理 Promise。

User-run verification: `pnpm test -- src/renderer/components/BoardView.test.tsx`

Expected: BoardView tests PASS。

### Task 15: 实现 TimelineView

**Files:**
- Create: `src/renderer/components/TimelineView.tsx`
- Create: `src/renderer/components/TimelineView.test.tsx`
- Use: `src/shared/timeline.ts`

- [ ] **Step 1: 定义与 BoardView 对齐的 props，复用 task QuickAddBar。**

- [ ] **Step 2: 用 `buildTimelineModel(tasks, now)` 生成日期列和条目，不在组件内重复日期算法。**

- [ ] **Step 3: 渲染固定任务名列和可水平滚动日期轨道。**

每个日期列使用 CSS 自定义属性统一宽度；span 根据起止 day index 计算 grid-column。

- [ ] **Step 4: point 显示单日节点，invalid 显示警告图标与可访问标题，repeat 显示重复标记。**

- [ ] **Step 5: 未安排任务单独显示在轨道下方；点击任一条目调用 onSelect。**

- [ ] **Step 6: 空数据和 loading 状态提供与任务清单匹配的新增入口。**

- [ ] **Step 7: 编写组件测试。**

只验证模型到 DOM 的映射、标记、未安排和点击；日期算法留在 shared 测试，避免重复脆弱测试。

User-run verification: `pnpm test -- src/renderer/components/TimelineView.test.tsx`

Expected: TimelineView tests PASS。

### Task 16: 在 App 中按清单视图路由

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/components/CalendarView.tsx`

- [ ] **Step 1: 保持 quadrant/calendar 为顶级功能视图。**

- [ ] **Step 2: 当存在 activeList 且 contentType=task 时，根据 viewType 选择 ListPane/BoardView/TimelineView。**

- [ ] **Step 3: note/mixed 清单强制走 ListPane，即使旧异常 DTO 带 board/timeline 也不隐藏内容。**

后端仍会拒绝保存异常组合；渲染端采用安全回退。

- [ ] **Step 4: “任务”、today、next7、inbox、completed、trash 继续走 ListPane。**

- [ ] **Step 5: Board/Timeline 复用现有 createTask、updateTask、select 和 invalidate。**

Board 的 `onRefresh` 传入只失效 `['tasks']` 的异步函数；`updateTask` 负责 Toast，Board 负责捕获 rejection 和请求刷新，职责不重复。

- [ ] **Step 6: 加入开发期穷尽判断，保证新增 ListViewType 时 TypeScript 能提示未处理。**

User-run verification: `pnpm typecheck`

Expected: 0 TypeScript errors。

### Task 17: 实施组件级柔和扁平化样式

**Files:**
- Modify: `src/renderer/styles.css`
- Modify: `src/renderer/components/QuadrantView.tsx` only for semantic class names
- Modify: `src/renderer/components/TitleBar.tsx` only if semantic wrappers are needed
- Modify: `src/renderer/components/DetailPanel.tsx` only if semantic classes are needed

- [ ] **Step 1: 不修改全局颜色令牌，先增加主工作区局部排版规则。**

页面标题 22/700，导航与任务标题 14/500，当前导航 600，区域标题 12/600，辅助信息 11–12/400；范围内移除 uppercase。

- [ ] **Step 2: 软化结构线。**

只保留 titlebar bottom、sidebar right、detail left 和必要 row separator；颜色仍使用现有变量，不全局降低 border。

- [ ] **Step 3: 改造 nav/item/quick-add 状态。**

默认透明或浅底、无完整外框；hover 中性浅灰，selected/focus 主色浅底；focus-visible 继续清晰。

- [ ] **Step 4: 改造四象限。**

容器和卡片取消默认完整描边，用背景差、12px gap 和小面积 accent 表达；over 状态恢复主色反馈。

- [ ] **Step 5: 添加 ListSettingsDialog 样式。**

左右双栏、约 16px 圆角、柔和阴影、左表单右预览；窄窗口隐藏或下移预览，表单可滚动。

- [ ] **Step 6: 添加 BoardView 样式。**

四列使用浅背景和间距分区，卡片无厚边框；拖入列显示主色 ring。

- [ ] **Step 7: 添加 TimelineView 样式。**

固定名称列、低对比日期刻度、清单色/优先级色小面积任务条、横向滚动、未安排区。

- [ ] **Step 8: 软化详情面板与富文本编辑器。**

保留结构线和字段组细分隔，可编辑控件默认柔和背景、聚焦才强调描边；不改搜索弹窗、设置页、恢复页、Toast 和 FullCalendar 主体。

- [ ] **Step 9: 审查 light/dark 选择器，禁止新增只在浅色主题可读的硬编码文本色。**

Read-only check: `rg -n "#[0-9A-Fa-f]{3,8}|text-transform" src/renderer/styles.css`

Expected: 新增硬编码颜色仅限清单预设色/必要透明值；范围内无强制 uppercase。

### Task 18: 收尾测试、静态核对与用户手动验收

**Files:**
- Modify: `README.md` only if user-facing behavior or manual verification steps need补充
- Review: all files listed above

- [ ] **Step 1: 静态搜索旧契约残留。**

Read-only checks:

```powershell
rg -n "taskCount|label: '全部'" src electron
rg -n "lists\.create" src electron
rg -n "viewType|contentType|smartVisibility|itemCount" src electron
```

Expected: 第一条无旧字段/文案；第二条列出的每个调用都人工核对为单个配置对象或配置变量，并由随后 `pnpm typecheck` 作最终签名验证；第三条覆盖 shared、database、IPC、preload、App、dialog 和 Sidebar。

- [ ] **Step 2: 核对没有改动范围外页面的选择器或全局 token。**

检查 `styles.css` diff 时重点确认 settings/search/recovery/toast/fullcalendar 规则没有被批量改写。

- [ ] **Step 3: 用户手动执行自动化检查。Codex 不运行这些命令。**

```powershell
pnpm typecheck
pnpm test
```

Expected: TypeScript 0 errors；所有 Vitest suites PASS。

- [ ] **Step 4: 用户手动启动应用并验证导航。**

检查“任务”位置、只显示活动任务、具体清单互斥高亮、收集箱搜索/提醒打开路径。

- [ ] **Step 5: 用户手动验证清单生命周期。**

创建 task/note 清单、编辑六项配置、mixed 迁移提示、非法目标禁用、删除后内容进入收集箱、list-only 过滤矩阵。

- [ ] **Step 6: 用户手动验证三种视图。**

看板跨优先级拖动；时间线 span/point/invalid/repeat/未安排；笔记清单只能列表。

- [ ] **Step 7: 用户手动验证视觉。**

在浅色/深色和窄窗口分别检查字体层级、边框数量、hover/selected/focus/drag 状态、弹窗响应式和详情抽屉。

- [ ] **Step 8: 记录未执行构建。**

交付说明明确写出：按项目政策未执行 compile/build/package/install/launch，构建验证由用户完成。
