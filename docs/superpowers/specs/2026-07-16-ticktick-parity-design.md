# Doit 滴答清单 8.1.2 本地桌面对齐设计

## 目标与边界

Doit 在保留本地优先、单用户、离线运行和自有品牌的前提下，对齐本机滴答清单 Windows 8.1.2 的桌面信息架构、交互与视觉。范围覆盖任务、智能清单、文件夹/清单/栏目、列表/看板/时间线、日历、四象限、专注、习惯、完整任务详情、外观、字体、设置、备份和滴答兼容导出。

不实现账号、云同步、多人协作、订阅、第三方日历、位置提醒、倒数日，也不复制滴答清单的商标、头像、插画、主题照片或音频素材。现有笔记、搜索、标签和过滤器继续保留并服务于本期功能，但不扩展为新的一级模块。

## 架构与数据

- 继续使用 Electron 主进程、隔离 preload、React renderer 和 SQLite；按任务/清单、日历、四象限、专注、习惯、资源/外观、导出拆分领域服务。
- 从 schema v3 顺序迁移：v4 任务扩展/附件/模板，v5 专注，v6 习惯，v7 资源/字体/外观。启动顺序固定为：在打开任何 SQLite 连接前处理 `restore-state.json`；随后以 `migrate:false` 打开现有数据库并只读确定 schema 版本；若需要升级，先由启动协调器生成包含当前 DB 与 assets 的在线 v2 保护备份，确认归档可重新校验后才调用显式 `database.migrate()`。每步迁移在事务内完成，失败时不更新版本并保留保护备份。首次启动没有现有数据库时直接创建 v7，不生成空保护备份。
- 附件、导入字体和主题背景统一存入 `userData/assets`，数据库保存相对路径、哈希、MIME、大小和引用信息。资源使用临时复制、文件头校验和原子改名。
- 专注计时在主进程运行，以持久化时间戳计算，renderer 只显示状态；系统睡眠、窗口隐藏和 renderer 重载不丢计时。
- 任务、习惯打卡和专注记录使用同一时区与本地日期规则，通过统一实体变更事件驱动 React Query 刷新。

## 产品行为

- 今天包含逾期和当天任务；明天严格匹配下一本地日期；最近 7 天覆盖从今天开始的连续七个本地日期；收集箱是不可删除的默认清单。
- 列表、看板、时间线共享分组、排序、显示已完成和按作用域持久化的偏好。支持 Ctrl/Shift 多选、批量编辑、拖拽、快捷键、命令面板、任务模板和日期/标签/清单/优先级识别。
- 任务详情支持持续时间、多提醒、复杂重复、跳过单次、优先级、清单/栏目、标签、父子任务、检查项日期/提醒、置顶、不会做、富文本、附件和预计专注时长。
- 日历支持年/月/周/日/多日/日程视图，任务新建、拖选、拖动、缩放、复制、多选、单次/系列重复编辑、待安排任务，以及任务/习惯/专注条目开关。
- 四象限支持名称、顺序、清单/标签/日期/优先级/指定任务规则、AND/OR、排序、显示已完成、象限新建和跨象限拖拽。
- 专注支持番茄/正计时、关联任务或习惯、暂停恢复、休息轮次、专注笔记、补录/编辑记录、白噪声和统计。白噪声使用程序化噪声和有许可清单的原创/CC0 循环音频。
- 习惯支持图标/颜色、频率、自动/手动/一次完成三种打卡模式、目标单位、多提醒、日志/心情、补签、归档恢复、月历和年度热力图。
- 外观支持经典/卡片、浅色/深色/跟随系统、预置非专有色板、自定义强调色/背景图、亮度/模糊/表面透明度、密度、字号、字体、计数和完成样式。

## 接口与兼容

