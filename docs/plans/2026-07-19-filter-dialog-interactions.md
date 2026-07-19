# Filter Dialog Interactions Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make filter creation a compact TickTick-style dialog with external choice popovers and a formatted task preview.

**Architecture:** Keep filter editing state in `FilterCreateDialog`. Replace the normal-mode generic selects with an anchored portal popover that stages changes until confirmation. Render preview state as a second dialog from the same component so filter state remains intact on return.

**Tech Stack:** React, TypeScript, TanStack Query, existing `FloatingMenu`, Vitest, CSS.

---

### Task 1: Cover compact size and preview interaction

**Files:**
- Modify: `src/renderer/components/FilterCreateDialog.test.tsx`
- Modify: `src/renderer/styles.test.ts`

1. Add failing assertions for a 600px desktop dialog and a clickable preview control.
2. Run the focused Vitest tests and confirm the missing preview control and old dialog width fail.

### Task 2: Implement popovers and preview

**Files:**
- Modify: `src/renderer/components/FilterCreateDialog.tsx`
- Modify: `src/renderer/styles.css`

1. Add staged `FloatingMenu` controls for list, tag, and date selections.
2. Render the preview as a separate modal grouped by list and preserve draft state when returning.
3. Add compact dialog and popover styles that layer above the filter scrim.

### Task 3: Verify

**Files:**
- Test: `src/renderer/components/FilterCreateDialog.test.tsx`
- Test: `src/renderer/styles.test.ts`

1. Run focused component and CSS tests.
2. Run TypeScript checking and a production build.
