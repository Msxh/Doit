# Doit 对齐滴答清单 8.1.2：需求追踪与验收台账

更新时间：2026-07-17。状态说明：`自动通过` 表示已由不触发构建的测试验证；`代码完成/手验待办` 表示实现已落地，但依仓库政策仍需用户手动构建、启动或在本机滴答清单中做最终验收。

| 计划条目 | DTO / 表 / 主进程接口 | Renderer / 交互落点 | 自动证据 | 状态 |
| --- | --- | --- | --- | --- |
| 今天、明天、最近 7 天、收集箱、全部及状态清单 | `TaskScope`、`listTasks()`、本地日期 SQL | `Sidebar`、`ListPane`、完成分组；按习惯自身开关在今天/连续七日本地日期中展示并直接打卡，侧栏计数合并相同日程且“有内容时显示”不会遗漏仅含习惯的清单 | `database.test.ts`、`completedSection.test.ts`、`smartHabits.test.ts`、`ListPane.test.tsx`、`App.integration.test.tsx` | 任务/习惯组件自动通过；任务 SQL 待 SQLite ABI |
| 文件夹→清单→栏目→任务→子任务 | folders/lists/sections、`parent_task_id`、relocate API | Sidebar 拖放、SectionManager、任务树缩进/展开；任务详情列出直接子任务、完成进度、优先级及完成/恢复/进入操作；拖放两个未分组清单后在侧栏内命名文件夹，文件夹与栏目重命名使用 Enter/失焦提交、Escape 取消的行内编辑，失败保留草稿供重试 | `Sidebar.test.tsx`、`SectionManager.test.tsx`、`ListPane.test.tsx`、`DetailPanel.test.tsx`、App 集成测试 | 自动通过 |
| 标签、过滤器、智能清单显隐与计数 | tags/filters/settings、严格 IPC schema；完成/不会做过滤与搜索 SQL 分离；智能清单三态及任务/笔记分项计数；标签与过滤器侧栏分区可独立显隐，设置使用嵌套字段增量合并避免连续修改互相覆盖 | Sidebar、OrganizationSettings、可逆简单/高级表达式编辑、标签行内重命名、搜索页内命名并保存过滤器、直接操作失败反馈、搜索筛选、SettingsDialog | `OrganizationSettings.test.tsx`、`SearchResultsView.test.tsx`、`SearchControls.test.tsx`、`search-schema.test.ts`、`Sidebar.test.tsx`、`SettingsDialog.test.tsx`、`ipcValidation.test.ts` | 组件与契约自动通过；计数/状态 SQL 待 SQLite ABI |
| 列表/看板/时间线与按作用域偏好 | `ViewPreferenceDTO`、view_preferences；显式无日期可覆盖全局默认日期 | ViewPreferenceBar、BoardView、TimelineView；任务源逐页读取，不在 10,000 项截断；看板每列内联新增并写入对应优先级/栏目/清单/标签/日期，失败保留草稿；标签和时间分组支持跨列拖拽并更新对应属性；时间分组及逾期样式按应用时区划界 | `taskPages.test.ts`、`BoardView.test.tsx`、`TimelineView.test.tsx`、`taskGrouping.test.ts`、`ListPane.test.tsx`；默认日期覆盖在 `database.test.ts` | 组件自动通过；默认日期 SQL 待 SQLite ABI |
| 快速添加、日期识别、模板与默认值 | `TaskTemplateDTO`、templates API、Settings 默认值 | QuickAddBar、解析器、模板选择；任务详情使用锚定弹层命名并保存模板，失败保留名称供重试；设置中查看来源任务并确认删除模板 | `quickAddParser.test.ts`、`QuickAddBar.test.tsx`、`DetailPanel.test.tsx`、`OrganizationSettings.test.tsx` | 自动通过 |
| 应用内快捷键与命令面板 | Renderer 本地命令，不新增高权限 IPC | `Ctrl+K` 同时搜索与执行命令；空输入列出常用命令，`>` 前缀可按名称/描述/关键词筛选并回车执行；覆盖新建任务/清单、智能清单、日历、四象限、专注、习惯和设置，服从功能开关 | `SearchDialog.test.tsx`、App 键盘回归 | 自动通过 |
| 任务详情完整属性 | Task/CheckItem/Attachment/Reminder DTO，v4/v7 表 | DetailPanel、原子日期草稿、多提醒、到期/完成重复、BYDAY/COUNT/UNTIL、高级 RRULE 保留、置顶、预计专注、附件与专注入口；预计专注和空标题在无效或保存失败时恢复服务端快照；检查事项标题使用 Enter/失焦保存、Escape 取消的行内编辑，不调用系统 prompt | `TaskSchedulePicker.test.tsx`、`DetailPanel.test.tsx`；`database.test.ts` 覆盖全天 DST、COUNT、跳过及检查项重置 | 组件自动通过；SQLite 重复边界待 ABI |
| 任务右键菜单 | duplicate/convert/deep-link/sticky-window IPC | 列表、看板、时间线共享光标定位菜单；支持鼠标右键及 Shift+F10/菜单键；日期/优先级/移动/标签/专注/副本/链接/便签/笔记/删除 | `TaskActionsMenu.test.tsx`、`ListPane.test.tsx`、`BoardView.test.tsx`、`TimelineView.test.tsx`、`StickyTaskWindow.test.tsx`、用户 1118×763 截图 | 自动通过；主窗口视觉待手验 |
| 批量任务操作 | 复用 tasks.update/relocate/complete/remove | Ctrl/Meta、Shift 范围选择及批量工具栏 | `ListPane.test.tsx` | 自动通过 |
| 日历年/月/周/日/多日/日程与待安排 | 真正可辨识的 `CalendarEntryDTO = task | habit | focus`、occurrence API；v7 occurrence 全天/本地日期覆盖 | FullCalendar、Year/Agenda、ArrangePanel、拖选/移动/缩放/多选/复制；重复实例调整在写入前明确选择“仅本次/整个系列” | `calendarEvents.test.ts`、`CalendarView.test.tsx`、`zonedDate.test.ts`；数据库测试覆盖跨系统/任务时区的全天跨度、跨越视窗的普通/重复任务、DST、移出原范围的单次 occurrence、习惯 `[start,end)` 边界 | 组件自动通过；SQLite occurrence 边界待 ABI |
| 日历任务/习惯/专注开关 | calendar.entries options；专注日历条目按真实区间相交读取，恰好在视窗起点结束的记录不重复出现 | CalendarToolbar 三类开关；年视图对混合条目统一朗读为“日程”，日程视图的习惯/专注条目不暴露空操作按钮 | `CalendarView.test.tsx`、`CalendarSupplementaryViews.test.tsx`；专注区间 SQL 在 `database.test.ts` | 组件自动通过；专注区间 SQL 待 SQLite ABI |
| 四象限规则、排序、创建及跨象限拖放 | `QuadrantRulesDTO`、settings、quadrantPatch；独立全任务查询；拖放日期、截止时刻与 IANA 时区原子对齐 | QuadrantView、QuadrantRulesDialog、自定义名称/顺序、完成项显隐 | `quadrant.test.ts`、`QuadrantView.test.tsx`、`QuadrantRulesDialog.test.tsx`，含 DST 跨时区补丁 | 自动通过 |
| 番茄/正计时、恢复、休息轮次与统计 | focus_sessions/focus_records、FocusScheduler、focus API；独立全任务查询；记录与统计按开始时间归属自然月，日历另用区间相交查询，避免跨月重复计时；统计范围必须正向 | FocusView、任务/习惯关联、编辑/补录、白噪声设置；白噪声由应用根层的持久化当前会话驱动，切换到任务/日历等模块不会因 FocusView 卸载而中断，暂停/结束立即停止；未启动表盘显示当前阶段设置时长，长时正计时显示小时段；按本地自然月读取全部记录且均可编辑，跨月无需重载；仅编辑备注/关联时保留含暂停会话的精确时间戳与实际专注时长；当前会话恢复失败时禁止启动竞争会话并提供重试 | `focusTime.test.ts`、`FocusView.test.tsx`、`focusAudio.test.tsx`、`useLocalDay.test.tsx`、`ipcValidation.test.ts`；区间 SQL 在 `database.test.ts` | 组件与契约自动通过；睡眠/通知及区间 SQL 待手验 |
| 习惯频率、三种打卡、日志/心情/补签/归档/统计 | habits/checkins/reminder_fires、habits API；年度完成/热力图按请求范围，累计量与当前/最佳连续按完整历史；非计划日、未来日期和归档习惯拒绝新增打卡 | HabitsView 创建、早晨/下午/晚上/其他分组、完成样式、可关闭日志弹层、打卡、月历、年度热力图；今天未完成不会提前清零昨日连续，跨年连续不截断；今天/最近 7 天复用完整数量、日志与心情打卡弹层；习惯读取失败与真实空工作区明确区分并可重试；图标输入完整保留肤色、ZWJ 等多码点 Emoji | `habitSchedule.test.ts`、`HabitsView.test.tsx`、`smartHabits.test.ts`、`ListPane.test.tsx`；全历史统计与打卡写入约束在 `database.test.ts` | 纯函数与组件自动通过；SQLite 写入/聚合待 ABI |
| 主题、界面、密度、色板、背景与完成样式 | `AppearanceSettingsDTO`、settings | SettingsDialog 与 CSS 设计令牌 | `SettingsDialog.test.tsx`、`styles.test.ts` | 自动通过；深色/四宽度视觉待手验 |
| Windows 字体与导入字体 | Asset/Font DTO、`font-list@2.1.0`、assets API | 字体枚举、导入/删除与回退；字体与背景资源操作防重入，文件读取/校验失败统一显示在设置页并恢复按钮供重试 | 路径测试、`SettingsDialog.test.tsx` | 代码完成/手验待办 |
| 附件/背景/字体资源安全 | assets/task_attachments、magic/hash/配额/引用计数；文件头与 SHA-256 共享一次受大小上限约束的读取；备份生成与恢复均重新核对数据库快照中的资源类别、文件头、MIME、大小及 SHA-256 | DetailPanel、SettingsDialog | `pathSecurity.test.ts`；引用计数及清空回收站零引用回收在 `database.test.ts` | 路径/文件内容自动通过；SQLite ABI 待手验 |
| v1/v2 备份、保护备份与崩溃恢复 | BackupManifest v2、restore-state 状态机、恢复模式 IPC 白名单；新建每日/每周、手动与保护备份均为含数据库和资源的 v2，每周备份在本周首次启动生成；备份发现、恢复与轮换只接受备份目录内的普通 `.db` / `.doit-backup` 文件；完整/保护归档在原子替换前重新打开并核对 manifest、payload 数量、大小及 SHA-256 | SettingsDialog 防重入及操作/列表错误反馈、RecoveryScreen；全部可用备份均可访问，备份目录读取失败不会误报为空并可重新读取 | `SettingsDialog.test.tsx`、`pathSecurity.test.ts`、`RecoveryScreen.test.tsx`；数据库/归档集成待 ABI | 路径、写后自校验与 UI 自动通过；归档恢复手验待办 |
| v4→v7 无损迁移与整段回滚 | schema_migrations、嵌套事务、迁移前 v2 保护包 | RecoveryScreen | `database.test.ts` 新增 v7 晚期失败整段回滚 | SQLite ABI 待手验 |
| 滴答兼容导出 | Todoist CSV、ICS、manifest、unsupported；每个清单至少一个 CSV，空清单保留表头、空栏目写为 `section` 行；文件夹/布局/标签层级/过滤器/模板/occurrence 降级明示；大小写标签冲突及每个跨分片父子关系均明确降级；任务、不会做和回收站查询逐页读取，不受单次 10,000 项数据库上限截断；manifest 列出每个任务/笔记分片、条目数、树降级及哈希；替换目标 ZIP 前重新打开并逐项核对 manifest、数量、大小和 SHA-256 | 设置中的兼容导出 | `compatExport.test.ts` 9 项，含空结构保留、无截断分页、CSV/ICS 注入、跨时区、跨多日全天结束边界、标签唯一化、重复起始日期降级、任务树分片及成品哈希校验 | 自动通过；合成包导入滴答待手验 |
| 日期时间、提醒通知与任务默认值 | Settings schema；时间格式/周首/农历/周数/时区；隐私/持续提醒/音量；持续时间/分类提醒/标签/位置默认值；快捷改期、日历整组移动及重复任务推进只重新布防依赖截止时间的相对提醒，绝对提醒与检查事项绝对提醒不会因旧时间被错误重复触发 | SettingsDialog、日历/日程/日期弹层、系统通知与本地合成完成音；应用跨本地午夜后自动刷新任务范围/侧栏计数、日历、习惯与专注统计；即使未来 48 小时无候选也在下一本地日边界重新扫描，通知动作失败不逃逸到主进程 | `timeFormat.test.ts`、`useLocalDay.test.tsx`、`reminders.test.ts`、`feedbackSound.test.ts`、`SettingsDialog.test.tsx`；默认值和提醒重布防 SQL 在 `database.test.ts` | 组件与契约自动通过；默认值/提醒 SQL 待 SQLite ABI |
| IPC、深链与窗口隔离 | Zod schema、恢复模式白名单、真实日期/时区/RRULE/体积校验；排序 ID 去重、完成 occurrence ISO 校验；日历展开限 400 天、习惯逐日统计限 370 天；拥有窗口/顶层 frame/精确本地 Renderer 原点校验、`doit://task/` | 主窗口、便签窗口、首次启动握手 | `ipcValidation.test.ts`、`trustedRenderer.test.ts`、`deepLinks.test.ts`、App/便签测试 | 自动通过 |

