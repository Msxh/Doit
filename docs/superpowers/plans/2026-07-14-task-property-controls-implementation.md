# Doit Task Property Controls Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the approved inline task-property toolbar with a full date/time-range popover, deterministic priority colors, and editable colored labels shared by the task list and detail panel.

**Architecture:** Keep SQLite and validation in the Electron main process, expose one typed `tags.update` bridge, and move schedule mapping plus task-update ordering into focused renderer utilities/hooks. Compose reusable property controls in both `ListPane` and `DetailPanel`; only the list owns which task row is expanded and virtual-row measurement.

**Tech Stack:** Electron 42, React 19, TypeScript, Vite/electron-vite, SQLite/better-sqlite3, Zod, TanStack Query/Virtual, date-fns, Lucide React, Vitest, Testing Library.

**Design reference:** `docs/superpowers/specs/2026-07-14-task-property-controls-design.md`

**Repository constraints:** `D:\dida` is currently a Git repository on branch `main`; the plan document already has an uncommitted user-owned modification, which the implementing agent must preserve. Commit steps may run only after checking the live worktree and must stage the exact allowlisted files for that task. Per `AGENTS.md`, implementation may create tests but must not run compile, test, package, install, or launch commands; every command below is a manual user verification command and must not be executed by the implementing agent.

---

## Planned File Structure

### Main process and shared contract

- Modify `src/shared/types.ts` — add `TagPatchInput` and the typed `tags.update` bridge method.
- Modify `electron/database.ts` — implement strict tag creation/update behavior.
- Create `electron/validation.ts` — own reusable Zod schemas for tag names, colors, IDs, and patches.
- Modify `electron/ipc.ts` — register validated `doit:tags:update` and use shared tag schemas.
- Modify `electron/preload.ts` — expose `window.doit.tags.update` only.
- Modify `electron/database.test.ts` — cover tag metadata persistence and stable error cases.
- Create `electron/validation.test.ts` — cover tag patch validation without importing Electron.

### Renderer domain and update ordering

- Modify `src/renderer/api.ts` — preserve stable app error codes in a typed `DoitApiError`.
- Create `src/renderer/task-properties/schedule.ts` — own schedule draft types, state mapping, validation, shortcuts, and patch generation.
- Create `src/renderer/task-properties/localTime.ts` — convert current-zone wall-clock input to UTC with explicit DST behavior.
- Create `src/renderer/task-properties/recurrence.ts` — parse/build the supported RRULE subset.
- Create `src/renderer/task-properties/tagColors.ts` — derive accessible tag foreground/background colors.
- Create `src/renderer/task-properties/useRevisionedTask.ts` — serialize revisioned task writes and refresh the confirmed task.
- Create `src/renderer/task-properties/usePriorityQueue.ts` — implement optimistic last-value-wins priority saving.
- Create `src/renderer/task-properties/useTagQueue.ts` — implement the specified coalesced/serial tag state machine.
- Create matching tests under `src/renderer/task-properties/*.test.ts(x)`.

### Reusable controls

- Create `src/renderer/components/task-properties/PropertyPopover.tsx` — portal, focus, outside-click, Escape, and viewport flipping.
- Create `src/renderer/components/task-properties/TagBadge.tsx` — colored dot/text/tinted background.
- Create `src/renderer/components/task-properties/PriorityPicker.tsx` — four accessible flags.
- Create `src/renderer/components/task-properties/TagPicker.tsx` — search, multi-select, create, rename, and recolor.
- Create `src/renderer/components/task-properties/DateTimePopover.tsx` — date/time-range calendar, reminders, recurrence, clear confirmation, and conflict choice.
- Create `src/renderer/components/task-properties/TaskPropertyBar.tsx` — inline composition and low-frequency More menu.
- Create component tests beside these files.

### Existing UI integration

- Create `src/renderer/useResolvedTheme.ts` and its test — resolve explicit/system theme for reactive color props.
- Modify `src/renderer/store.ts` and create `src/renderer/store.test.ts` — carry the one-shot subtask focus request.
- Modify `src/renderer/App.tsx` — pass shared task/tag mutations and invalidate all affected queries.
- Create `src/renderer/App.test.tsx` — verify shared mutation/error/invalidation ownership.
- Modify `src/renderer/components/ListPane.tsx` — open via ellipsis/right-click, render one inline bar, and remeasure virtual rows.
- Modify `src/renderer/components/DetailPanel.tsx` — replace native date/select/details controls with the shared property controls.
- Inspect `src/renderer/components/QuadrantView.tsx` and `CalendarView.tsx` — confirm existing priority classes consume shared tokens; do not add calendar/tag data.
- Modify `src/renderer/components/SettingsDialog.tsx` — reuse color-aware tag creation/editing behavior where appropriate.
- Create `src/renderer/components/SettingsDialog.test.tsx` — verify callback-only metadata editing and failure retention.
- Modify `src/renderer/styles.css` — property-control layout, exact priority tokens, tag treatments, dark theme, focus, flipping, and reduced motion.
- Create `src/renderer/components/ListPane.test.tsx` and `src/renderer/components/DetailPanel.test.tsx`.

---

## Chunk 1: Contracts, Persistence, and Pure Schedule Logic

### Task 1: Add the strict tag metadata contract

**Files:**
- Modify: `src/shared/types.ts:20-45, 235-250`
- Create: `electron/validation.ts`
- Modify: `electron/database.ts:266-281`
- Modify: `electron/ipc.ts:1-20, 73-75`
- Modify: `electron/preload.ts:28-31`
- Modify: `src/renderer/api.ts:1-8`
- Modify: `electron/database.test.ts`
- Create: `electron/validation.test.ts`

- [ ] **Step 1: Add the shared tag patch and typed error interfaces**

Add this contract to `src/shared/types.ts`:

```ts
export interface TagPatchInput {
  name?: string
  color?: string
}

// inside DoitAPI.tags
update(id: ID, patch: TagPatchInput): Promise<Result<TagDTO>>
```

Keep `TagDTO` unchanged. Do not add a tag revision column or expose SQL/paths to the renderer.

- [ ] **Step 2: Preserve stable IPC error codes in the renderer**

Replace the generic error created by `unwrap` in `src/renderer/api.ts` with:

```ts
export class DoitApiError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'DoitApiError'
  }
}

export function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new DoitApiError(result.error.code, result.error.message, result.error.details)
  return result.data
}
```

Import `AppErrorCode` and `Result` from `src/shared/types.ts`. Existing callers may continue treating the value as `Error`; conflict-aware hooks must narrow with `instanceof DoitApiError`.

- [ ] **Step 3: Create focused Zod schemas for tag operations**

Create `electron/validation.ts` with exported schemas so IPC and tests share the same rules:

```ts
import { z } from 'zod'

export const entityIdSchema = z.string().min(1).max(128)
export const tagNameSchema = z.string().trim().min(1, '标签名称不能为空').max(100)
export const tagColorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/, '标签颜色格式不正确')
export const tagPatchSchema = z.object({
  name: tagNameSchema.optional(),
  color: tagColorSchema.optional()
}).refine((patch) => patch.name !== undefined || patch.color !== undefined, '至少修改一个标签字段')
```

Keep unrelated task/note schemas in `electron/ipc.ts`; do not turn this task into a general validation refactor.

- [ ] **Step 4: Make tag creation and update return deterministic errors**

In `electron/database.ts`:

- Change duplicate `createTag` behavior from returning the existing tag to throwing `new AppException('CONFLICT', '标签名称已存在')`.
- Add `updateTag(id: string, patch: TagPatchInput): TagDTO`.
- Read the existing row first and throw `NOT_FOUND` if absent.
- Merge only supplied fields, trim `name`, and perform the update in a transaction.
- On a case-insensitive unique-name violation, throw `CONFLICT`; on other SQLite failures, throw `DATABASE_ERROR` without logging tag text.
- Return `{ id, name, color }` read back from SQLite.

