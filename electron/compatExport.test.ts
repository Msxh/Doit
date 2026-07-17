// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AdmZip from 'adm-zip'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_DOCUMENT, type TaskDTO } from '../src/shared/types'
import { addIcsDay, chunkTasks, collectUnsupportedList, collectUnsupportedTask, createIcs, createTagNameMap, csvRow, escapeCsv, exportDate, foldIcsLine, layoutTaskChunk, listAllTaskPages, orderTaskTree, safeSpreadsheetText, sanitizeFileName, sectionRows, validateCompatArchiveFile, type CompatManifest } from './compatExport'

function task(id: string, parentTaskId: string | null = null, position = 0, parentPath: TaskDTO['parentPath'] = []): TaskDTO {
  return {
    id, listId: 'list', parentTaskId, sectionId: null, parentPath, title: id, description: EMPTY_DOCUMENT, descriptionText: '',
    status: 'active', priority: 'none', pinned: false, startAt: null, dueAt: null, allDay: false, localDate: null, timezone: 'Asia/Shanghai',
    repeatRule: null, estimatedFocusMinutes: null, position, revision: 1, createdAt: '2026-07-16T00:00:00.000Z', updatedAt: '2026-07-16T00:00:00.000Z',
    completedAt: null, abandonedAt: null, deletedAt: null, tags: [], checkItems: [], reminders: [], attachments: []
  }
}