- 扩展任务、检查项和设置 DTO；新增专注、习惯、资源、字体、外观和联合日历条目 DTO。新增字段对 renderer 消费者保持可选，数据库 hydrate 后始终返回完整默认值。
- 旧接口 `calendar.range(start,end)` 保持 tasks-only 与原 `CalendarItemDTO[]` 返回类型；新增 `calendar.entries(start,end,options?)` 返回 `CalendarEntryDTO[]`，其中 `options` 默认 `{ tasks: true, habits: true, focus: true }`。任务分支保留原字段并固定 `kind='task'`，新习惯/专注分支始终带辨识字段。旧 renderer 不会接收到新条目。
- preload 新增以下确定接口，所有日期范围为 `[start,end)` ISO 时间或本地 `YYYY-MM-DD`，列表结果一次返回本地数据集且不分页；所有参数经 Zod 校验，返回既有 `Result<T>`，错误继续使用 `VALIDATION_ERROR/NOT_FOUND/CONFLICT/DATABASE_ERROR/BACKUP_ERROR/PERMISSION_ERROR/INTERNAL_ERROR`：

```ts
interface DoitAPIExtension {
  tasks: {
    abandon(id: ID): Promise<Result<TaskDTO>>
    skipOccurrence(id: ID, occurrenceKey: string): Promise<Result<void>>
  }
  calendar: {
    range(start: string, end: string): Promise<Result<CalendarItemDTO[]>>
    entries(start: string, end: string, options?: { tasks?: boolean; habits?: boolean; focus?: boolean }): Promise<Result<CalendarEntryDTO[]>>
  }
  templates: {
    list(): Promise<Result<TaskTemplateDTO[]>>
    create(name: string, taskId: ID): Promise<Result<TaskTemplateDTO>>
    createTask(templateId: ID, overrides?: Partial<CreateTaskInput>): Promise<Result<TaskDTO>>
    remove(id: ID): Promise<Result<void>>
  }
  focus: {
    current(): Promise<Result<FocusSessionDTO | null>>
    start(input: { mode: 'pomodoro' | 'stopwatch'; phase?: FocusPhase; linkKind?: FocusLinkKind; linkId?: ID; targetSeconds?: number; note?: string }): Promise<Result<FocusSessionDTO>>
    pause(): Promise<Result<FocusSessionDTO>>
    resume(): Promise<Result<FocusSessionDTO>>
    finish(note?: string): Promise<Result<FocusRecordDTO | null>>
    cancel(): Promise<Result<void>>
    records(start?: string, end?: string): Promise<Result<FocusRecordDTO[]>>
    addRecord(input: CreateFocusRecordInput): Promise<Result<FocusRecordDTO>>
    updateRecord(id: ID, patch: Partial<CreateFocusRecordInput>): Promise<Result<FocusRecordDTO>>
    removeRecord(id: ID): Promise<Result<void>>
    stats(start: string, end: string): Promise<Result<FocusStatsDTO>>
  }
  habits: {
    list(includeArchived?: boolean): Promise<Result<HabitDTO[]>>
    create(input: CreateHabitInput): Promise<Result<HabitDTO>>
    update(id: ID, patch: Partial<CreateHabitInput>): Promise<Result<HabitDTO>>
    archive(id: ID): Promise<Result<HabitDTO>>
    restore(id: ID): Promise<Result<HabitDTO>>
    remove(id: ID): Promise<Result<void>>
    stats(id: ID, start: string, end: string): Promise<Result<HabitStatsDTO>>
  }
  habitCheckIns: {
    list(habitId: ID, start?: string, end?: string): Promise<Result<HabitCheckInDTO[]>>
    set(habitId: ID, localDate: string, amount: number, note?: string, mood?: HabitMood): Promise<Result<HabitCheckInDTO>>
    remove(habitId: ID, localDate: string): Promise<Result<void>>
  }
  assets: {
    taskAttachments(taskId: ID): Promise<Result<AttachmentDTO[]>>
    importTaskAttachment(taskId: ID): Promise<Result<AttachmentDTO | null>>
    importBackground(): Promise<Result<AssetDTO | null>>
    remove(id: ID): Promise<Result<void>>
  }
  fonts: {
    system(): Promise<Result<string[]>>
    imported(): Promise<Result<FontAssetDTO[]>>
    import(): Promise<Result<FontAssetDTO | null>>
    remove(id: ID): Promise<Result<void>>
  }
  exports: { ticktickCompat(): Promise<Result<TickTickCompatExportDTO | null>> }
}

type ExtendedEntityChangedEvent = {
  entity: 'template' | 'focus' | 'habit' | 'asset' | 'settings'
  action: 'created' | 'updated' | 'deleted' | 'restored'
  id?: ID
}

type TaskStatus = 'active' | 'completed' | 'abandoned' | 'deleted'
interface TaskDTO {
  id: ID; listId: ID; parentTaskId: ID | null; sectionId: ID | null; parentPath: Array<{ id: ID; title: string }>
  title: string; description: RichTextDocument; descriptionText: string; status: TaskStatus; priority: Priority; pinned: boolean
  startAt: string | null; dueAt: string | null; allDay: boolean; localDate: string | null; timezone: string
  repeatRule: RepeatRuleDTO | null; estimatedFocusMinutes: number | null; position: number; revision: number
  createdAt: string; updatedAt: string; completedAt: string | null; abandonedAt: string | null; deletedAt: string | null
  tags: TagDTO[]; checkItems: CheckItemDTO[]; reminders: ReminderDTO[]; attachments: AttachmentDTO[]
}
interface CheckItemDTO {
  id: ID; taskId: ID; title: string; completed: boolean; position: number
  dueAt: string | null; reminderAt: string | null
}

type CalendarEntryDTO =
  | (CalendarItemDTO & { kind: 'task' })
  | { kind: 'habit'; id: ID; habitId: ID; title: string; start: string; end: null; allDay: false; completed: boolean; color: string }
  | { kind: 'focus'; id: ID; recordId: ID; title: string; start: string; end: string; allDay: false; color: string }

type FocusPhase = 'focus' | 'short-break' | 'long-break'
type FocusLinkKind = 'task' | 'habit'
type HabitMood = 'great' | 'good' | 'neutral' | 'bad' | null

interface FocusSessionDTO {
  id: ID; mode: 'pomodoro' | 'stopwatch'; phase: FocusPhase; status: 'running' | 'paused'
  linkedKind: FocusLinkKind | null; linkedId: ID | null; linkedTitle: string | null
  startedAt: string; pausedAt: string | null; pausedSeconds: number; targetSeconds: number | null; note: string
}
interface FocusRecordDTO {
  id: ID; mode: 'pomodoro' | 'stopwatch'; linkedKind: FocusLinkKind | null; linkedId: ID | null; linkedTitle: string | null
  startedAt: string; endedAt: string; durationSeconds: number; note: string; createdAt: string
}
interface CreateFocusRecordInput {
  mode: 'pomodoro' | 'stopwatch'; linkedKind?: FocusLinkKind | null; linkedId?: ID | null; linkedTitle?: string | null
  startedAt: string; endedAt: string; durationSeconds: number; note?: string
}
interface FocusStatsDTO {
  totalSeconds: number; sessionCount: number; focusedDays: number
  daily: Array<{ date: string; seconds: number; sessions: number }>
  byEntity: Array<{ kind: FocusLinkKind | 'unlinked'; id: ID | null; title: string; seconds: number }>
}
interface FocusSettingsDTO {
  focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number; longBreakEvery: number
  autoStartBreak: boolean; autoStartFocus: boolean; notificationSound: boolean
  whiteNoise: 'none' | 'white' | 'pink' | 'brown' | 'rain' | 'cafe' | 'water'; whiteNoiseVolume: number
}

interface HabitFrequencyDTO { type: 'daily' | 'weekly' | 'specific-days'; target: number; daysOfWeek: number[] }
interface HabitDTO {
  id: ID; name: string; encouragement: string; icon: string; color: string; section: 'morning' | 'afternoon' | 'evening' | 'other'
  frequency: HabitFrequencyDTO; checkInMode: 'auto' | 'manual' | 'complete'; targetAmount: number; unit: string
  reminderTimes: string[]; showInToday: boolean; showInNext7: boolean; logsEnabled: boolean; checkedStyle: 'check' | 'icon'
  position: number; archivedAt: string | null; createdAt: string; updatedAt: string
}
type CreateHabitInput = Omit<HabitDTO, 'id' | 'position' | 'archivedAt' | 'createdAt' | 'updatedAt'> & { position?: number }
interface HabitCheckInDTO {
  id: ID; habitId: ID; localDate: string; amount: number; completed: boolean; mood: HabitMood
  note: string; createdAt: string; updatedAt: string
}
interface HabitStatsDTO { completedDays: number; currentStreak: number; bestStreak: number; totalAmount: number; checkIns: HabitCheckInDTO[] }

interface TaskTemplateDTO { id: ID; name: string; snapshot: CreateTaskInput; createdAt: string; updatedAt: string }
interface AssetDTO { id: ID; kind: 'attachment' | 'background' | 'font'; relativePath: string; mimeType: string; size: number; sha256: string; createdAt: string }
interface FontAssetDTO extends AssetDTO { kind: 'font'; family: string }
interface AttachmentDTO { id: ID; taskId: ID; assetId: ID; name: string; mimeType: string; size: number; createdAt: string }
interface TickTickCompatExportDTO { path: string; listCount: number; taskCount: number; warnings: string[] }
interface AppearanceSettingsDTO {
  interfaceStyle: 'classic' | 'card'; colorTheme: 'blue' | 'mint' | 'purple' | 'amber' | 'custom'; accentColor: string
  backgroundAssetId: ID | null; backgroundBrightness: number; backgroundBlur: number; surfaceOpacity: number
  density: 'compact' | 'comfortable' | 'spacious'; fontFamily: string; fontAssetId: ID | null; fontSize: number
  showSidebarCounts: boolean; completedTaskStyle: 'line-through' | 'fade' | 'plain'
}
interface SettingsDTO {
  theme: 'system' | 'light' | 'dark'; globalShortcut: string; launchAtLogin: boolean
  notificationsEnabled: boolean; notificationSoundEnabled: boolean; defaultListId: ID
  defaultDate: 'none' | 'today' | 'tomorrow'; defaultPriority: Priority; defaultReminderMinutes: number | null
  smartDateParsing: boolean; weekStartsOn: 0 | 1; quadrantRules: QuadrantRulesDTO
  features: { quadrant: boolean; calendar: boolean; focus: boolean; habits: boolean; search: boolean }
  smartLists: Record<'inbox' | 'today' | 'tomorrow' | 'next7' | 'all' | 'completed' | 'abandoned' | 'trash', boolean>
  appearance: AppearanceSettingsDTO; focus: FocusSettingsDTO
}
```
- 新领域变更分别广播 `template/focus/habit/asset/settings` 事件；focus 当前会话通过 `focus.current()` 拉取，计时显示由持久化时间戳推导，不发送高频秒级 IPC。
- `.doit-backup` 升级到 v2，包含数据库和资源；导入同时接受 v1 和 v2。
- 滴答兼容包使用 Todoist CSV 公开格式：每个清单独立 CSV，最多 300 个任务一片，栏目映射 section，任务层级映射 INDENT，标签写入标题中的 `@标签`；同时附 ICS、manifest 和 unsupported 报告，不静默丢弃不可表达的数据。

