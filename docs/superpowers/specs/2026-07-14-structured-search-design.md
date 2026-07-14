# Structured Search Redesign

## Goal

Replace the current command-palette-style search with a TickTick-inspired search flow that supports real task filters, list-name search, and a dedicated search results view with the existing task detail panel.

## Scope

- Redesign the search dialog to match the supplied references: a light card, compact input header, fixed `任务` and `清单` type controls, task filter chips, centered empty state, and compact result rows.
- Search tasks by keyword plus optional list, tag, date, priority, and status filters.
- Search lists by list name and navigate to a selected list.
- Open a selected task in a dedicated search results view while preserving the query and filters.
- Remove notes from global search.
- Do not implement cloud search, saved filters, or search-history chips.
- Preserve light and dark theme support and keyboard-accessible controls.

## Interaction Design

### Search dialog

The dialog opens near the top center of the workspace at approximately 560 by 420 pixels. The input receives focus and uses a blue underline rather than a boxed field. A clear button appears when the input contains text and a close button is always visible.

`任务` and `清单` are fixed search-type controls:

- Selecting `任务` reveals functional `清单`, `标签`, `日期`, `优先级`, and `状态` filters.
- Selecting `清单` hides task-only filters and searches list names.
- Filter menus use compact popovers with single-select values. An active filter displays its selected value and can be cleared.

Before a keyword or filter is supplied, the body shows a small binocular-style empty illustration and the text `输入关键词即可搜索`. A task filter alone is a valid search and can return results without a keyword. Loading, error, and no-result states occupy the same body region without changing dialog size.

Task result rows show a completion indicator, a safely highlighted keyword in the title, and concise metadata for list and due date. List rows show the list color, name, and task count.

Selecting a task closes the dialog and opens the dedicated search view with that task selected. Selecting a list closes the dialog and navigates directly to the list.

### Dedicated search view

The view lives inside the existing application workspace instead of a full-screen overlay. It is task-only: list-name results navigate directly to a list and never open this view. Its header shows `搜索` and the keyword, followed by the task filter controls (`清单`, `标签`, `日期`, `优先级`, and `状态`) without the dialog's `任务 / 清单` type switch. The result pane shows the filtered tasks and a count. Selecting a row opens the existing `DetailPanel` on the right. Changes made in the detail panel invalidate and refresh the search query while retaining the search context.

Navigating elsewhere in the sidebar exits the search view and closes its selection. Reopening search starts from the current search context so the user can refine it.

## Data Model and API

Add shared structured search types:

- `SearchKind = 'task' | 'list'`
- `SearchDateFilter = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'no-date'`
- `SearchTaskStatus = 'active' | 'completed' | 'all'`
- `SearchQuery` with `kind`, optional trimmed `text`, and optional task filters: `listId`, `tagId`, `date`, `priority`, and `status`.
- `SearchResultDTO` with separate `tasks` and `lists` arrays.

Change the preload/API contract from `search.query(text)` to `search.query(query)` and validate the structured object at the IPC boundary.

The database performs filtering rather than filtering a capped client-side result set:

- Task search combines keyword matching with list, tag, date, priority, and status predicates. Omitted status means `active`; `completed` selects completed tasks; `all` includes active and completed tasks but never deleted tasks.
- Date filtering uses `COALESCE(local_date, date(due_at, 'localtime'), date(start_at, 'localtime'))` as the task's searchable local date. `overdue` is before today, `today` equals today, `tomorrow` equals local tomorrow, `next7` is today through local today plus seven days inclusive, and `no-date` requires `local_date`, `due_at`, and `start_at` all to be null.
- Keyword matching uses the existing FTS lookup where practical, followed by normal task hydration; filtered SQL is the authoritative result set.
- Keyword, list, tag, date, priority, and status predicates must all be applied before ordering and `LIMIT 100`. The implementation must not fetch the first 100 FTS matches and then filter them in memory.
- An empty task keyword is allowed when at least one filter is active.
- List search performs a case-insensitive name match and excludes no system list unless the name does not match.
- Results are capped at 100 for the dialog and dedicated view.

## Application State

Add `search` to `ViewId` and store the active task `SearchQuery` in the Zustand app store. A `showSearchResults(query, taskId?)` action sets the search view, preserves the query, and optionally opens a selected task. Normal `setView` navigation clears the detail selection but may retain the last search query for reopening.

The app fetches search results with a React Query key derived from the structured query. In search view, normal task and note queries are disabled, the title map includes `search`, and the selected task is resolved only from the structured search result. The task-list IPC schema continues to reject `search` as a normal task view because it is not passed to that endpoint. Search data is invalidated alongside tasks, lists, and tags after mutations. Exhaustive `ViewId` branches in the app and sidebar must handle `search` explicitly.

## Component Boundaries

- `SearchDialog`: owns draft query state, renders the compact search experience, and hands off a committed query or list navigation.
- `SearchKindSwitch`: the dialog-only `任务 / 清单` type control.
- `TaskSearchFilters`: shared list, tag, date, priority, and status filter buttons and popovers used in both the dialog's task mode and the task-only results view.
- `SearchResultsView`: owns the dedicated view layout and displays task results for the committed query.
- `SearchTaskRow`: shared visual task result row with keyword highlighting.
- `SearchEmptyIllustration`: inline SVG/CSS illustration so no remote asset or generated bitmap is required.

Filter components receive lists and tags as props. They do not fetch their own data.

## Error Handling and Accessibility

- IPC rejects invalid enum values, oversized text, and malformed identifiers.
- Query errors show `搜索失败，请稍后重试` with a retry action.
- Missing or deleted selected tasks close the detail panel after data refresh.
- Highlighting is rendered as React text fragments and `mark` elements; no raw HTML is used.
- Dialog, popovers, filters, and result rows use semantic roles, labels, keyboard focus styles, and Escape behavior.
- Theme colors come from existing CSS variables with dark-theme overrides only where necessary.

## Verification

Focused automated tests should be added for the database search method and IPC validation, although they will not be executed by Codex under the workspace build policy. Test cases cover:

- Each task filter independently and representative filter combinations.
- Local date boundaries and the default/explicit status behavior.
- Keyword plus filters with more than 100 unfiltered FTS matches, confirming filters run before the limit.
- List-name search, including case-insensitive matching.
- Rejection of malformed query objects and invalid filter enums at the IPC boundary.

Static review should additionally cover:

- Task keyword search and each task filter alone and in combination.
- List-name search and list navigation.
- Dialog-to-search-view handoff with selected task detail.
- Search refresh after task edits, completion, restoration, or deletion.
- Empty, loading, error, and no-result states.
- Keyboard focus, Escape/close behavior, and dark-theme contrast.

Per workspace policy, Codex will not run build, compile, package, install, or launch commands. The user will perform build verification manually.