## 当前自动验证结果

- 非 SQLite 全量：62 个测试文件、287 个测试全部通过。
- 数据库测试文件现有 61 项；因本机 Node/Electron `better-sqlite3` ABI 不一致未执行。
- 三种任务视图共享右键菜单、专注关联与完整月记录、四象限全量任务源、完整恢复备份列表、跨时区全天范围与 App 回归均已纳入上述全量测试。
- 任务详情已能显示并操作已有直接子任务；本地午夜时钟会推动日期敏感查询跨日，专注记录与统计使用开始时间归属完整自然月，日历使用严格区间相交语义。
- 2026-07-17 对本机滴答清单 Windows 8.1.2 做了只读参考采集，确认了 1140×780 下的白色活动轨/中性侧栏、四象限、专注、习惯、七种日历视图及设置页智能清单布局；未创建、修改或删除用户数据。
- Renderer 的命名流程已不再调用系统 `window.prompt`；过滤器、模板、标签、文件夹及拖放合并均使用应用内可重试编辑器。
- 路径安全、普通备份文件边界、兼容导出成品哈希与 Renderer 原点隔离均包含在上述全量回归中。
- `git diff --check`：无补丁空白错误；仅 Git 的既有 CRLF 提示。
- 未运行 `typecheck`、build、package、install 或 launch，遵守仓库的用户手动构建政策。