## 确定状态模型

### 任务与重复实例

- “不会做”在外部 DTO 中是 `status='abandoned'`，数据库为 `status='completed' + abandoned_at`，从而兼容旧 CHECK 约束。它计入不会做视图，不计入已完成和活跃计数；恢复清除 `abandoned_at/completed_at` 并回到 active；删除时 `status_before_delete` 保留其语义。`tasks.abandon(id)` 始终作用于整个任务；若为重复任务则终止整个系列的后续生成。单次实例不使用不会做，改走 `tasks.skipOccurrence(id, occurrenceKey)`，仅写该实例的跳过 exception。
- 重复实例由 `(task_id, occurrence_key)` 唯一标识。单次完成只写 `completed_at`；跳过写 `deleted_at`；单次移动写 override start/due；系列修改更新主任务并保留已经完成/跳过的历史 exception。一个实例可有 override 与完成状态，但 `deleted_at` 优先使它不显示。
- `localDate` 只用于全天任务；有 `localDate` 时智能清单优先使用它，否则使用 `dueAt`，再否则使用 `startAt`。时间戳均保存 UTC ISO，时区保存 IANA 名称。跨午夜任务按结束日期用于到期筛选、按完整区间进入日历；改变系统时区不改 UTC 时间，全天日期保持原 localDate。最近 7 天使用 `[today, today+7)`，避免八天范围。
- 检查项属于任务并级联删除，日期/提醒随检查项删除；附件关联行随任务删除，底层资源仅在没有任务、字体或背景引用后清理；模板保存创建时的值快照，不随来源任务变化；预计专注以分钟整数保存。

