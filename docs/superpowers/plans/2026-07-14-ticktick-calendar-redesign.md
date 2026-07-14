# TickTick-style Calendar Redesign Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current three-view calendar card with a full-width, seven-view TickTick-style calendar that supports local lunar labels, safe bottom navigation, quick creation, drag/resize, and in-calendar task details.

**Architecture:** Keep FullCalendar for month, week, day, 3-day, and 2-week interaction-heavy views. Add focused React components for year, agenda, toolbar, dock, and quick creation, with pure date/lunar/color helpers shared across them. Extend the existing calendar DTO with list color and integrate selection/creation through `App` so the existing detail drawer opens without leaving the calendar.

**Tech Stack:** Electron, React 19, TypeScript, TanStack Query, FullCalendar 6, date-fns, Vitest, Testing Library, SQLite.

---

## Repository constraints

- Follow `D:/dida/AGENTS.md` instructions supplied in the thread.
- Do not use TDD. Implement each bounded unit first, then add focused tests.
- Do not run compile, build, package, install, or launch commands.
- Targeted Vitest commands are allowed because they are tests rather than builds.
- Work in the current workspace because it already contains substantial user changes; do not create a worktree or rewrite unrelated files.
- Do not make source commits during implementation because unrelated user changes share the same files. Keep edits surgical and report them for user review.
- Preserve the existing `data-detail-focus-fallback` change in `CalendarView.tsx` or replace it with an equivalent focus target.

## File map

**Create**

- `src/renderer/calendarDates.ts` — calendar view types, exact visible ranges, titles, navigation, local date keys, and creation-selection normalization.
- `src/renderer/calendarDates.test.ts` — post-implementation tests for range, navigation, and all-day normalization.
- `src/renderer/calendarLunar.ts` — lunar day, local holiday, and 24-solar-term labels.
- `src/renderer/calendarLunar.test.ts` — post-implementation tests for known labels and unsupported-Intl fallback.
- `src/renderer/calendarEvents.ts` — agenda grouping, year density aggregation, and event color helpers.
- `src/renderer/calendarEvents.test.ts` — post-implementation tests for sorting, counts, and color fallback.
- `src/renderer/components/CalendarToolbar.tsx` — title, add, view selector, date navigation, and defined more menu.
- `src/renderer/components/CalendarViewDock.tsx` — accessible seven-view bottom tab list.
- `src/renderer/components/CalendarYearView.tsx` — 12-month year heatmap and date/month navigation.
- `src/renderer/components/CalendarAgendaView.tsx` — month-bounded grouped agenda list.
- `src/renderer/components/CalendarQuickCreate.tsx` — focused task title form with normalized all-day/timed defaults.
- `src/renderer/components/CalendarView.test.tsx` — post-implementation component and interaction tests.

**Modify**

- `src/shared/types.ts` — add `listColor` to `CalendarItemDTO`.
- `electron/database.ts` — select/hydrate `lists.color` in every calendar item path.
- `electron/database.test.ts` — verify list color and completed occurrence semantics after implementation.
- `src/renderer/components/CalendarView.tsx` — replace current header/card with the orchestrator for seven views.
- `src/renderer/App.tsx` — calendar-specific main class, selection query, creation callback, and detail drawer integration.
- `src/renderer/App.test.tsx` — verify calendar event selection does not leave the calendar and loads the detail task.
- `src/renderer/styles.css` — full-width calendar shell, seven views, responsive/dark styles, and removal of the old calendar card treatment.

## Chunk 1: Shared model and pure calendar behavior

### Task 1: Calendar helpers

**Files:**
- Create: `src/renderer/calendarDates.ts`
- Create: `src/renderer/calendarLunar.ts`
- Create: `src/renderer/calendarEvents.ts`
- Create after implementation: `src/renderer/calendarDates.test.ts`
- Create after implementation: `src/renderer/calendarLunar.test.ts`
- Create after implementation: `src/renderer/calendarEvents.test.ts`