Implementation shape:

```ts
updateTag(id: string, patch: TagPatchInput): TagDTO {
  const current = this.db.prepare('SELECT id, name, color FROM tags WHERE id = ?').get(id) as TagDTO | undefined
  if (!current) throw new AppException('NOT_FOUND', '标签不存在')
  const next = { name: patch.name?.trim() ?? current.name, color: patch.color ?? current.color }
  try {
    this.db.transaction(() => {
      this.db.prepare('UPDATE tags SET name = ?, color = ? WHERE id = ?').run(next.name, next.color, id)
    })()
  } catch {
    const conflict = this.db.prepare('SELECT id FROM tags WHERE name = ? COLLATE NOCASE AND id <> ?').get(next.name, id)
    if (conflict) throw new AppException('CONFLICT', '标签名称已存在')
    throw new AppException('DATABASE_ERROR', '标签更新失败')
  }
  return this.db.prepare('SELECT id, name, color FROM tags WHERE id = ?').get(id) as TagDTO
}
```

- [ ] **Step 5: Wire the validated IPC and preload bridge**

In `electron/ipc.ts`, register:

```ts
handle('doit:tags:update', (id, patch) => {
  const tag = database.updateTag(entityIdSchema.parse(id), tagPatchSchema.parse(patch))
  onDataChanged({ entity: 'tag', id: tag.id })
  return tag
})
```

Use `tagNameSchema` and `tagColorSchema.optional()` for `doit:tags:create`. In `electron/preload.ts`, add only:

```ts
update: (id, patch) => ipcRenderer.invoke('doit:tags:update', id, patch)
```

- [ ] **Step 6: Add tag persistence and validation tests**

Append database cases that prove:

- create persists the selected hex color;
- duplicate create returns `CONFLICT` instead of silently reusing;
- update renames and recolors without changing tag relationships;
- case-insensitive duplicate update returns `CONFLICT`;
- missing tag returns `NOT_FOUND`.

Create `electron/validation.test.ts` covering empty Patch, blank/overlong names, malformed colors, and valid partial updates. Tests are written after implementation to comply with repository instructions; do not invoke the TDD skill.

- [ ] **Step 7: Record manual verification commands without running them**

Manual user command:

```powershell
pnpm test -- electron/database.test.ts electron/validation.test.ts
```

Expected when the user runs it: both files pass; duplicate names report `CONFLICT`; no Electron window is launched.
Expected process result: exit code `0`, `electron/database.test.ts` and `electron/validation.test.ts` both reported as passed, zero failed tests.

- [ ] **Step 8: Commit conditionally**

If the user has initialized Git before execution:

```powershell
git add src/shared/types.ts src/renderer/api.ts electron/validation.ts electron/database.ts electron/ipc.ts electron/preload.ts electron/database.test.ts electron/validation.test.ts
git commit -m "feat: add editable tag metadata contract"
```

Otherwise, skip the commit and report that the workspace is still not a Git repository.

### Task 2: Implement pure schedule draft mapping and validation

**Files:**
- Create: `src/renderer/task-properties/schedule.ts`
- Create: `src/renderer/task-properties/localTime.ts`
- Create: `src/renderer/task-properties/recurrence.ts`
- Create: `src/renderer/task-properties/schedule.test.ts`
- Create: `src/renderer/task-properties/localTime.test.ts`
- Create: `src/renderer/task-properties/recurrence.test.ts`

- [ ] **Step 1: Define a renderer-only schedule draft model**

Create these focused types in `schedule.ts`:

```ts
export type ScheduleMode = 'date' | 'range'

export interface ReminderDraft {
  key: string
  offsetMinutes: number | null
  triggerAt: string | null
}

export interface ScheduleDraft {
  mode: ScheduleMode
  allDay: boolean
  date: string
  dueTime: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  reminders: ReminderDraft[]
  repeatRule: RepeatRuleDTO | null
  timezone: string
  cleared: boolean
}
```

Do not place React state or DOM logic in this file.

- [ ] **Step 2: Implement the approved state-to-field mapping**

Export:

```ts
export function taskToScheduleDraft(task: TaskDTO): ScheduleDraft
export function scheduleDraftToPatch(task: TaskDTO, draft: ScheduleDraft): TaskPatchInput
export function validateScheduleDraft(draft: ScheduleDraft): Record<string, string>
```

Implement these exact mappings:

- no date: `allDay=false`, `localDate/startAt/dueAt=null`, preserve original `timezone`;
- all-day date: `localDate=YYYY-MM-DD`, `startAt=null`, `dueAt` from local `23:59:59.999` converted to UTC, current IANA timezone (the minute-precision wall-clock input helper is not used for this end-of-day value);
- timed date: `localDate/startAt=null`, `dueAt=selected local datetime as UTC`, current IANA timezone;
- range: `localDate=null`, `startAt/endAt as UTC`, `allDay=false`, current IANA timezone;
- reminders/repeat-only edit: preserve original timezone;
- clear: also emit `reminders=[]` and `repeatRule=null` after clear confirmation.

Use injected helpers/default parameters for `now`, timezone, wall-clock conversion, and `weekStartsOn` so unit tests are deterministic.

- [ ] **Step 3: Implement current-IANA-zone wall-clock conversion**

Create `localTime.ts` rather than hiding timezone rules inside `schedule.ts`:

```ts
export function currentTimeZone(): string
export function localWallTimeToUtc(value: string, expectedTimeZone: string): string
export function utcToCurrentWallTime(value: string, expectedTimeZone: string): string
```

Rules:

- `value` uses `YYYY-MM-DDTHH:mm` and must round-trip to identical local date/time components.
- `expectedTimeZone` must equal `Intl.DateTimeFormat().resolvedOptions().timeZone`; the property UI intentionally edits in the device's current zone and does not reinterpret arbitrary remote zones.
- Construct dates with numeric local components (`new Date(year, month - 1, day, hour, minute)`), never `new Date('YYYY-MM-DDTHH:mm')` string parsing.
- A DST gap normalizes to a different wall time; detect the failed round trip and throw exactly “该时间因夏令时不存在，请重新选择”.
- A DST overlap uses ECMAScript `Date` compatible disambiguation (the earlier matching instant). Document this behavior in the function comment and tests.
- `scheduleDraftToPatch` calls this helper only when producing a non-empty date/time Patch; clear and reminder-only changes preserve the original timezone.

- [ ] **Step 4: Implement schedule shortcuts and month-grid helpers**

Export pure helpers:

```ts
export function shortcutDate(kind: 'today' | 'tomorrow' | 'nextWeek', now: Date, weekStartsOn: 0 | 1): string
export function monthGrid(month: Date, weekStartsOn: 0 | 1): Date[]
export function scheduleSummary(task: TaskDTO): string
```

Use `date-fns` `addDays`, `addWeeks`, `startOfWeek`, `startOfMonth`, `endOfMonth`, and `eachDayOfInterval`. “下周” is the next natural week start; month-grid columns obey `weekStartsOn`.
`monthGrid` first returns the full interval from the configured natural week containing the month’s first day through the configured natural week containing its last day. If that natural interval contains only 28 dates, append the following seven dates so the rendered month always occupies at least five rows. The final result is therefore exactly 35 or 42 dates.

- [ ] **Step 5: Implement reminder and recurrence validation**

In `schedule.ts`:

- reject range mode without a start date/time using “请先设置开始时间”;
- if range has a start but no end, synthesize start + one hour in the final Patch;
- reject end before start;
- reject duplicate relative offsets and duplicate absolute `triggerAt` values;
- reject reminders when the draft has neither a date nor a start anchor;
- require each reminder to have exactly one of `offsetMinutes` or `triggerAt`: reject both-null and both-non-null drafts;
- require a date/start anchor when `repeatRule` is non-null.

In `recurrence.ts`, export:

```ts
export interface RecurrenceDraft {
  frequency: 'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  interval: number
  until: string
  mode: 'scheduled' | 'completion'
}

export function parseRecurrence(rule: RepeatRuleDTO | null): RecurrenceDraft
export function buildRecurrence(draft: RecurrenceDraft): RepeatRuleDTO | null
```

Encode `UNTIL` as UTC end-of-day basic format `YYYYMMDDT235959Z`. Clamp interval to `1..999`. Weekly recurrence uses the chosen schedule anchor day and does not add an independent `BYDAY` editor in this feature.

- [ ] **Step 6: Add deterministic domain tests**

Cover every persistence row from the spec, timezone-preservation exceptions, default one-hour range, invalid end-before-start, week-start shortcuts, month grid, reminder anchor/exactly-one-field/deduplication rules, and RRULE parse/build round trips. Include an aligned four-week February case (for example February 2026 with `weekStartsOn=0`) and prove it is padded from 28 to 35 cells without changing weekday columns.

In `localTime.test.ts`, temporarily set `process.env.TZ = 'America/New_York'` and restore it after the suite. Assert:

- `2026-03-08T02:30` is rejected as a DST gap because it cannot round-trip;
- `2026-11-01T01:30` resolves to the earlier occurrence (`2026-11-01T05:30:00.000Z`);
- a normal wall time round-trips exactly;
- a mismatched `expectedTimeZone` is rejected instead of silently reinterpreted.

- [ ] **Step 7: Record manual verification commands without running them**

Manual user command:

```powershell
pnpm test -- src/renderer/task-properties/schedule.test.ts src/renderer/task-properties/localTime.test.ts src/renderer/task-properties/recurrence.test.ts
```

Expected when the user runs it: exit code `0`; all three named files pass with zero failed tests and no DOM or Electron process.

- [ ] **Step 8: Commit conditionally**

If Git exists:

```powershell
git add src/renderer/task-properties/schedule.ts src/renderer/task-properties/localTime.ts src/renderer/task-properties/recurrence.ts src/renderer/task-properties/schedule.test.ts src/renderer/task-properties/localTime.test.ts src/renderer/task-properties/recurrence.test.ts
git commit -m "feat: add task schedule draft domain"
```

Otherwise skip and report the missing repository.

### Task 3: Add accessible tag color derivation

**Files:**
- Create: `src/renderer/task-properties/tagColors.ts`
- Create: `src/renderer/task-properties/tagColors.test.ts`

- [ ] **Step 1: Implement deterministic color helpers**

Export:

```ts
export interface TagColorStyle { dot: string; text: string; background: string }
export function tagColorStyle(hex: string, dark: boolean): TagColorStyle
```

Validate/fallback to `#64748B`. Use base surface `#FFFFFF` in light mode and `#171A21` in dark mode. Composite the tag color at exactly 12% over that base, return the resulting opaque uppercase `#RRGGBB` as `background`, and choose a darker/lighter same-hue opaque `#RRGGBB` text color with at least 4.5:1 contrast against that composite. Return `dot` as normalized uppercase `#RRGGBB`. Do not use color alone: UI components must still render the tag name and selected checkmark.

- [ ] **Step 2: Add light/dark and malformed-input tests**

Test red, orange, blue, near-white, near-black, lowercase hex, and invalid input against both fixed surfaces. Assert the exact opaque output format, composite calculation, and numerical contrast rather than snapshotting implementation strings only.

- [ ] **Step 3: Record the manual command without running it**

Manual user command:

```powershell
pnpm test -- src/renderer/task-properties/tagColors.test.ts
```

Expected: exit code `0`; `tagColors.test.ts` passes with zero failed tests and every foreground/background pair meets at least 4.5:1.

- [ ] **Step 4: Commit conditionally**

If Git exists, commit with `feat: add accessible tag color tokens`; otherwise skip.

## Chunk 2: Revision Queues and Reusable Property Controls

### Task 4: Build the shared revisioned task controller and property queues

**Files:**
- Create: `src/renderer/task-properties/useRevisionedTask.ts`
- Create: `src/renderer/task-properties/usePriorityQueue.ts`
- Create: `src/renderer/task-properties/useTagQueue.ts`
- Create: `src/renderer/task-properties/useRevisionedTask.test.tsx`
- Create: `src/renderer/task-properties/usePriorityQueue.test.tsx`
- Create: `src/renderer/task-properties/useTagQueue.test.tsx`

- [ ] **Step 1: Define one controller for every write affecting a visible task**

In `useRevisionedTask.ts`, export:

```ts
export interface RevisionedTaskController {
  task: TaskDTO
  update(patch: TaskPatchInput, options?: {
    isCompatible?(current: TaskDTO): boolean
  }): Promise<TaskDTO>
  refresh(): Promise<TaskDTO>
}

export function useRevisionedTask(options: {
  task: TaskDTO
  updateTask: (id: string, patch: TaskPatchInput, revision: number) => Promise<TaskDTO>
  getTask: (id: string) => Promise<TaskDTO>
}): RevisionedTaskController
```

Requirements:

- Keep `confirmedRef` and rendered `task` synchronized to the highest known revision.
- Serialize `update` calls through one Promise chain; each call uses the revision returned by the preceding successful call.
- A rejected call must not permanently poison the chain: retain the last confirmed task, rethrow to the caller, and allow later calls.
- `refresh` waits for the current chain to settle, fetches the task, and replaces confirmed state only when its revision is not older.
- When the parent supplies a newer task prop, adopt it; never replace a higher local revision with a stale query result.
- Immediately before each queued write, run optional `isCompatible` against the then-current confirmed task. If false, perform no write and throw `DoitApiError('CONFLICT', '任务已在其他位置更新', { local: true })`. This lets a queue use a newer revision automatically only when its target field still equals that batch’s baseline.
- Do not implement field-specific conflict policy here. Preserve `DoitApiError('CONFLICT')` for priority/tag/schedule hooks to handle.

- [ ] **Step 2: Implement last-value-wins priority saving**

In `usePriorityQueue.ts`, export:

```ts
export interface PriorityQueue {
  value: Priority
  saving: boolean
  choose(value: Priority): void
}

export function usePriorityQueue(
  controller: RevisionedTaskController,
  onError: (message: string) => void
): PriorityQueue
```

Use `desiredPriority`, `saving`, and a single async flush loop:

1. `choose` changes the visible value immediately and replaces `desiredPriority`.
2. If no request runs, capture the current confirmed priority as the batch baseline and call `controller.update` with `isCompatible: current => current.priority === batchBaseline`.
3. On success, loop immediately if the returned priority differs from the newest desired value.
4. On `CONFLICT`, call `controller.refresh`. If the remote priority equals the batch baseline, capture `retryBaseline = refreshed.priority` and retry the newest desired value once with `isCompatible: current => current.priority === retryBaseline`.
5. If the remote priority changed, set the visible value to remote, stop, and show “优先级已在其他位置更新，请重新选择”. If the automatic retry itself conflicts, call `controller.refresh()` again, use that freshest remote priority for rollback, and show the same message.
6. On non-conflict failure, roll back to confirmed priority and report the stable error message.
7. When `controller.task.priority` changes while Idle, synchronize visible/desired priority. While Saving, keep the local desired value; the compatibility guard forces target-field changes through the conflict path instead of silently overwriting them.

- [ ] **Step 3: Implement the coalesced serial tag state machine**

In `useTagQueue.ts`, export:

```ts
export type TagQueueStatus = 'idle' | 'dirty' | 'saving' | 'rebasing' | 'failed'

export interface TagQueue {
  selected: ReadonlySet<string>
  status: TagQueueStatus
  failedMessage: string | null
  toggle(tagId: string): void
  select(tagId: string): void
  retry(): void
}

export function useTagQueue(
  controller: RevisionedTaskController,
  onError: (message: string) => void,
  debounceMs?: number
): TagQueue
```

Implement the exact spec state machine:

- `desiredSet` is the visible selection; initial value comes from `controller.task.tags`.
- Idle clicks move to Dirty and start/restart a 150ms timer.
- Saving captures a target set, baseline remote tag IDs, and baseline added/removed intent. It calls `controller.update` with compatibility defined as equality between current tag IDs and the captured baseline. New clicks continue changing `desiredSet` but do not mutate the in-flight payload.
- Success updates confirmed task/revision through the controller. If returned IDs equal `desiredSet`, go Idle; otherwise immediately submit the next target with the returned revision.
- On first `CONFLICT`, refresh and capture the refreshed remote ID set as `rebaseBaseline`; reapply only that captured batch’s added/removed intent to produce the retry target, then retry once with `isCompatible: current => tagIds(current) equals rebaseBaseline`. Do not roll back the visible desired set during this retry.
- If the guarded rebase retry fails with IPC conflict or uncertain transport error, refresh once more. If refreshed IDs equal the retry target, treat it as committed success; otherwise store that exact captured batch `{ added, removed }` as `failedIntent`, reset `desiredSet` to the latest confirmed remote set, and expose retry.
- On a non-conflict failure during initial Saving, call `controller.refresh()` because the write may have committed before transport failure. If the refreshed IDs equal the in-flight target, treat the request as successful and continue toward the latest `desiredSet`. Otherwise preserve that captured batch’s exact `{ added, removed }` as `failedIntent`, roll the visible set back to the freshest confirmed set, and expose retry. If refresh itself fails, use the last confirmed task as the rollback baseline.
- Retry reapplies `failedIntent`; a new direct click while Failed discards `failedIntent` first.
- Every transition into Failed sets `failedMessage` and calls `onError` once for the global Toast; repeated renders do not call it again.
- Timer cleanup and unmount guards prevent writes after the row unmounts.
- When `controller.task.tags` changes while Idle, synchronize confirmed/desired sets. While Dirty/Saving/Rebasing, never replace `desiredSet`; an external target-field change is detected by the compatibility guard and routed through intent rebase.

- [ ] **Step 4: Add queue behavior tests after implementation**

Use `renderHook`, deferred Promises, and fake timers to cover:

- controller serialization, revision advancement, stale prop rejection, and recovery after failure;
- priority clicks high→low→medium during one request result in serialized first + final writes only, with medium visible throughout;
- priority non-target conflict auto-retry and remote-priority conflict rollback;
- priority target changes after refresh but before guarded retry cause a second refresh and rollback to that freshest value;
- tag clicks inside 150ms merge into one final set;
- newer parent props synchronize Idle priority/tags, while external tag changes during Dirty and priority changes during Saving trigger conflict/rebase rather than full-set overwrite;
- clicks during Saving create the next payload without being overwritten by the first response;
- a direct non-conflict tag write failure refreshes, rolls back, preserves exact failed intent, and retries correctly;
- first conflict rebases added/removed intent, second failure creates `failedIntent`, retry reapplies it;
- tag target changes after refresh but before guarded rebase retry enter Failed without overwriting the new remote set;
- a transport error whose refresh already contains the in-flight target is treated as success rather than a false failure;
- unmount cancels debounce work.
- a mixed priority-then-tag write through one controller is serialized and uses the revision returned by the priority response.

- [ ] **Step 5: Record manual verification commands without running them**

Manual user command:

```powershell
pnpm test -- src/renderer/task-properties/useRevisionedTask.test.tsx src/renderer/task-properties/usePriorityQueue.test.tsx src/renderer/task-properties/useTagQueue.test.tsx
```

Expected: exit code `0`; all three files pass with zero failed tests and fake timers are restored after each suite.

- [ ] **Step 6: Commit conditionally**

If Git exists, commit these six files with `feat: add revision-safe task property queues`; otherwise skip.

### Task 5: Implement popover infrastructure and tag badges

**Files:**
- Create: `src/renderer/components/task-properties/PropertyPopover.tsx`
- Create: `src/renderer/components/task-properties/PropertyPopover.test.tsx`
- Create: `src/renderer/components/task-properties/TagBadge.tsx`
- Create: `src/renderer/components/task-properties/TagBadge.test.tsx`

- [ ] **Step 1: Build the reusable anchored popover**

Export:

```tsx
interface PropertyPopoverProps {
  open: boolean
  anchor: HTMLElement | null
  ariaLabel: string
  className?: string
  onClose(): void
  children: React.ReactNode
}
```

Behavior:

- Render through `createPortal(..., document.body)` with `role="dialog"` and `aria-modal="false"`.
- Measure anchor and popover using `getBoundingClientRect` in `useLayoutEffect`.
- Default below/left-aligned; flip above when bottom space is insufficient; shift left when right space is insufficient; clamp to an 8px viewport gutter.
- Recalculate on window resize, capture-phase scroll, and `ResizeObserver` changes.
- Save the previously focused element; focus the first interactive child after opening; trap Tab/Shift+Tab; Escape closes. On close, restore the saved element only if `isConnected`; otherwise focus the current anchor when it remains connected.
- A capture-phase pointer listener closes only when the event is outside both anchor and popover.
- Expose `data-side="top|bottom"` so CSS can orient motion.
- Respect reduced motion in CSS rather than branching in React.

- [ ] **Step 2: Build the shared tag badge**

`TagBadge` receives `{ tag, dark, removable?, onRemove?, selected?, compact? }`, calls `tagColorStyle(tag.color, dark)`, renders the colored dot and visible name, adds a checkmark when selected, and exposes removal as a separate labelled button. Use CSS custom properties for the returned opaque colors; never place raw tag names in logs. Callers receive the resolved theme from App; do not independently read `prefers-color-scheme`.

- [ ] **Step 3: Add infrastructure component tests**

Mock element rectangles and verify bottom/top placement, horizontal clamp, Escape, outside-click, Tab wrap, connected-element focus restoration, and anchor fallback. For badges, render then rerender `dark` from false to true and verify visible text, dot, selected semantics, updated CSS variables, and removal label.

- [ ] **Step 4: Record manual verification commands without running them**

```powershell
pnpm test -- src/renderer/components/task-properties/PropertyPopover.test.tsx src/renderer/components/task-properties/TagBadge.test.tsx
```

Expected: exit code `0`; both files pass with zero failures and no portal nodes remain after cleanup.

- [ ] **Step 5: Commit conditionally**

If Git exists, commit with `feat: add accessible task property popovers`; otherwise skip.

### Task 6: Implement priority and tag pickers

**Files:**
- Create: `src/renderer/components/task-properties/PriorityPicker.tsx`
- Create: `src/renderer/components/task-properties/PriorityPicker.test.tsx`
- Create: `src/renderer/components/task-properties/TagPicker.tsx`
- Create: `src/renderer/components/task-properties/TagPicker.test.tsx`

- [ ] **Step 1: Build the four-state priority picker**

Props:

```ts
interface PriorityPickerProps {
  value: Priority
  saving: boolean
  onChange(value: Priority): void
  layout?: 'row' | 'menu'
}
```

Render high/medium/low/none in this order with `Flag` icons, exact tokens `#E5484D`, `#F5A000`, `#5577F7`, and `#6B7280`, visible labels in menu layout, `aria-label`, `aria-pressed`, and selected tint. Row layout uses Left/Right plus Home/End; vertical menu layout uses Up/Down plus Home/End. Saving adds an unobtrusive status but does not disable further priority selection.

- [ ] **Step 2: Build the searchable/editable tag picker**

Props:

```ts
interface TagPickerProps {
  tags: TagDTO[]
  dark: boolean
  selected: ReadonlySet<string>
  queueStatus: TagQueueStatus
  failedMessage: string | null
  onToggle(id: string): void
  onSelect(id: string): void
  onRetry(): void
  onCreate(name: string, color: string): Promise<TagDTO>
  onUpdate(id: string, patch: TagPatchInput): Promise<TagDTO>
}
```

Implementation requirements:

- Search case-insensitively and show “创建第一个标签” when empty.
- Render every option with `TagBadge`, checkbox semantics, and selected checkmark.
- New-label form validates trimmed non-empty/non-duplicate names and uses palette `#E5484D`, `#F5A000`, `#5577F7`, `#22A06B`, `#8B5CF6`, `#EC4899`, `#0EA5E9`, `#64748B`.
- New-label form owns `creating` state. Disable only its Create button during the Promise, prevent duplicate Enter/click submission, and leave relationship selection enabled. On failure, re-enable Create and preserve both name and selected color.
- After create succeeds, call `onSelect(newTag.id)`, clear the creation form, and keep the picker open.
- An edit button opens an inline name field and the same palette; disable only that tag’s Save while its request runs.
- Preserve form input/color after `CONFLICT` or network/database errors and display the stable message.
- When the relationship queue is Failed, show the returned error plus “重试” wired to `onRetry`.
- Arrow keys move through options; Enter/Space toggles; focus never jumps to the underlying task row.
- Pass the resolved `dark` prop to every `TagBadge`; rerendering after a theme change must update badge colors without reopening the picker.

- [ ] **Step 3: Add picker tests after implementation**

Cover priority color/order, row Left/Right and menu Up/Down navigation, rapid re-selection, tag search, empty state, multi-select, deferred create duplicate-submit prevention, create-and-auto-select, create failure input/color retention, duplicate error retention, rename/recolor, palette labels, queue retry, dark-prop rerender propagation to every badge, and focus containment.

- [ ] **Step 4: Record manual verification commands without running them**

```powershell
pnpm test -- src/renderer/components/task-properties/PriorityPicker.test.tsx src/renderer/components/task-properties/TagPicker.test.tsx
```

Expected: exit code `0`; both files pass, zero failed tests.

- [ ] **Step 5: Commit conditionally**

If Git exists, commit with `feat: add priority and colored tag pickers`; otherwise skip.

### Task 7: Implement the complete date/time popover

**Files:**
- Create: `src/renderer/components/task-properties/DateTimePopover.tsx`
- Create: `src/renderer/components/task-properties/DateTimePopover.test.tsx`
- Modify: `src/renderer/task-properties/schedule.ts`
- Modify: `src/renderer/task-properties/schedule.test.ts`

- [ ] **Step 1: Define a focused component contract**

```ts
interface DateTimePopoverProps {
  open: boolean
  anchor: HTMLElement | null
  controller: RevisionedTaskController
  weekStartsOn: 0 | 1
  onClose(): void
  onSaved?(task: TaskDTO): void
  onError(message: string): void
}
```

The component owns only schedule draft state and delegates all persistence through the passed controller.

- [ ] **Step 2: Build the date/range calendar interface**

Compose `PropertyPopover` with:

- “日期 / 时间段” segmented control;
- 今天、明天、下周、无日期 shortcuts;
- month header with previous/today/next controls;
- 35/42-cell grid following `weekStartsOn`, today blue circle, selected day/range semantics;
- date-mode all-day/time toggle and due time;
- range start/end local date+time fields;
- reminders as removable Chips plus presets (0, -10, -30, -60, -1440), custom relative minutes, and absolute date/time;
- recurrence editor for frequency, interval 1..999, optional Until, and scheduled/completion mode;
- inline validation, Clear, and Confirm.

Keep all edits in `ScheduleDraft`; no handler writes before Confirm.

Calendar accessibility is part of the implementation, not a later polish item:

- month body uses `role="grid"`, week rows use `role="row"`, and dates use `role="gridcell"` with `aria-selected`, full localized date labels, and one roving `tabIndex=0` focused date;
- Left/Right move one day, Up/Down move seven days, Home/End move to the configured week edge, PageUp/PageDown move one month;
- navigation across a displayed month boundary updates the visible month and retains the logical focused date;
- Enter/Space selects the focused date or range endpoint; focus remains in the grid after selection.

- [ ] **Step 3: Implement deterministic clear and conflict flows**

- Clear without reminders/repeat sets a no-date draft.
- Clear with reminders/repeat enters inline `ClearConfirm`; Continue clears schedule/reminders/repeat in the draft only; Cancel restores the pre-clear draft.
- Confirm validates, builds one Patch, captures `baselineProjection = scheduleProjection(taskAtOpen)`, and calls `controller.update(patch, { isCompatible: current => scheduleProjection(current) === baselineProjection })`. A local guard `CONFLICT` enters the same refresh/comparison flow as an IPC conflict.
- On `CONFLICT`, refresh and compare a normalized target projection against the baseline. The projection is exactly `startAt`, `dueAt`, `allDay`, `localDate`, `timezone`, reminders as sorted `[offsetMinutes, triggerAt]` pairs (excluding IDs, `snoozedUntil`, and `firedAt`), and normalized `repeatRule`. Add `scheduleProjection(task)` to `schedule.ts` and compare its stable serialized output.
- If the refreshed projection is unchanged, capture that refreshed projection and retry once with a new compatibility guard against it. If the guard or IPC retry conflicts, refresh again and show the conflict choice using the freshest task; do not run another automatic retry.
- If target fields changed, display “使用最新安排 / 覆盖为我的安排”; Latest closes with refreshed state. When the panel is shown, store the latest projection as `overwriteBaseline`; Overwrite retries once with `isCompatible: current => scheduleProjection(current) === overwriteBaseline` so another parent update cannot be silently overwritten.
- If explicit overwrite conflicts again, refresh and return to the choice panel with “任务又被更新，请再次确认”; never loop automatically.
- On a non-conflict failure, keep the complete draft open, set `submitting=false`, re-enable Confirm, and call `onError` with the stable message so the user can retry without re-entering values.
- Escape/outside-click discards every unconfirmed edit and returns focus.

- [ ] **Step 4: Add date popover tests after implementation**

Cover both modes, shortcuts, 35/42 cells, grid/gridcell semantics, roving focus, every navigation key across month boundaries, Enter/Space selection, week start, all-day/timed mapping, default one-hour range, missing start, end-before-start, all reminder forms/deduplication, recurrence generation, draft-only clear, atomic Confirm, cancel, normalized projection comparison, a newer parent schedule prop before initial write, non-target auto-retry with guard, auto-retry conflict fallback, target conflict choice, guarded explicit overwrite, repeated overwrite conflict, and non-conflict draft preservation. Add pure `scheduleProjection` tests to `schedule.test.ts`, proving reminder IDs/order/fired state do not affect the projection while offset/trigger values do.

- [ ] **Step 5: Record manual verification commands without running them**

```powershell
pnpm test -- src/renderer/components/task-properties/DateTimePopover.test.tsx src/renderer/task-properties/schedule.test.ts
```

Expected: exit code `0`; both named files pass with zero failures and no task write occurs before Confirm.

- [ ] **Step 6: Commit conditionally**

If Git exists, add `DateTimePopover.tsx`, its test, `schedule.ts`, and `schedule.test.ts`, then commit with `feat: add date and time range property popover`; otherwise skip.

### Task 8: Compose the inline/detail property surface

**Files:**
- Create: `src/renderer/components/task-properties/TaskPropertyBar.tsx`
- Create: `src/renderer/components/task-properties/TaskPropertyBar.test.tsx`

- [ ] **Step 1: Define a reusable composition contract**

```ts
interface TaskPropertyBarProps {
  variant: 'inline' | 'detail'
  controller: RevisionedTaskController
  tags: TagDTO[]
  lists: ListDTO[]
  dark: boolean
  weekStartsOn: 0 | 1
  onCreateTag(name: string, color: string): Promise<TagDTO>
  onUpdateTag(id: string, patch: TagPatchInput): Promise<TagDTO>
  onOpenDetail(section?: 'subtasks'): void
  onRemove(): Promise<void>
  onError(message: string): void
  onRequestClose?(): void
}
```

- [ ] **Step 2: Compose the approved controls**

