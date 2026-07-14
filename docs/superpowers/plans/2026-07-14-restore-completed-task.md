# Restore Completed Task Implementation Plan

> **For agentic workers:** Follow the checkbox (`- [ ]`) steps in order. Do not invoke another Superpowers skill unless the user explicitly requests it.

**Goal:** Allow a completed task to be restored to its original active task views by clicking its checked box, with the approved gray completed-state styling.

**Architecture:** Reuse the existing `tasks.restore` renderer API and `DoitDatabase.restoreTask` state transition. The renderer dispatches complete or restore according to `TaskDTO.status`; `TaskRow` owns input semantics and state classes, while the stylesheet owns the gray visual treatment.

**Tech Stack:** Electron, React 19, TypeScript, TanStack Query, SQLite via `better-sqlite3`, Vitest, CSS theme variables

---

**Specification:** `docs/superpowers/specs/2026-07-14-restore-completed-task-design.md`

**Execution constraints:** The workspace is not a Git repository, so no worktree or commit steps are included. Repository instructions explicitly prohibit TDD unless requested, so the regression test is added after the behavior change. Codex must not run compile, build, package, install, launch, typecheck, or test commands; the user performs verification manually.

**File map:**

- `src/renderer/components/ListPane.tsx`: expose completion-state toggle semantics, preserve row/button event isolation, and add status-specific classes and labels.
- `src/renderer/App.tsx`: dispatch active tasks to `tasks.complete`, completed tasks to `tasks.restore`, refresh queries, close a restored task's selected detail, and report failures.
- `src/renderer/styles.css`: render the approved gray completed row and square check while preserving selected and theme states.
- `electron/database.test.ts`: protect the existing restore behavior for completed tasks and verify scheduling metadata is retained.

## Chunk 1: Restore interaction, visuals, and regression coverage

### Task 1: Route the task checkbox by completion status

**Files:**

- Modify: `src/renderer/components/ListPane.tsx:18-24,120,136-143`
- Modify: `src/renderer/App.tsx:164-173`

- [ ] **Step 1: Rename the renderer callback to describe both actions**

In `ListPane.tsx`, replace the `onComplete` prop with:

```tsx
onToggleCompletion: (task: TaskDTO) => Promise<void>
```

Pass it through the virtual row without changing row selection:

```tsx
<TaskRow
  task={item.task}
  selected={props.selection?.kind === 'task' && props.selection.id === item.task.id}
  onSelect={() => props.onSelect({ kind: 'task', id: item.task.id })}
  onToggleCompletion={() => props.onToggleCompletion(item.task)}
/>
```

- [ ] **Step 2: Make completed checkboxes interactive while keeping deleted tasks disabled**

Update `TaskRow` to accept `onToggleCompletion`. Derive the accessible label before returning JSX:

```tsx
const completionLabel = task.status === 'active'
  ? `完成任务：${task.title}`
  : task.status === 'completed'
    ? `恢复为未完成：${task.title}`
    : `任务状态：已删除`
```

Add `status-${task.status}` to both the task row and checkbox class lists. Replace the checkbox with:

```tsx
<button
  disabled={task.status === 'deleted'}
  className={`task-check status-${task.status} priority-${task.priority}`}
  onClick={(event) => { event.stopPropagation(); onToggleCompletion() }}
  onKeyDown={(event) => event.stopPropagation()}
  aria-label={completionLabel}
  title={task.status === 'completed' ? '恢复为未完成' : undefined}
>
  {task.status === 'completed' ? <Check size={14} /> : <Circle size={16} />}
</button>
```

The task article must include `status-${task.status}` alongside its existing selected and dragging classes. Do not call `preventDefault()` from the button key handler; native Space/Enter button activation must remain intact.

- [ ] **Step 3: Dispatch complete and restore from `App`**

Replace the `ListPane` `onComplete` prop in `App.tsx` with this status-aware callback:

```tsx
onToggleCompletion={async (task) => {
  if (task.status === 'deleted') return
  try {
    if (task.status === 'completed') {
      unwrap(await window.doit.tasks.restore(task.id))
      if (selection?.kind === 'task' && selection.id === task.id) select(null)
    } else {
      unwrap(await window.doit.tasks.complete(task.id))
    }
    await invalidate()
  } catch (error) {
    const action = task.status === 'completed' ? '恢复' : '完成'
    showToast({ message: `任务${action}失败：${error instanceof Error ? error.message : '请重试'}` })
  }
}}
```