## 完成交付前仍需关闭

1. 用户为 Node ABI 137 重建 `better-sqlite3` 后执行 `electron/database.test.ts`（当前 61 项），验证 v1→v7、晚期失败整段回滚、恢复只读打开、附件引用计数/回收站清理，以及全天 DST/跨时区/跨视窗区间、专注开始时间归属与严格日历相交边界、单次 occurrence 移动、任务日期不变量、习惯日历开区间、完成/不会做过滤与搜索、有限重复、跳过边界、任务默认值、相对/绝对提醒改期与重复推进语义、侧栏分区显隐持久化及习惯全历史统计；随后再按 Electron ABI 146 重建用于应用启动。
2. 用户手动构建并启动后，在 1140×768、1064×694、960/1366 宽度及浅/深色模式采集 Doit 截图；按设计规格执行稳定区域 1px/2% 差异验收，重点核对本次 200×573px 任务右键菜单和独立便签窗口。
3. 用纯合成数据导出兼容 ZIP，经滴答清单“导入 Todoist”通道验收 CSV 分片、栏目、层级、标签、日期和 ICS；核对 `unsupported.json` 明确列出所有降级项。
4. 完成全 diff、可访问性、性能和恢复中断演练后，再按阶段创建 conventional commits 并推送 `origin/codex/ticktick-parity`。