- Inline order: schedule summary button, four flags, up to two `TagBadge`s plus `+N`, More.
- Detail order: labelled schedule, priority, and tag property rows using the same pickers/popovers.
- Own only one open child key (`date | priority | tags | more | null`) so child popovers cannot overlap. Inline flags may be chosen directly; the labelled detail priority row opens `PriorityPicker` in an anchored `PropertyPopover`.
- In inline variant, Escape or pointer-down outside the complete bar/child popover calls `onRequestClose`; detail variant closes only the current child popover and leaves the detail panel open.
- Create one `usePriorityQueue` and one `useTagQueue` per mounted surface; both use the same revisioned controller.
- More menu contains only: Add subtask (open detail/focus subsection), Pin/Unpin (`pinned` Patch), Move to list (`listId` Patch), and Delete. Delete first opens a lightweight confirmation state owned by `TaskPropertyBar`; only explicit confirmation calls `onRemove`. Do not add note conversion, reminder, repeat, or duplicate Clear entries.
- Track one `moreAction: 'pin' | 'move' | 'delete' | null`. Disable only the submitted More action, prevent duplicate confirmation/click submission, and keep unrelated priority/tag/date controls usable.
- Await and catch every Pin/Unpin, Move, and Delete Promise inside `TaskPropertyBar`. On failure, keep the bar/menu in a retryable state, call `onError` exactly once with the stable message, and never leave an unhandled rejection. The raw callbacks supplied by App do not show an additional failure Toast.
- Deleted tasks render no inline editing surface; completed tasks remain editable.

- [ ] **Step 3: Add composition tests**

Verify inline order/summary, only one child open, detail labels, `+N`, pin/move updates, Add subtask callback, delete confirmation/cancel/success, duplicate-submit prevention, pin/move/delete rejection with exactly one error callback and no unhandled Promise, deleted suppression, completed editability, and shared-controller usage.

- [ ] **Step 4: Record manual verification commands without running them**

```powershell
pnpm test -- src/renderer/components/task-properties/TaskPropertyBar.test.tsx
```

Expected: exit code `0`; the file passes with zero failures.

- [ ] **Step 5: Commit conditionally**

If Git exists, commit with `feat: compose reusable task property controls`; otherwise skip.

## Chunk 3: App Integration, Styling, and Manual Acceptance

### Task 9: Expose resolved theme and shared mutations from App

**Files:**
- Create: `src/renderer/useResolvedTheme.ts`
- Create: `src/renderer/useResolvedTheme.test.tsx`
- Modify: `src/renderer/App.tsx:20-135, 165-215`
- Modify: `src/renderer/store.ts`
- Create: `src/renderer/store.test.ts`
- Create: `src/renderer/App.test.tsx`

- [ ] **Step 1: Replace the theme side effect with a resolved-theme hook**

Create:

```ts
export function useResolvedTheme(theme: ThemeMode | undefined): 'light' | 'dark'
```

Rules:

- explicit light/dark returns that value;
- `undefined` while settings load is treated exactly as `system`, preserving the product default;
- system/undefined subscribes to `matchMedia('(prefers-color-scheme: dark)')` and updates reactively;
- one effect writes `document.documentElement.dataset.theme` from the returned value;
- clean up the media listener when settings/theme changes.

`App` uses `const resolvedTheme = useResolvedTheme(settingsQuery.data?.theme)` and passes `dark={resolvedTheme === 'dark'}` to list/detail/settings property surfaces. Remove the old duplicate `useEffect` theme logic.

- [ ] **Step 2: Add one detail-focus request to the existing store**

Extend `useAppStore` with:

```ts
detailFocusRequest: { section: 'subtasks'; nonce: number } | null
requestDetailFocus(section: 'subtasks'): void
clearDetailFocus(): void
```

This is only for the More → Add subtask action; do not add a general event bus.

- [ ] **Step 3: Define shared task/tag callbacks in App**

Keep the existing `updateTask` callback and add:

```ts
const getTask = async (id: string) => unwrap(await window.doit.tasks.get(id))
const updateTaskRaw = async (id: string, patch: TaskPatchInput, revision: number) => {
  const task = unwrap(await window.doit.tasks.update(id, patch, revision))
  await invalidate()
  return task
}
const createTag = async (name: string, color: string) => {
  const tag = unwrap(await window.doit.tags.create(name, color))
  await invalidate()
  return tag
}
const updateTag = async (id: string, patch: TagPatchInput) => {
  const tag = unwrap(await window.doit.tags.update(id, patch))
  await invalidate()
  return tag
}
```

The existing entity-change listener already invalidates task/note/tag queries; direct callbacks also await `invalidate()` so the initiating UI sees metadata immediately. `updateTaskRaw` never shows a Toast: property hooks own their error exactly once. Keep a separate `updateTaskWithToast` wrapper only for legacy callers such as quadrant drag/reorder that do not own an error surface. Keep `removeTask` as a raw Promise that reports success/undo only after removal; the invoking `TaskPropertyBar` owns confirmation and its single failure Toast. TaskDetail title/editor/list/subtask helpers catch `updateTaskRaw` rejection and show one Toast; never let a rejected autosave Promise go unhandled. Do not create separate API access inside leaf components.

- [ ] **Step 4: Pass integration props**

Pass `lists`, `tags`, `weekStartsOn`, `dark`, `updateTaskRaw`, `getTask`, `createTag`, `updateTag`, `removeTask`, and an `onOpenDetail(id, section?)` callback into `ListPane`. Pass the same property dependencies to `DetailPanel`. Pass `{ tags, dark, onCreateTag: createTag, onUpdateTag: updateTag }` to `SettingsDialog`; it must not call `window.doit.tags` itself. `onOpenDetail` selects the task and calls `requestDetailFocus('subtasks')` only when requested.

- [ ] **Step 5: Add hook tests after implementation**

In `useResolvedTheme.test.tsx`, test explicit themes, undefined-as-system initial behavior, system media changes, listener cleanup, dataset updates, and rerender behavior. In `store.test.ts`, prove detail focus nonce increments and clears. In `App.test.tsx`, mock shared callbacks and QueryClient invalidation to prove tag create/update refresh `tags`, `tasks`, and `notes`, Settings receives callbacks/dark, and `updateTaskRaw` itself emits no Toast.

- [ ] **Step 6: Record manual verification without running it**

```powershell
pnpm test -- src/renderer/useResolvedTheme.test.tsx src/renderer/store.test.ts src/renderer/App.test.tsx
```

Expected: exit code `0`; all three named files pass with zero failures, media listeners are removed, and metadata invalidation covers tags/tasks/notes.

- [ ] **Step 7: Commit conditionally**

If Git exists, stage the six Task 9 source/test files explicitly and commit with `refactor: share task property dependencies`; otherwise skip.

### Task 10: Integrate one expandable property bar into the virtual task list

**Files:**
- Modify: `src/renderer/components/ListPane.tsx:1-175`
- Create: `src/renderer/components/ListPane.test.tsx`
- Modify: `src/renderer/components/task-properties/TaskPropertyBar.tsx`
- Modify: `src/renderer/components/task-properties/TaskPropertyBar.test.tsx`

- [ ] **Step 1: Extend ListPane props and open-state ownership**

Add the dependencies from Task 9 and local `activePropertyTaskId: string | null`. Pass `onRequestClose={() => setActivePropertyTaskId(null)}` to the inline bar. Close it when:

- the same ellipsis is clicked again;
- another task opens;
- the view/list changes;
- the active task disappears;
- Escape/outside close is reported by the child.

Deleted tasks and Trash view do not expose property controls; completed tasks do.

- [ ] **Step 2: Make each virtual row measurable**

Change the virtual row wrapper to the TanStack dynamic-measure pattern:

```tsx
<div
  ref={virtualizer.measureElement}
  data-index={virtualRow.index}
  className="virtual-row"
  style={{ transform: `translateY(${virtualRow.start}px)` }}
>
  {content}
</div>
```