### 专注

- 数据库同时最多存在一个 `focus_sessions` 行。状态为 running 或 paused，phase 为 focus/short-break/long-break；start 在已有会话时返回 CONFLICT。
- pause 写 `paused_at`；resume 把暂停秒数累加到 `paused_seconds` 并清空 paused_at；显示耗时为 `now-startedAt-pausedSeconds-currentPause`。睡眠期间 running 会话继续计时，paused 会话不计；重启后按同一公式恢复。
- finish 将有效专注秒数写入不可变历史记录并删除会话；cancel 只删除会话；休息阶段不写专注记录。番茄目标取开始时的设置快照，后续设置修改不影响已运行会话。

### 习惯

- 频率固定为 daily、weekly(target 次/周) 或 specific-days(daysOfWeek)。日期使用 `YYYY-MM-DD`，每个习惯每天最多一个 check-in。
- complete 模式任意正值即完成；auto 模式每次操作累加 1；manual 模式写入用户输入量；完成条件统一为 amount >= targetAmount。补签与当天打卡走同一 upsert，移除打卡删除该日期记录。
- 归档仅写 archived_at 并保留历史；恢复清空 archived_at；删除级联删除打卡。连续天数只对该频率应执行的日期计算，非计划日不打断 streak。

## 资源和备份安全协议