- [ ] **Step 1: Define the view model**

In `calendarDates.ts`, add `CalendarViewId` with `year | month | week | day | agenda | threeDay | twoWeek`, ordered view metadata for the toolbar/dock, and a `FULL_CALENDAR_VIEW` map for the five FullCalendar-backed views.

- [ ] **Step 2: Implement range, title, and navigation helpers**

Implement pure helpers in `calendarDates.ts` equivalent to:

```ts
export function calendarRange(view: CalendarViewId, anchor: Date): { start: Date; end: Date }
export function calendarTitle(view: CalendarViewId, anchor: Date): string
export function moveCalendarAnchor(view: CalendarViewId, anchor: Date, direction: -1 | 1): Date
export function localDateKey(date: Date): string
```

Use Sunday as week start. Agenda is the anchor's natural month. `threeDay` moves three days and `twoWeek` moves fourteen days.

Every range is a local-time `[start, end)` interval converted to ISO only at the API boundary:

- `year`: local January 1 through local January 1 of the next year.
- `month`: Sunday at/before the month's first day through Sunday after the week containing the month's last day. FullCalendar uses `fixedWeekCount={false}`, and its `datesSet` range replaces the provisional helper range once mounted so leading/trailing visible dates are never omitted.
- `week`: Sunday at/before the anchor through seven days later.
- `day`: local start of anchor day through local start of the next day.
- `agenda`: local first day of the anchor month through local first day of the next month.
- `threeDay`: local start of anchor day through three calendar days later.
- `twoWeek`: Sunday at/before the anchor through fourteen calendar days later.

`calendarTitle` has exactly two output formats, matching the reference: `year` returns `${year}年`; every other view returns `${month}月` from the anchor date, including ranges that cross a month or year boundary. Range detail remains visible in the column/date headers rather than expanding the toolbar title.

- [ ] **Step 3: Implement lunar and holiday labels**

In `calendarLunar.ts`, use `Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' }).formatToParts`. Add local solar holiday and lunar holiday maps plus the standard 24-term minute-offset calculation for 1900–2100. Expose:

```ts
export function calendarSecondaryLabel(date: Date): string
```

Priority is holiday/solar term, lunar month first day, then lunar day. Catch unsupported `Intl` behavior and return an empty string.

- [ ] **Step 4: Implement grouping and density helpers**

In `calendarEvents.ts`, add pure functions that group `CalendarItemDTO[]` by local start date, sort all-day before timed events, and count events per local date for year heatmap classes.

- [ ] **Step 5: Implement event color helpers**

In `calendarEvents.ts`, validate `#RRGGBB`, fall back to `#3974F6`, and return CSS custom properties (`--calendar-event-color`, `--calendar-event-bg`) consumed by both FullCalendar and custom views. Keep priority as a separate class.

- [ ] **Step 6: Implement creation-selection normalization**

In `calendarDates.ts`, define `CalendarCreateDraft` and:

```ts
export function createDraftFromSelection(start: Date, end: Date | null, allDay: boolean): CalendarCreateDraft
```

For a single all-day cell, return `localDate: localDateKey(start)`, `startAt: null`, and `dueAt: null`. For a multi-day all-day selection, return `localDate: localDateKey(start)`, `startAt: start.toISOString()`, and `dueAt: end!.toISOString()` without adding/subtracting milliseconds; `end` is already exclusive. For timed selection, return ISO `startAt` and `dueAt`, with `localDate: null`; when `end === null` (the time-axis `dateClick` path), set `dueAt` to exactly one elapsed hour after `start`.

- [ ] **Step 7: Add tests after implementation**