Remove the fixed inline `height: virtualRow.size`. Keep `estimateSize: () => 56` and add `getItemKey: index => items[index].key` so cached heights follow entity keys rather than indexes. On `activePropertyTaskId` or ordered item-key sequence change, schedule `virtualizer.measure()` in `requestAnimationFrame`; cancel that frame on cleanup. Preserve the scroll element and current scroll anchor rather than resetting scrollTop.

- [ ] **Step 3: Restructure TaskRow without breaking sorting**

- Put `useSortable.setNodeRef` and transform/transition on a `.task-row-shell` wrapping the existing main `<article>` and optional `TaskPropertyBar`.
- Keep completion, selection, and drag-handle event propagation unchanged.
- Add a `MoreHorizontal` button beside the drag handle; show it on row hover and `:focus-within`.
- Ellipsis click stops propagation, selects/opens that task, and anchors the inline bar.
- `onContextMenu` on the main task row calls `preventDefault`, selects the task, and opens the same bar; do not create a separate native context menu.
- Instantiate one `useRevisionedTask` controller in `TaskRow` and pass it to the bar. Use `controller.task` for visible date/priority/tag values while the row remains mounted.
- Replace the task row's current plain `.tag-chip` spans with up to two compact `TagBadge` components using the resolved `dark` prop. When more than two tags exist, render a labelled `+N` count after those two badges. This applies in the collapsed task row as well as the expanded property bar, so tag rename/recolor and theme changes are visible without opening the bar.

- [ ] **Step 4: Render the inline bar and callbacks**

Render `TaskPropertyBar variant="inline"` only for the active task. Wire:

- Add subtask → `onOpenDetail(task.id, 'subtasks')`;
- Move/pin → controller Patch;
- Delete → raw `onRemoveTask`; `TaskPropertyBar` owns confirmation, pending state, and failure reporting;
- Pin/Move/Delete failures → the existing Toast callback passed from App exactly once, with no rejected event-handler Promise escaping.

Close the bar after successful deletion or when navigating to detail Add subtask; keep it open after property saves.

- [ ] **Step 5: Add list integration tests after implementation**

Mock TanStack virtual measurements and cover:

- ellipsis appears and opens exactly one bar;
- right-click uses the same bar and selects the task;
- opening another task closes the first;
- deleted/trash suppression and completed editability;
- `measureElement`, `data-index`, and `virtualizer.measure()` are used after expansion;
- `getItemKey` follows entity keys, and an expanded task moving to another sorted index is remeasured without inheriting another item’s height or resetting scrollTop;
- completion/select/drag events still stop or propagate correctly;
- Add subtask invokes the focused-detail callback;
- a property update changes visible row metadata before query refetch;
- collapsed task rows render no more than two compact colored `TagBadge`s plus an accessible `+N`, and rerender their CSS variables when `dark` or tag metadata changes;
- delete cancel performs no write, confirmed deletion submits once, and pin/move/delete failures remain retryable with one Toast and no unhandled rejection.

- [ ] **Step 6: Record manual verification without running it**

```powershell
pnpm test -- src/renderer/components/ListPane.test.tsx src/renderer/components/task-properties/TaskPropertyBar.test.tsx
```

Expected: exit code `0`; both named files pass with zero failures and no unhandled timers.

- [ ] **Step 7: Commit conditionally**

If Git exists, stage the four Task 10 files explicitly and commit with `feat: add inline task property toolbar`; otherwise skip.

### Task 11: Replace native task detail controls with shared components

**Files:**
- Modify: `src/renderer/components/DetailPanel.tsx:1-300`
- Create: `src/renderer/components/DetailPanel.test.tsx`

- [ ] **Step 1: Use one revisioned controller for the entire TaskDetail**

Create `useRevisionedTask` at the top of `TaskDetail`. Replace the local `revision`/Promise queue so title, description autosave, list changes, subtasks, and the new property controls all call the same controller. Keep the 500ms editor debounce, but its eventual write goes through `controller.update`; cancel the timer on unmount/task change.

Render from `controller.task` so successful property saves update the detail immediately without waiting for query invalidation.
Wrap non-property saves in `saveDetailPatch`: it catches the raw controller rejection, shows one Toast through the provided error callback, and resolves without an unhandled rejection. Priority/tag/date hooks remain their own single error owners; do not wrap them again.

Track `titleDirty` and an edit-generation counter separately. A newer controller revision caused by a property save must not reset a focused or locally modified title. Synchronize title from the task only on task ID change, or when `titleDirty === false`. Capture the submitted title and generation; on success, clear dirty only if both the current local title still equals the submitted value and the generation is unchanged. A response for title A must never mark a newer title B edit clean.

Apply the same protection to the rich-text description. Keep a local `{ document, text }` description draft, `descriptionDirty`, and a description generation counter in `TaskDetail`; pass that local document to `RichTextEditor` instead of passing `controller.task.description` directly while dirty. Each editor update replaces the local draft, marks it dirty, increments the generation, and restarts the 500ms timer. A property/list/subtask revision may synchronize the editor from `controller.task` only when `descriptionDirty === false`. Capture the submitted draft and generation when the timer fires; clear dirty only when that exact generation succeeds and the current draft still equals the submitted draft. On failure, preserve the draft and dirty state for retry. This prevents `RichTextEditor`'s prop-synchronization effect from restoring an older database document while the user is typing.

- [ ] **Step 2: Replace the old property implementations**

Remove `DateEditor`, `RepeatEditor`, `ReminderEditor`, `parseRule`, `repeatLabel`, `reminderLabel`, and `localDateToEndIso` from `DetailPanel.tsx`. Replace the old date block, native priority `<select>`, and task tag `<details>` with one `TaskPropertyBar variant="detail"`.

Keep the existing list selector as a labelled detail property row and route its write through the shared controller. Also pass lists to More → Move; both entry points update the same `listId` field. Do not duplicate reminder/repeat controls outside `DateTimePopover`. For active tasks, remove the old footer delete button because Delete now lives in the shared More menu with its own confirmation/error state; retain the footer restore action for deleted tasks.

- [ ] **Step 3: Wire focused Add subtask behavior**

Add a ref to the subtask input. When the store’s `detailFocusRequest.section === 'subtasks'`, scroll the subtask section into view, focus the input, then call `clearDetailFocus()`. Do not focus if the selected entity is a note or the panel is closed. Clear any stale request immediately when the detail closes or selection becomes a note.

- [ ] **Step 4: Preserve colored tag display for notes**

Do not give notes the task scheduling bar. Replace plain note tag text/dots with `TagBadge` so global tag rename/recolor is visible in note details, while retaining the existing note tag relationship behavior.

- [ ] **Step 5: Add detail integration tests after implementation**

Cover shared detail property rows, retained list selector, no duplicate reminder/repeat controls, title/property write serialization on one revision chain, a dirty focused title surviving a property revision update, and a dirty rich-text draft surviving a priority/list/subtask revision before its debounce fires. Also prove an older editor response cannot mark a newer draft clean, editor failure preserves the complete draft for retry, active-task deletion appears only in More while deleted-task restore remains in the footer, exactly one error Toast is shown for rejected title/editor/property/More writes, no unhandled rejection escapes, editor timers are cleaned up, Add subtask focus/scroll/clear handles stale requests, note badge colors update, and task removal/restore works.

- [ ] **Step 6: Record manual verification without running it**

```powershell
pnpm test -- src/renderer/components/DetailPanel.test.tsx
```

Expected: exit code `0`; the file passes with zero failures and fake timers are restored.

- [ ] **Step 7: Commit conditionally**

If Git exists, stage only `src/renderer/components/DetailPanel.tsx` and `src/renderer/components/DetailPanel.test.tsx`, then commit with `refactor: reuse task property controls in detail`; otherwise skip.

### Task 12: Apply exact tokens, responsive layout, and global tag metadata UI