- renderer 只能传 opaque asset ID，不能传任意路径。主进程将所有相对路径 canonicalize 后验证仍位于 `userData/assets`。允许 TTF/OTF、受支持图片及普通附件；字体/单附件不超过 20 MB、每任务最多 20 个附件、背景图不超过 50 MB。全局 payload 配额为最多 999 个文件（包含 `doit.db`、不计 `manifest.json`）且 `doit.db + assets` 解压总大小最多 950 MB，因此资源最多 998 个文件。每次数据库事务提交和资源导入前后都用相同口径检查，超限则回滚/删除 staging 并返回 `CONFLICT`；v2 导出也以相同口径预检，确保每个成功生成的包可被本应用重新导入。
- 文件扩展名、MIME 和 magic bytes 必须一致；文件名不参与目标路径，目标名使用 UUID；SHA-256 在复制前后都验证。系统字体通过固定 `font-list@2.1.0` 枚举，字体失效回退为 `Segoe UI Variable, Microsoft YaHei UI, sans-serif`。
- v2 归档固定包含 `manifest.json`、`doit.db` 和 `assets/<relative-path>`。manifest 的 payload 文件清单列出除 `manifest.json` 自身以外每个文件的相对路径、大小和 SHA-256；导入限制与写入配额一致：payload 最多 999 个文件且总解压大小最多 950 MB。禁止绝对路径、`..`、反斜杠逃逸、重复条目和符号链接。
- 恢复先解压到数据目录同卷临时目录，校验 manifest、所有哈希、数据库 integrity、schemaVersion、外键和数据库引用的资源集合。切换前关闭当前数据库并 fsync staging 内容；在数据目录写入并 fsync `restore-state.json`，依次记录 `staged`、`old-db-renamed`、`old-assets-renamed`、`new-db-installed`、`new-assets-installed`、`verified` 阶段以及正式、rollback、staging 路径。每次单项 rename 后 fsync 父目录，再推进日志阶段；不存在的 assets 目录也以显式 `hadAssets=false` 记录。
- 应用在任何数据库打开或创建之前检查 `restore-state.json` 并按逐项阶段幂等处理：`staged` 清理 staging 并保留旧数据；两个 `old-*-renamed` 阶段把已经改名的项目逐项回滚；两个 `new-*-installed` 阶段先校验已安装的新项目，二者齐全且校验成功则前滚到 verified，否则先移走已安装的新项目再逐项恢复 rollback；`verified` 清理 rollback、staging 和状态日志。所有动作都以源/目标是否存在为前置条件，重复执行得到相同结果。由此即使在任一单项 rename 后进程崩溃，下一次启动也不会在缺失的正式路径创建空数据库。切换前另创建当前 DB 与 assets 的 v2 保护备份；可捕获异常立即执行相同恢复流程。
- v1 恢复只替换数据库并保留当前 assets；缺失引用按无资源处理并生成警告。v2 恢复拒绝缺失资源，允许归档中存在未引用资源但恢复后清理。自动 `.db` 备份仍只用于数据库快速恢复，完整导出/保护备份使用 v2 归档。