Do not add a new IPC channel, preload method, database mutation, or optimistic cache update.

- [ ] **Step 4: Inspect the completed control's event semantics**

Confirm by code inspection that:

- pointer click stops at the checkbox and cannot select the task row;
- Space/Enter `keydown` stops at the checkbox without cancelling native activation;
- deleted checkboxes remain disabled and never reach the callback;
- restore failures leave the current query data visible and show a Toast.

### Task 2: Apply the approved gray completed-state styling

**Files:**

- Modify: `src/renderer/styles.css:160-174`

- [ ] **Step 1: Add completed row and text styles after the base item-row rules**

Add:

```css
.task-row.status-completed { background: var(--surface-muted); }
.task-row.status-completed:hover { background: var(--surface-hover); }
.task-row.status-completed.selected { background: var(--primary-soft); }
.task-row.status-completed .item-title,
.task-row.status-completed .item-meta,
.task-row.status-completed .date-meta { color: var(--text-muted); }
```

The selected rule must follow the default completed background rules so the existing blue selected state has precedence. Do not add a line-through.

- [ ] **Step 2: Style the completed check as a gray rounded square**

After the existing priority color rules, add:

```css
.task-check.status-completed svg {
  box-sizing: content-box;
  padding: 1px;
  border-radius: 4px;
  background: var(--text-muted);
  color: var(--surface);
  transition: background 150ms var(--ease), color 150ms var(--ease);
}
.task-check.status-completed:hover svg,
.task-check.status-completed:focus-visible svg { background: var(--text-secondary); }
```

Keep the button's existing 36×36 hit area and global focus ring. Reuse theme variables so the same rules work in light and dark modes.

- [ ] **Step 3: Check selector precedence by inspection**

Confirm the CSS order produces these states:

- active task: ordinary row and priority-colored circular control;
- completed task: gray row, muted text, gray square check;
- selected completed task: blue selected row with muted text and gray square check;
- hovered/focused completed check: stronger gray check while retaining the global focus ring;
- deleted task: disabled control opacity from the existing global rule.

### Task 3: Add completed-task restore regression coverage

**Files:**

- Modify: `electron/database.test.ts:45-60`

- [ ] **Step 1: Add a database regression test after the soft-delete restore test**

Add:

```ts
it('restores a completed task without changing its original task fields', () => {
  const database = createDatabase()
  const list = database.createList('项目任务')
  const dueAt = '2026-07-21T09:00:00.000Z'
  const task = database.createTask({
    title: '准备周报',
    listId: list.id,
    dueAt,
    priority: 'high'
  })

  const completed = database.completeTask(task.id)
  expect(completed.status).toBe('completed')

  const restored = database.restoreTask(task.id)
  expect(restored).toMatchObject({
    status: 'active',
    completedAt: null,
    listId: list.id,
    dueAt,
    priority: 'high'
  })
  database.close()
})
```

This test exercises the reused database behavior; it must not introduce a new `uncompleteTask` method.

- [ ] **Step 2: Inspect the test for resource cleanup and stable data**

Confirm the test closes the database, uses a fixed ISO timestamp, and relies on the suite's existing temporary-directory cleanup.

### Task 4: Hand off manual verification

**Files:**

- No file changes

- [ ] **Step 1: Ask the user to run static and unit verification**

From `D:\dida`, the user runs:

```powershell
pnpm typecheck
pnpm test
```

Expected: TypeScript exits without diagnostics; Vitest reports all tests passing, including `restores a completed task without changing its original task fields`.

- [ ] **Step 2: Ask the user to run the app and verify pointer behavior**

The user runs:

```powershell
pnpm dev
```

Then create a dated, prioritized task in a non-inbox list; add a tag, a subtask, and a reminder before completing it. Open “已完成” and click its gray square check. Expected: the task disappears from “已完成” and reappears as active in its original list and every date view whose filter it matches.

- [ ] **Step 3: Ask the user to verify visual and keyboard states**

In both light and dark themes, verify:

- ordinary completed row, hover, and selected completed row match the approved gray treatment;
- the completed check shows the “恢复为未完成” tooltip;
- focusing the completed check and pressing Space or Enter restores it without opening details;
- a deleted task's checkbox remains disabled in the trash view;
- restored title, date, priority, list, tags, subtasks, and reminders are unchanged.