Cover all seven ranges/titles/navigation steps, Sunday week boundaries, leap-year February, grouping order, density counts, and invalid-color fallback. Use these fixed label fixtures at local noon in `Asia/Shanghai`: `2026-09-25` expects `中秋节`; `2026-09-07` expects `白露`. Stub the Chinese-calendar formatter to throw and expect an empty label for the fallback test. For DST-safe exclusive-end behavior, pass `2026-03-08T00:00:00-05:00` and `2026-03-09T00:00:00-04:00` to `createDraftFromSelection` and assert `dueAt === '2026-03-09T04:00:00.000Z'`, proving the supplied exclusive boundary is preserved instead of adding 24 hours.

- [ ] **Step 8: Run the targeted helper tests**

Run:

```powershell
pnpm vitest run src/renderer/calendarDates.test.ts src/renderer/calendarLunar.test.ts src/renderer/calendarEvents.test.ts
```

Expected: the helper test file passes. Do not run `pnpm typecheck` or any build command.

### Task 2: Calendar DTO list color

**Files:**
- Modify: `src/shared/types.ts`
- Modify: `electron/database.ts`
- Modify after implementation: `electron/database.test.ts`

- [ ] **Step 1: Extend the DTO**

Add required `listColor: string` to `CalendarItemDTO`.

- [ ] **Step 2: Carry list color through the query**

Change `calendarRange` to select `l.color AS list_color` alongside `t.*`. Read the color from the row once per task and include it in both non-repeating and repeating `CalendarItemDTO` construction paths.

- [ ] **Step 3: Preserve completion semantics**

Keep `t.status = 'active'`. Continue returning completed occurrences from active repeating series with `completed: true`; do not reintroduce fully completed tasks.

- [ ] **Step 4: Add database coverage after implementation**

Add a test named `calendar range carries list colors and completed occurrence state`. Create a task list with color `#12AB34`, create a dated task in that list, and assert its range item has `listColor === '#12AB34'`. Create a repeating task, complete one occurrence through the existing database API, query the containing range, and assert the matching occurrence keeps `completed === true` while the series remains active.

```ts
expect(item.listColor).toBe('#12AB34')
expect(completedOccurrence.completed).toBe(true)
```

- [ ] **Step 5: Run the targeted database test**

Run:

```powershell
pnpm vitest run electron/database.test.ts -t "calendar range carries list colors and completed occurrence state"
```

Expected: one named calendar test passes. Do not run build or typecheck.

## Chunk 2: Focused calendar UI components

### Task 3: Toolbar and safe bottom dock

**Files:**
- Create: `src/renderer/components/CalendarToolbar.tsx`
- Create: `src/renderer/components/CalendarViewDock.tsx`

- [ ] **Step 1: Build `CalendarToolbar`**

Props must include title, active view, lunar visibility, and callbacks for add, change view, previous, today, next, toggle lunar, and refresh. Use Lucide icons. Add exact accessible names: “新建日历任务”, “选择日历视图”, “上一个周期”, “回到今天”, “下一个周期”, and “更多日历操作”. The more menu contains exactly “显示/隐藏农历” and “刷新日历”; close it on selection, outside click, and Escape, then return focus to the trigger.

- [ ] **Step 2: Build `CalendarViewDock`**

Render all seven views as an accessible `role="tablist"`. Keep the order from the reference screenshots. Each item uses `role="tab"`, `aria-selected`, and roving `tabIndex` (`0` only on the active item). Click selects a view. Left/Right selects and focuses the previous/next view with wraparound; Home/End selects and focuses the first/last view.

- [ ] **Step 3: Keep state ownership in the orchestrator**

Neither component fetches data or mutates dates. They only emit callbacks.

### Task 4: Year, agenda, and quick-create views

**Files:**
- Create: `src/renderer/components/CalendarYearView.tsx`
- Create: `src/renderer/components/CalendarAgendaView.tsx`
- Create: `src/renderer/components/CalendarQuickCreate.tsx`

- [ ] **Step 1: Build `CalendarYearView`**

Generate 12 Sunday-first month matrices. Render date buttons with density levels, current-day state, optional secondary labels, and accessible names. Month heading selects month view; date selects day view. Do not create tasks directly from year cells.