## 滴答兼容导出协议

- ZIP 根目录包含 `manifest.json`、`unsupported.json`、`calendar.ics` 和 `lists/*.csv`。同名清单以稳定 ID 后缀消歧；每清单按父任务前置、同级 position 顺序输出，优先按完整任务树装入分片，所有分片严格不超过 300 个 task 行。单棵任务树超过剩余容量或自身超过 300 项时在边界拆分：后续分片中的第一个溢出节点提升为该分片的根任务（`INDENT=1`），其 DESCRIPTION、manifest 和 unsupported 都记录原父任务 ID、原层级和完整父路径；其后代层级相对平移，仍限制为 4。section 行不计 task 上限；独立 Doit 笔记按最多 300 条一片另存 CSV 并显式降级为 task。
- CSV 使用 UTF-8 BOM、CRLF 和 RFC 4180 双引号转义，固定表头为 `TYPE,CONTENT,DESCRIPTION,PRIORITY,INDENT,AUTHOR,RESPONSIBLE,DATE,DATE_LANG,TIMEZONE,DURATION,DURATION_UNIT`。生成内容使用 task/section；Todoist 的 note 行表示上一条任务的评论，不能承载独立 Doit 笔记，因此不得把独立笔记错误写成 note。父任务 INDENT=1，最多四级导出，超深层级压到 4 并写 warning；优先级高/中/低/无映射 1/2/3/4；标签转成内容末尾的 `@escaped_label`，空格和保留字符替换为下划线并在 manifest 记录映射。
- DATE 使用 Todoist 可解析的 ISO 本地日期时间或 RRULE 对应英文表达：英文重复表达逐行写 `DATE_LANG=en`，中文自然语言才写 `zh_CN`，静态 ISO 日期统一写 `en`；TIMEZONE 写任务 IANA 时区。DURATION 有正整数预计专注分钟时写数值且 `DURATION_UNIT=minute`，无时长时两列分别写空值和 `None`。描述保留换行并正确 CSV 转义。公式前缀 `=,+,-,@` 的用户文本前置单引号，防止 CSV 注入。
- 标签先转为安全名称；若多个原标签映射到同一名称，第二个起追加稳定标签 ID 的前 8 位后缀，manifest 记录一对一映射和冲突 warning，禁止静默合并。
- ICS 使用稳定 `UID=doit-task-id@local`、UTC DTSTAMP、全天 VALUE=DATE、定时 UTC DTSTART/DTEND、RRULE 与 EXDATE；文本按 RFC 5545 转义并按 UTF-8 八位组折行。
- manifest 版本为 1，列出生成时间、分片、数量、标签映射、哈希和 warning。unsupported 按实体 ID/类型/原因列出完成/不会做状态、习惯、专注、主题、附件二进制及无法表达字段。验收通过滴答官方 Todoist 导入通道导入合成包并在 Windows 客户端核对，不使用真实数据。