describe('TickTick compatible export helpers', () => {
  it('reads every task page instead of truncating exports at the database page limit', () => {
    const tasks = Array.from({ length: 5 }, (_, index) => task(`task-${index}`))
    const listTasks = vi.fn((query: { offset?: number; limit?: number }) => tasks.slice(query.offset ?? 0, (query.offset ?? 0) + (query.limit ?? 2)))
    expect(listAllTaskPages({ listTasks } as never, { scope: { kind: 'list', listId: 'list' } }, 2).map((item) => item.id)).toEqual(tasks.map((item) => item.id))
    expect(listTasks.mock.calls.map(([query]) => query.offset)).toEqual([0, 2, 4])
  })

  it('reports empty projects while preserving their empty sections as CSV rows', () => {
    const items: Parameters<typeof collectUnsupportedList>[2] = []
    collectUnsupportedList({ id: 'empty', folderId: 'folder', name: '空清单', color: '#3974F6', icon: 'list', system: false, position: 0, itemCount: 0, viewType: 'board', contentType: 'task', smartVisibility: 'all' }, false, items)
    expect(items.map((item) => item.type)).toEqual(['list-configuration', 'empty-list'])
    expect(items[1]).toMatchObject({ entityId: 'empty', reason: expect.stringContaining('生成'), details: { name: '空清单' } })
    expect(sectionRows([{ id: 'used', name: '进行中' }, { id: 'empty-section', name: '稍后' }], new Set(['used']))).toEqual([
      csvRow({ type: 'section', content: '稍后' })
    ])
  })

  it('keeps sanitized labels unique across case and short-id collisions', () => {
    const warnings: string[] = []
    const labels = createTagNameMap([
      { id: 'same0000-a', name: 'Work', color: '#3974F6', parentTagId: null, position: 0, pinned: false },
      { id: 'same0000-b', name: 'work', color: '#3974F6', parentTagId: null, position: 1, pinned: false },
      { id: 'same0000-c', name: 'WORK', color: '#3974F6', parentTagId: null, position: 2, pinned: false }
    ], warnings)
    const normalized = [...labels.values()].map((value) => value.normalize('NFC').toLocaleLowerCase())
    expect(new Set(normalized).size).toBe(3)
    expect(warnings).toHaveLength(2)
  })

  it('orders parent/child trees and keeps independent trees out of the same overflowing shard', () => {
    const unordered = [task('child-b', 'root', 2, [{ id: 'root', title: 'root' }]), task('root'), task('child-a', 'root', 1, [{ id: 'root', title: 'root' }])]
    expect(orderTaskTree(unordered).map((item) => item.id)).toEqual(['root', 'child-a', 'child-b'])

    const first = [task('root-a'), ...Array.from({ length: 199 }, (_, index) => task(`a-${index}`, 'root-a', index, [{ id: 'root-a', title: 'root-a' }]))]
    const second = [task('root-b'), ...Array.from({ length: 199 }, (_, index) => task(`b-${index}`, 'root-b', index, [{ id: 'root-b', title: 'root-b' }]))]
    expect(chunkTasks([...first, ...second], 300).map((chunk) => chunk.tasks.length)).toEqual([200, 200])

    const oversized = [task('root'), ...Array.from({ length: 300 }, (_, index) => task(`child-${index}`, 'root', index, [{ id: 'root', title: 'root' }]))]
    expect(chunkTasks(oversized, 300)).toMatchObject([{ tasks: { length: 300 }, promoted: false }, { tasks: { length: 1 }, promoted: true }])

    const splitLayout = layoutTaskChunk([
      task('sibling-a', 'root', 0, [{ id: 'root', title: 'root' }]),
      task('grandchild', 'sibling-a', 1, [{ id: 'root', title: 'root' }, { id: 'sibling-a', title: 'sibling-a' }]),
      task('sibling-b', 'root', 2, [{ id: 'root', title: 'root' }])
    ])
    expect(splitLayout.map(({ task: item, indent, promoted }) => [item.id, indent, promoted])).toEqual([
      ['sibling-a', 1, true], ['grandchild', 2, false], ['sibling-b', 1, true]
    ])
  })

  it('writes quoted RFC 4180 cells and neutralizes spreadsheet formulas', () => {
    expect(safeSpreadsheetText('=HYPERLINK("bad")')).toBe('\'=HYPERLINK("bad")')
    expect(safeSpreadsheetText('  =HYPERLINK("bad")')).toBe('\'  =HYPERLINK("bad")')
    expect(safeSpreadsheetText('\tplain text')).toBe("'\tplain text")
    const cells = csvRow({ type: 'task', content: '+1', description: 'a,"b"', date: '-1+2', timezone: '=cmd' })
    expect(cells[7]).toBe("'-1+2")
    expect(cells[9]).toBe("'=cmd")
    const row = cells.map(escapeCsv).join(',')
    expect(row).toContain('"\'+1"')
    expect(row).toContain('"a,""b"""')
    expect(sanitizeFileName('CON')).toBe('_CON')
    expect(sanitizeFileName('季度/计划. ')).toBe('季度_计划')
  })

  it('reopens a compatibility archive and verifies every manifest payload hash', () => {
    const root = mkdtempSync(join(tmpdir(), 'doit-compat-verify-'))
    try {
      const archive = join(root, 'compat.zip')
      const calendar = Buffer.from('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n')
      const manifest: CompatManifest = {
        format: 'doit-ticktick-compat', version: 1, createdAt: '2026-07-17T00:00:00.000Z', exportedLists: 0,
        shards: [], taskTreeDowngrades: [], exportedTasks: 0, exportedNotes: 0, warnings: [], tagMapping: {},
        files: [{ path: 'calendar.ics', size: calendar.byteLength, sha256: createHash('sha256').update(calendar).digest('hex') }]
      }
      const zip = new AdmZip()
      zip.addFile('calendar.ics', calendar)
      zip.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
      zip.writeZip(archive)
      expect(() => validateCompatArchiveFile(archive, manifest)).not.toThrow()

      const corrupted = new AdmZip()
      corrupted.addFile('calendar.ics', Buffer.from('corrupted'))
      corrupted.addFile('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'))
      corrupted.writeZip(archive)
      expect(() => validateCompatArchiveFile(archive, manifest)).toThrow('大小不一致')
    } finally { rmSync(root, { recursive: true, force: true }) }
  })

  it('uses exclusive all-day DTEND, exports skipped occurrences, and folds UTF-8 by octets', () => {
    const event = { ...task('event'), title: '跨年复盘', localDate: '2026-12-31', allDay: true, repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' as const } }
    const ics = createIcs([event], { taskOccurrenceExceptions: () => [{ occurrenceKey: '2027-01-01T12:00:00.000Z', completedAt: null, deletedAt: '2026-12-31T00:00:00.000Z' }] })
    expect(addIcsDay('20261231')).toBe('20270101')
    expect(ics).toContain('DTEND;VALUE=DATE:20270101')
    expect(ics).toContain('EXDATE;VALUE=DATE:20270101')

    const source = `DESCRIPTION:${'中文内容'.repeat(30)}`
    const folded = foldIcsLine(source)
    expect(folded.every((line) => Buffer.byteLength(line, 'utf8') <= 75)).toBe(true)
    expect(folded.map((line, index) => index ? line.slice(1) : line).join('')).toBe(source)

    const dateLineTask = { ...event, id: 'date-line', localDate: '2027-01-02', timezone: 'Pacific/Kiritimati' }
    const dateLineIcs = createIcs([dateLineTask], { taskOccurrenceExceptions: () => [{ occurrenceKey: '2027-01-01T10:00:00.000Z', completedAt: null, deletedAt: '2027-01-01T00:00:00.000Z' }] })
    expect(dateLineIcs).toContain('EXDATE;VALUE=DATE:20270102')

    const multiDay = { ...task('multi-day'), localDate: '2026-03-07', dueAt: '2026-03-10T03:59:59.999Z', allDay: true, timezone: 'America/New_York' }
    const multiDayIcs = createIcs([multiDay], { taskOccurrenceExceptions: () => [] })
    expect(multiDayIcs).toContain('DTSTART;VALUE=DATE:20260307')
    expect(multiDayIcs).toContain('DTEND;VALUE=DATE:20260310')
    const multiDayUnsupported: Parameters<typeof collectUnsupportedTask>[1] = []
    collectUnsupportedTask(multiDay, multiDayUnsupported)
    expect(multiDayUnsupported).toContainEqual(expect.objectContaining({ entityId: 'multi-day', type: 'scheduled-range' }))
  })

  it('maps only lossless recurrence rules and formats timed dates in the task timezone', () => {
    const simple = { ...task('simple'), repeatRule: { rrule: 'RRULE:FREQ=WEEKLY;INTERVAL=1', mode: 'scheduled' as const } }
    expect(exportDate(simple, [])).toEqual({ value: 'every week', language: 'en', recurrenceStartLost: false })
    expect(exportDate({ ...simple, localDate: '2026-09-06', allDay: true }, [])).toEqual({ value: 'every week', language: 'en', recurrenceStartLost: true })

    const warnings: string[] = []
    const complex = {
      ...task('complex'),
      startAt: '2026-09-06T01:00:00.000Z',
      dueAt: '2026-09-06T01:30:00.000Z',
      repeatRule: { rrule: 'FREQ=WEEKLY;BYDAY=MO,WE', mode: 'scheduled' as const }
    }
    expect(exportDate(complex, warnings)).toMatchObject({
      value: '2026-09-06 09:30',
      language: 'en',
      degradedReason: expect.stringContaining('复杂重复规则')
    })
    expect(warnings).toEqual([expect.stringContaining('complex')])

    const counted = { ...task('counted'), localDate: '2026-09-06', repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'scheduled' as const } }
    expect(exportDate(counted, [])).toMatchObject({ value: '2026-09-06', degradedReason: expect.any(String) })

    const zoned = { ...task('zoned'), startAt: '2026-03-07T14:00:00.000Z', dueAt: '2026-03-07T15:00:00.000Z', timezone: 'America/New_York', repeatRule: { rrule: 'FREQ=DAILY;COUNT=2', mode: 'scheduled' as const } }
    const ics = createIcs([zoned], { taskOccurrenceExceptions: () => [{ occurrenceKey: '2026-03-08T13:00:00.000Z', completedAt: null, deletedAt: '2026-03-08T00:00:00.000Z' }] })
    expect(ics).toContain('DTSTART;TZID=America/New_York:20260307T090000')
    expect(ics).toContain('DTEND;TZID=America/New_York:20260307T100000')
    expect(ics).toContain('EXDATE;TZID=America/New_York:20260308T090000')

    const injected = { ...zoned, id: 'unsafe-rule', repeatRule: { rrule: 'FREQ=DAILY\r\nX-DOIT-INJECTED:YES', mode: 'scheduled' as const } }
    const injectedWarnings: string[] = []
    expect(exportDate(injected, injectedWarnings)).toMatchObject({ degradedReason: expect.stringContaining('不安全字符') })
    const injectedIcs = createIcs([injected], { taskOccurrenceExceptions: () => [{ occurrenceKey: '2026-03-08T13:00:00.000Z', completedAt: null, deletedAt: '2026-03-08T00:00:00.000Z' }] })
    expect(injectedIcs).not.toContain('RRULE:')
    expect(injectedIcs).not.toContain('X-DOIT-INJECTED')
    expect(injectedIcs).not.toContain('EXDATE:')
  })

  it('reports every unsupported task field instead of silently discarding it', () => {
    const source = {
      ...task('lossy'),
      status: 'completed' as const,
      pinned: true,
      startAt: '2026-09-06T01:00:00.000Z',
      dueAt: '2026-09-06T02:00:00.000Z',
      repeatRule: { rrule: 'FREQ=DAILY;COUNT=3', mode: 'completion' as const },
      reminders: [{ id: 'reminder', taskId: 'lossy', triggerAt: '2026-09-06T00:55:00.000Z', kind: 'absolute' as const, offsetMinutes: null }],
      checkItems: [{ id: 'check', taskId: 'lossy', title: 'check', completed: false, position: 0, dueAt: null, reminderAt: null }],
      attachments: [{ id: 'attachment', taskId: 'lossy', assetId: 'asset', name: 'proof.pdf', mimeType: 'application/pdf', size: 12, createdAt: '2026-07-16T00:00:00.000Z' }]
    }
    const items: Parameters<typeof collectUnsupportedTask>[1] = []
    collectUnsupportedTask(source, items, 'complex recurrence', [{
      occurrenceKey: '2026-09-07T01:00:00.000Z', completedAt: '2026-09-07T02:00:00.000Z', deletedAt: '2026-09-07T03:00:00.000Z',
      overrideStartAt: '2026-09-07T04:00:00.000Z', overrideDueAt: '2026-09-07T05:00:00.000Z'
    }], true)
    expect(items.map((item) => item.type)).toEqual([
      'task-status', 'attachments', 'check-items', 'reminders', 'pinned', 'scheduled-range', 'repeat-mode', 'recurrence-start', 'repeat-rule',
      'recurrence-completion', 'recurrence-skip', 'recurrence-override'
    ])
  })
})