- [ ] **Step 2: Build `CalendarAgendaView`**

Consume grouped events for the anchor month. Render date column, vertical time rail, and colored task buttons. Empty months show a compact empty state. Event click emits `taskId`.

- [ ] **Step 3: Build `CalendarQuickCreate`**

Use a compact modal/popover with title input, human-readable date/time summary, submit, and cancel. Import `CalendarCreateDraft` from `calendarDates.ts`; do not redefine it. Use this exact boundary:

```ts
interface CalendarQuickCreateProps {
  draft: CalendarCreateDraft
  onSubmit: (input: CreateTaskInput) => Promise<void>
  onCancel: () => void
}
```

The component owns title, submitting, and error state. It builds `CreateTaskInput` from the imported draft, awaits `onSubmit`, and catches rejection to show the message while preserving the title. Disable duplicate submit while pending, autofocus the title, and call `onCancel` on Escape. Focus restoration is owned by `CalendarView`, not this form.

- [ ] **Step 4: Define exclusive all-day behavior**

Single-day clicks use `localDate` and no `dueAt`. Multi-day selections use local-midnight ISO `startAt` and exclusive `dueAt`; never add or subtract a display day in view code.

### Task 5: Rebuild `CalendarView`

**Files:**
- Modify: `src/renderer/components/CalendarView.tsx`

- [ ] **Step 1: Replace the old feature header/card**

Compose `CalendarToolbar`, a content viewport, and `CalendarViewDock`. The root becomes `<section className="calendar-view">` and no longer uses the generic `feature-view` class. Keep `data-detail-focus-fallback` on the calendar title/focus target.

- [ ] **Step 2: Own unified state**

Track `activeView`, `anchorDate`, visible range, lunar visibility, pending repeat change, and optional create draft. Query by ISO range with TanStack Query. FullCalendar-backed views render with `key={`${activeView}:${localDateKey(anchorDate)}`}`, `initialView={FULL_CALENDAR_VIEW[activeView]}`, and `initialDate={anchorDate}`. Toolbar view changes update only `activeView`; previous/today/next update only `anchorDate`. `datesSet` compares serialized start/end with the current range and updates query range only when different; it never writes `anchorDate`, preventing feedback loops.

- [ ] **Step 3: Configure five FullCalendar views**

Use no internal toolbar and define:

```ts
views={{
  threeDay: { type: 'timeGrid', duration: { days: 3 } },
  twoWeek: { type: 'dayGrid', duration: { weeks: 2 } }
}}
```

Set Sunday first, current-time indicator, editable/selectable, event limits, custom day headers/cell labels, and list-color CSS variables.

Use the deterministic remount strategy from Step 2; do not call FullCalendar navigation APIs or maintain a second calendar date state.

The event adapter must set list-color CSS custom properties, a `calendar-priority-${priority}` class, `calendar-completed` when applicable, and `editable: !completed`. Custom event content renders a visible completion box, title, and formatted time; completed occurrences keep the completion indicator and reduced opacity. Month/2-week events use compact one-line layout, while time-grid events show title plus time range when height permits.

- [ ] **Step 4: Wire creation**

Map toolbar add, `dateClick`, and `select` to normalized drafts. Toolbar add always opens a single all-day draft for `anchorDate`: `{ allDay: true, localDate: localDateKey(anchorDate), startAt: null, dueAt: null }`. `dateClick` and `select` use `createDraftFromSelection`. Before opening, store a return-focus element in a ref: the add button supplied by `CalendarToolbar`, `dateClick.dayEl`, or the closest focusable element from `select.jsEvent.target`; fall back to the calendar title. Cancel closes the form and restores that element on the next animation frame. Successful creation closes the form without restoring the trigger because the parent opens and focuses the task detail drawer.

- [ ] **Step 5: Wire event actions**