## 设置、视觉与可验证性

- 设置覆盖功能开关、任务默认日期/清单/优先级/提醒、智能日期识别、周起始日、通知声音、全局/应用快捷键、智能清单显隐、主题/密度/计数/完成样式、系统与导入字体、背景资源、专注参数、备份恢复和兼容导出。旧设置缺少字段时使用下表默认值；系统主题变化实时更新，用户显式主题不跟随系统。

| 设置 | 默认值 |
| --- | --- |
| 功能开关 | 日历、四象限、专注、习惯、搜索全部开启 |
| 主题/界面/密度 | `system` / `classic` / `comfortable` |
| 字体/字号 | `Segoe UI Variable, Microsoft YaHei UI, sans-serif` / `13px` |
| 色板/强调色 | `blue` / `#3974F6` |
| 背景 | 无；亮度 100；模糊 0；表面不透明度 100 |
| 计数/完成样式 | 显示计数 / 删除线 |
| 默认任务 | 收集箱 / 无日期 / 无优先级 / 无提醒 |
| 智能日期识别 | 开启 |
| 周起始日 | 周一 |
| 通知/声音 | 开启 / 开启 |
| 智能清单显隐 | 收集箱、今天、明天、最近 7 天、全部、已完成、不会做、回收站全部显示 |
| 专注 | 25 分钟；短休息 5 分钟；长休息 15 分钟；每 4 轮长休；不自动开始；白噪声关闭；音量 35 |
- 参考采集必须覆盖任务三视图、全部智能清单、快速添加、任务详情所有属性、日期/重复/提醒弹层、空/加载/错误/长内容、日历全部视图、四象限规则、专注各状态、习惯创建/详情/统计、设置各页和深色模式，并为每张截图关联验收用例。
- 截图在 Windows 100% 显示缩放、应用 100% 页面缩放、相同窗口尺寸、字体就绪、动画结束且无加载指示时采集。动态时间、光标、用户数据和系统标题栏使用固定 mask；逐通道差异超过 10/255 的像素才计入差异，总数不得超过有效区域 2%，稳定边界和文字基线不得超过 1px。
- 1140×768、1064×694 是主基线，960/1366 和深色模式是回归矩阵。10,000 个任务列表的键盘/点击输入到视觉响应 p95 小于 100 ms，主线程超过 50 ms 的 long task 在 30 秒滚动用例中不超过 2 个；全年日历查询和五年习惯热力图各在 500 ms 内完成数据库查询；renderer 使用虚拟列表避免一次渲染全部任务。
- 需求追踪按“计划条目 → DTO/表/API → UI 状态 → 自动测试 → 参考截图”维护在同一验收文档中，Review 时逐行关闭。

## 验收与交付

- 视觉主基线为 1140×768 和 1064×694、Windows 100% 缩放；稳定区域和文字基线误差不超过 1px，有效区域像素差阈值为 2%。
- 自动测试覆盖纯函数/组件、SQLite/IPC/迁移和跨模块行为；合成数据完成备份恢复与滴答导入验收，不传输真实用户数据。
- 完成后执行需求映射、全 diff、迁移/恢复、IPC/路径安全、时区、可访问性、性能、视觉和导出兼容 Review，修复阻塞项后再提交。
- 采用 `codex/ticktick-parity` 功能分支和 conventional commits，最终推送该分支，不直接更新远端 main。
- 保留开始时 main 的脏工作树，不 reset 或覆盖用户改动；`.playwright-cli/`、`output/` 和临时截图不提交。
- 已知 `better-sqlite3` ABI 146/137 不匹配会阻断数据库测试；依赖重装、原生模块重建、构建、安装和启动由用户手动执行，Codex只运行不触发安装/构建的静态或测试命令并根据用户输出修复。