**Files:**
- Modify: `src/renderer/styles.css:1-75, 140-220, 240-275`
- Create: `src/renderer/styles.test.ts`
- Modify: `src/renderer/components/SettingsDialog.tsx:1-55`
- Create: `src/renderer/components/SettingsDialog.test.tsx`
- Modify: `src/renderer/components/task-properties/PriorityPicker.test.tsx`
- Modify: `src/renderer/components/task-properties/TagBadge.test.tsx`
- Modify: `src/renderer/components/task-properties/TaskPropertyBar.test.tsx`
- Inspect only: `src/renderer/components/QuadrantView.tsx`
- Inspect only: `src/renderer/components/CalendarView.tsx`

- [ ] **Step 1: Replace priority tokens once**

Set light tokens to:

```css
--priority-high: #e5484d;
--priority-medium: #f5a000;
--priority-low: #5577f7;
--priority-none: #6b7280;
```

Set exact dark-theme tokens to `--priority-high: #ff6b73`, `--priority-medium: #ffc04d`, `--priority-low: #7ea2ff`, and `--priority-none: #9ca3af`. Existing quadrant priority bars and FullCalendar priority classes must consume these variables; do not add tag data to `CalendarItemDTO` or calendar events.

- [ ] **Step 2: Add focused property-control CSS sections**

Add clearly grouped styles for:

- `.task-row-shell`, hover/focus ellipsis, and expanded row separation;
- `.task-property-bar` inline/detail variants with compact 34–38px controls;
- `.property-popover` width, top/bottom motion, shadow, 8px gutter, z-index above details but below modal dialogs;
- calendar segmented control, shortcuts, 7-column grid, selected range, roving focus, reminder Chips, recurrence form, clear/conflict panels;
- `.priority-picker` exact flag colors and selected tints;
- `.tag-badge`, compact collapsed-row badges and accessible `+N`, tag search/options, palette buttons, edit/create/error states;
- light/dark surfaces, 125%/150% density, 960px minimum window, detail drawer, and long-label truncation;
- `@media (prefers-reduced-motion: reduce)` disabling popover movement while retaining state visibility.

Use the existing design tokens, 8px focus ring conventions, and Microsoft YaHei UI/Segoe UI stack. Do not introduce gradients, external fonts, or copied third-party assets.

- [ ] **Step 3: Upgrade Settings tag management without duplicating state machines**

Extend `SettingsDialog` props with `tags: TagDTO[]`, `dark: boolean`, `onCreateTag(name, color)`, and `onUpdateTag(id, patch)`. Display passed tags with `TagBadge`, add the same color palette to create, and use only the passed callbacks for rename/recolor. This screen edits only global metadata, so it does not use `useTagQueue` and never calls `window.doit.tags` directly. App callbacks own invalidation of `tags`, `tasks`, and `notes`. Preserve entered name/color on failure and show a local message.

- [ ] **Step 4: Confirm existing quadrant/calendar wiring**

Inspect `QuadrantView.tsx` and `CalendarView.tsx` to verify their current `priority-${task.priority}` / event class names still map to the updated CSS variables. Make no source edit when the existing classes already satisfy the spec; record the inspection in the implementation handoff. Tag colors are accepted only in task list, task detail/property bar, tag picker, note detail, and Settings—not calendar events.

- [ ] **Step 5: Add/update style-facing component assertions**

In `SettingsDialog.test.tsx`, verify passed tags/dark mode, create/rename/recolor callbacks, no direct tag API call, duplicate-submit prevention, and failure input/color retention. Update `PriorityPicker.test.tsx` for all four semantic classes, `TagBadge.test.tsx` for dark rerender CSS variables, and `TaskPropertyBar.test.tsx` for long-label truncation plus More-action pending/error semantics. `ListPane.test.tsx` from Task 10 owns the collapsed-row colored badge and `+N` assertions. Create `styles.test.ts` to read `styles.css` and assert exact light/dark priority token hex values, property selectors, compact row-badge selectors, 960px/125%/150% rules, and the reduced-motion media block. Avoid pixel snapshots.

- [ ] **Step 6: Record manual verification without running it**

Manual user commands:

```powershell
pnpm test -- src/renderer/styles.test.ts src/renderer/components/SettingsDialog.test.tsx src/renderer/components/task-properties/PriorityPicker.test.tsx src/renderer/components/task-properties/TagBadge.test.tsx src/renderer/components/task-properties/TaskPropertyBar.test.tsx
```

Expected: exit code `0`; all five named files pass with zero failures and exact token/media assertions succeed.

- [ ] **Step 7: Commit conditionally**

If Git exists, stage only the seven Task 12 modified/created files listed above (excluding the two inspect-only files), then commit with `style: polish task property controls`; otherwise skip.

### Task 13: Complete integration tests and prepare the manual verification handoff

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/plans/2026-07-14-task-property-controls-implementation.md` only to check completed steps during execution
- Test files created by Tasks 1–12

- [ ] **Step 1: Audit spec-to-test coverage without running tests**

Confirm a written test exists for every specification edge:

- no-date/all-day/timed-date/range mapping and timezone exceptions;
- reminder and RRULE validation;
- initial, retry, rebase, and explicit-overwrite compatibility guards;
- priority/tag rapid changes and mixed revision ordering;
- calendar keyboard/grid semantics and popover focus restoration;
- right-click/ellipsis single-row expansion, virtual measurement, and collapsed-row colored tag badges;
- label create/edit/color/contrast/failure retention;
- light/dark/system theme changes.
- tag metadata invalidation across tags/tasks/notes, dirty title/rich-text protection across unrelated revisions, and exactly-one-error ownership for property/title/editor/More failures.
- month-grid minimum-five-row padding, including a naturally aligned 28-day month.

Add only missing tests; do not execute them.

- [ ] **Step 2: Document user-run verification commands**

Add a concise “任务属性控件验证” section to `README.md` with commands the user may run manually:

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm dev
```

Expected results:

- `pnpm typecheck`: exit code `0`, no TypeScript diagnostics;
- `pnpm test`: exit code `0`, all Vitest files pass, zero failed tests;
- `pnpm build`: exit code `0`, main/preload/renderer outputs produced under `out/`;
- `pnpm dev`: Doit opens with a nonblank icon/window and no main or renderer error output.

These commands are documentation only. The implementing agent must not run them unless the user separately and explicitly asks.

- [ ] **Step 3: Provide a manual visual acceptance checklist**

The final handoff asks the user to verify:

1. Hover ellipsis and right-click open the same inline bar; only one row stays open.
2. Expanding a row does not overlap or jump when scrolling a 10,000-item list.
3. Date and range modes, reminders, recurrence, draft Clear, Confirm, and conflict choices match the approved design.
4. Flags are red/orange/blue/gray consistently in list, detail, quadrant, and calendar.
5. Tag dot/text/tint are consistent in list, detail, picker, notes, and Settings.
6. Keyboard operation works end-to-end; focus returns to the trigger.
7. Light, dark, and system themes work at 960×640 and Windows 125%/150% scaling.

- [ ] **Step 4: Perform a final static diff review without build commands**

Use read-only `git diff --check` only if Git exists; otherwise inspect the changed-file list and search for `TODO`, accidental raw task/tag logging, unvalidated IPC channels, duplicate date controls, and direct renderer SQL/path access. Do not claim compilation or passing tests.

- [ ] **Step 5: Commit conditionally**

If Git existed throughout execution and the code commits above were completed, stage only the final documentation files:

```powershell
git add -- README.md docs/superpowers/plans/2026-07-14-task-property-controls-implementation.md
git commit -m "test: document task property verification"
```

Do not stage `src/`, `electron/`, or any directory wholesale. If Git was initialized only after earlier tasks (so their explicit commits were skipped), do not create a catch-all commit; report the reviewed changed-file allowlist and leave commit selection to the user. Otherwise report the final changed files without a commit.