Event click emits `onSelectTask(taskId)`. `CalendarView` receives an exact `onError(message: string): void` prop. Drag/resize reuses the existing repeat-scope dialog. Non-repeating update rejection calls `revert()` and `onError('日历更新失败，请重试')`. Repeating confirmation rejection calls the saved `revert()`, keeps no pending state, and calls the same error callback. Cancelling the repeat dialog calls `revert()` and clears pending state without reporting an error.

- [ ] **Step 6: Render custom views**

Use `CalendarYearView` for `year` and `CalendarAgendaView` for `agenda`, with the same query data and navigation state as FullCalendar views.

- [ ] **Step 7: Render loading, error, and empty states**

While a range query is pending, keep the calendar shell/toolbars mounted and show a lightweight content skeleton. On error, replace only the content viewport with a message and “重试” button wired to `calendarQuery.refetch()`. Empty FullCalendar and year ranges keep their full grid with no events; an empty agenda renders its compact empty state.

- [ ] **Step 8: Add post-implementation component tests**

Mock FullCalendar at its boundary. Test exact toolbar labels, dock Left/Right/Home/End behavior, seven-view toolbar/dock synchronization, safe year/agenda rendering, toolbar/dateClick/select create drafts, quick-create rejection retaining title, loading/error/retry/empty states, event list-color/priority/completed adapter output, event selection, refresh, lunar toggle, repeat confirmation, and update rollback.

- [ ] **Step 9: Run the targeted component test**

Run:

```powershell
pnpm vitest run src/renderer/components/CalendarView.test.tsx
```

Expected: the component tests pass.

## Chunk 3: Application integration and final styling

### Task 6: Keep task details inside calendar

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify after implementation: `src/renderer/App.test.tsx`

- [ ] **Step 0: Record shared-file baselines before editing**

Run:

```powershell
git status --short
git diff -- src/renderer/App.tsx src/renderer/styles.css src/renderer/components/CalendarView.tsx src/shared/types.ts electron/database.ts electron/database.test.ts
```

Keep this output available while editing. Existing hunks include the focused desktop shell and `data-detail-focus-fallback`; calendar work must layer onto them instead of replacing them.

- [ ] **Step 1: Add calendar-specific layout state**

Set `className="main-content calendar-active"` when `view === 'calendar'`. Existing `showTaskNavigation` already hides the second navigation column; preserve that behavior.

- [ ] **Step 2: Load selected calendar tasks by ID**

Add a query enabled when the selection is a task not present in the active list/search query. Use `window.doit.tasks.get(selection.id)` and merge its data into `selectedTask` without changing `view`.

- [ ] **Step 3: Replace calendar routing selection**

Pass `onSelectTask={(id) => openDetail({ kind: 'task', id })}` instead of `openEntity`. Remove `view !== 'calendar'` from `DetailPanel.open`. Supply `onError={(message) => showToast({ message })}` so calendar update failures use the existing toast path.

- [ ] **Step 4: Add calendar task creation callback**

Use the exact `onCreateTask: (input: CreateTaskInput) => Promise<void>` contract expected by `CalendarQuickCreate`. Call the existing tasks API, invalidate task/calendar/list queries, and open the created task detail. Resolve with `void` on success. Do not catch the API error in `App`; allow rejection to propagate to `CalendarQuickCreate`, which retains the title and displays the failure.

- [ ] **Step 5: Add App-level coverage after implementation**

Test that selecting a calendar event keeps the store view at `calendar`, calls `tasks.get(id)`, and opens `DetailPanel` with the returned task.

### Task 7: TickTick-style calendar CSS

**Files:**
- Modify: `src/renderer/styles.css`

- [ ] **Step 1: Add full-bleed calendar layout**

Override `.main-content.calendar-active` padding and its child radius/shadow. `CalendarView` no longer carries `feature-view`; also set calendar-specific padding/background explicitly so no generic feature spacing survives. Make `.calendar-view` a three-row layout: toolbar, content, reserved dock zone.

- [ ] **Step 2: Style toolbar and dock**

Match the reference's low-border compact controls. Keep the dock visually floating but positioned inside its own layout row so it never overlays calendar content.

- [ ] **Step 3: Restyle FullCalendar**

Use thin neutral grid lines, Sunday-first headers, blue today badge, tight month event bars, time-axis blocks, all-day strip, and CSS-variable list colors. Retain priority marker classes separately.

- [ ] **Step 4: Style year, agenda, and quick create**

Implement the 4×3 year matrix, blue density scale, agenda timeline, pastel event cards, and compact quick-create surface. Include `:root[data-theme="dark"]` adjustments.

- [ ] **Step 5: Add responsive and reduced-motion behavior**

At 960–1179px reduce gaps/font density without hiding required controls. Keep all seven dock items available. Honor the existing reduced-motion rule.

### Task 8: Focused verification and handoff

**Files:**
- Review all files listed above.

- [ ] **Step 1: Run only targeted tests**

Run exactly:

```powershell
pnpm vitest run src/renderer/calendarDates.test.ts src/renderer/calendarLunar.test.ts src/renderer/calendarEvents.test.ts src/renderer/components/CalendarView.test.tsx src/renderer/App.test.tsx electron/database.test.ts
```

Expected: all listed test files pass and Vitest exits 0. Do not run compile, build, package, install, dev server, preview, or application launch commands.

- [ ] **Step 2: Perform static checks**

Run:

```powershell
git diff --check -- src/shared/types.ts electron/database.ts electron/database.test.ts src/renderer/App.tsx src/renderer/App.test.tsx src/renderer/styles.css src/renderer/calendarDates.ts src/renderer/calendarDates.test.ts src/renderer/calendarLunar.ts src/renderer/calendarLunar.test.ts src/renderer/calendarEvents.ts src/renderer/calendarEvents.test.ts src/renderer/components/CalendarView.tsx src/renderer/components/CalendarView.test.tsx src/renderer/components/CalendarToolbar.tsx src/renderer/components/CalendarViewDock.tsx src/renderer/components/CalendarYearView.tsx src/renderer/components/CalendarAgendaView.tsx src/renderer/components/CalendarQuickCreate.tsx
$newCalendarFiles = @('src/renderer/calendarDates.ts','src/renderer/calendarDates.test.ts','src/renderer/calendarLunar.ts','src/renderer/calendarLunar.test.ts','src/renderer/calendarEvents.ts','src/renderer/calendarEvents.test.ts','src/renderer/components/CalendarView.test.tsx','src/renderer/components/CalendarToolbar.tsx','src/renderer/components/CalendarViewDock.tsx','src/renderer/components/CalendarYearView.tsx','src/renderer/components/CalendarAgendaView.tsx','src/renderer/components/CalendarQuickCreate.tsx')
foreach ($file in $newCalendarFiles) { "--- $file ---"; git diff --no-index --check -- NUL $file 2>&1 }
foreach ($file in $newCalendarFiles) { "--- $file ---"; git diff --no-index --unified=3 -- NUL $file }
rg -n "calendar-card|headerToolbar" src/renderer/components/CalendarView.tsx src/renderer/styles.css
git diff -- src/renderer/App.tsx src/renderer/styles.css src/renderer/components/CalendarView.tsx src/shared/types.ts electron/database.ts electron/database.test.ts
git status --short
```

Expected: tracked-file `git diff --check` exits 0; each untracked-file `--no-index --check` may exit 1 because the file differs from `NUL` but prints no trailing-whitespace/blank-at-EOF diagnostics, and the following `--no-index` output exposes its full content for inspection; `rg` prints no stale selector/config matches; the scoped tracked diff still contains the pre-edit focused-shell and focus-fallback hunks plus only calendar-related additions; `git status` lists the known pre-existing changes and the new calendar files.

- [ ] **Step 3: Report unrun verification explicitly**

Hand off manual commands for the user:

```powershell
pnpm typecheck
pnpm test
pnpm dev
```

State that these were not run by Codex under the repository policy.
