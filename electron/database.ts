import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import type {
  CalendarItemDTO,
  CalendarEntryDTO,
  CalendarEntryOptions,
  AppearanceSettingsDTO,
  AssetDTO,
  AttachmentDTO,
  CheckItemDTO,
  CreateFocusRecordInput,
  CreateFocusSessionInput,
  CreateHabitInput,
  CreateListInput,
  CreateNoteInput,
  CreateTaskInput,
  FilterDTO,
  FilterCondition,
  FilterExpression,
  FeatureSettingsDTO,
  FocusMode,
  FocusRecordDTO,
  FocusSessionDTO,
  FocusStatsDTO,
  FontAssetDTO,
  FolderDTO,
  HabitCheckInDTO,
  HabitDTO,
  HabitPatchInput,
  HabitStatsDTO,
  ListDTO,
  ListActivityAction,
  ListActivityDTO,
  ListActivityPageDTO,
  ListContentType,
  ListViewType,
  NoteDTO,
  NotePatchInput,
  Priority,
  ProfileSettingsDTO,
  ReminderDTO,
  RelocateTaskInput,
  RepeatRuleDTO,
  SampleWorkspaceStateDTO,
  SearchQuery,
  SearchResultDTO,
  SectionDTO,
  SettingsDTO,
  SmartListCountsDTO,
  TagDTO,
  TaskTemplateDTO,
  TaskDTO,
  TaskPatchInput,
  TaskQuery,
  TaskScope,
  SmartVisibility,
  UpdateListInput,
  UpdateTaskOccurrenceInput,
  ViewPreferenceDTO
} from '../src/shared/types'
import { DEFAULT_ACTIVITY_RAIL_ORDER, EMPTY_DOCUMENT, normalizeActivityRailOrder } from '../src/shared/types'
import { isCustomListIcon, normalizeListIcon } from '../src/shared/listIcons'
import { migrateLegacySmartLists, TICKTICK_PRIMARY_SMART_LISTS, TICKTICK_WEEK_STARTS_ON } from '../src/shared/settingsDefaults'
import { habitStreakSummary, isHabitScheduledOn, validateHabitDateRange } from '../src/shared/habitSchedule'
import { createDefaultQuadrantRules } from '../src/shared/quadrant'
import { nextUnprocessedRepeatOccurrence, repeatOccurrencesBetween } from '../src/shared/recurrence'
import { addCalendarDays, allDayDueAtFromExclusiveEnd, allDayExclusiveEndDate, dateKeyInTimeZone, localDateToEndIso, zonedMidnightToUtc } from '../src/shared/zonedDate'
import { AppException } from './errors'

type Sqlite = Database.Database
type Row = Record<string, unknown>

export const LATEST_SCHEMA_VERSION = 15

export interface ReminderCandidate {
  kind: 'task' | 'check-item'
  reminderId: string
  taskId: string
  checkItemId: string | null
  title: string
  dueAt: string | null
  offsetMinutes: number | null
  triggerAt: string | null
  snoozedUntil: string | null
  firedAt: string | null
}

export interface HabitReminderCandidate {
  reminderId: string
  habitId: string
  title: string
  triggerAt: string
}

const DEFAULT_SETTINGS: SettingsDTO = {
  theme: 'system',
  globalShortcut: 'CommandOrControl+Shift+A',
  launchAtLogin: false,
  notificationsEnabled: true,
  notificationSoundEnabled: true,
  notificationDetails: 'full',
  persistentReminders: false,
  completionSoundEnabled: true,
  notificationVolume: 50,
  defaultListId: 'inbox',
  weekStartsOn: TICKTICK_WEEK_STARTS_ON,
  timeFormat: 'system',
  taskDetailStyle: 'sidebar',
  showLunar: true,
  showWeekNumbers: false,
  showHolidays: true,
  showTimeZone: false,
    calendarColorMode: 'theme',
    calendarContentStyle: 'modern',
    calendarHabitColorMode: 'theme',
    calendarHabitFixedColor: '#E58910',
    calendarShowWeekends: true,
  calendarShowCompleted: true,
  calendarShowRepeating: true,
  calendarShowHabits: true,
  calendarShowFocusRecords: true,
  calendarShowHeatmap: true,
  calendarShowTypeIcons: true,
  quadrantRules: createDefaultQuadrantRules(),
  features: { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: [...DEFAULT_ACTIVITY_RAIL_ORDER] },
  appearance: {
    interfaceStyle: 'classic', themeSource: 'color', colorTheme: 'blue', accentColor: '#3974F6', customThemeColors: [], appIcon: 'default', backgroundAssetId: null, backgroundPreset: null,
    backgroundBrightness: 100, backgroundBlur: 0, surfaceOpacity: 100, density: 'comfortable',
    fontFamily: 'Segoe UI Variable, Microsoft YaHei UI, sans-serif', fontAssetId: null, fontSize: 13, showListColors: true, showSidebarCounts: true, completedTaskStyle: 'line-through'
  },
  profile: { nickname: '', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: null },
  focus: {
    focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4,
    autoStartBreak: false, autoStartFocus: false, notificationSound: true, whiteNoise: 'none', whiteNoiseVolume: 35, commonFocusPresets: []
  },
  smartDateParsing: true,
  smartDateRemoveText: true,
  smartTagParsing: true,
  smartTagRemoveText: true,
  smartUrlParsing: true,
  defaultPriority: 'none',
  defaultDate: 'none',
  defaultReminderMinutes: null,
  defaultDurationMinutes: null,
  defaultTimedReminderMinutes: null,
  defaultAllDayReminderMinutes: null,
  defaultTagIds: [],
  defaultTaskPosition: 'bottom',
  smartLists: TICKTICK_PRIMARY_SMART_LISTS,
  sidebarSections: { tags: true, filters: true }
}

export class DoitDatabase {
  private db: Sqlite
  private readonly isNewDatabase: boolean
  private recoveryRequired = false

  constructor(public readonly filePath: string, recoverOnInitializationFailure = false, autoMigrate = true, initializeDatabase = true) {
    mkdirSync(dirname(filePath), { recursive: true })
    this.isNewDatabase = !existsSync(filePath) || statSync(filePath).size === 0
    this.db = new Database(filePath, initializeDatabase ? {} : { readonly: true, fileMustExist: true })
    if (!initializeDatabase) {
      this.recoveryRequired = true
      return
    }
    try {
      this.initialize(autoMigrate)
    } catch (error) {
      if (!recoverOnInitializationFailure) { this.db.close(); throw error }
      this.recoveryRequired = true
    }
  }

  private initialize(autoMigrate: boolean): void {
    const hasMigrationTable = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'").get()
    if (hasMigrationTable) {
      const currentVersion = Number((this.db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version?: number }).version ?? 0)
      if (!Number.isInteger(currentVersion) || currentVersion > LATEST_SCHEMA_VERSION) throw new AppException('MIGRATION_ERROR', '数据库来自更高版本的 Doit，当前版本不能修改该数据库')
    }
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.db.pragma('busy_timeout = 5000')
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        position REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS lists (
        id TEXT PRIMARY KEY,
        folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL DEFAULT '#3974F6',
        icon TEXT NOT NULL DEFAULT 'list',
        system INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        description_json TEXT NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}',
        description_text TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','deleted')),
        priority TEXT NOT NULL DEFAULT 'none' CHECK(priority IN ('none','low','medium','high')),
        pinned INTEGER NOT NULL DEFAULT 0,
        start_at TEXT,
        due_at TEXT,
        all_day INTEGER NOT NULL DEFAULT 0,
        local_date TEXT,
        timezone TEXT NOT NULL,
        repeat_rule TEXT,
        position REAL NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_list_status ON tasks(list_id, status, position);
      CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(status, due_at);

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE RESTRICT,
        title TEXT NOT NULL,
        content_json TEXT NOT NULL DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}',
        content_text TEXT NOT NULL DEFAULT '',
        pinned INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','deleted')),
        position REAL NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_notes_list_status ON notes(list_id, status, position);

      CREATE TABLE IF NOT EXISTS tags (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        color TEXT NOT NULL DEFAULT '#64748B',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS task_tags (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY(task_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS note_tags (
        note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
        tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
        PRIMARY KEY(note_id, tag_id)
      );

      CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        offset_minutes INTEGER,
        trigger_at TEXT,
        snoozed_until TEXT,
        fired_at TEXT,
        CHECK(offset_minutes IS NOT NULL OR trigger_at IS NOT NULL)
      );

      CREATE TABLE IF NOT EXISTS task_occurrences (
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        occurrence_key TEXT NOT NULL,
        override_start_at TEXT,
        override_due_at TEXT,
        override_all_day INTEGER CHECK(override_all_day IN (0,1)),
        override_local_date TEXT,
        completed_at TEXT,
        deleted_at TEXT,
        PRIMARY KEY(task_id, occurrence_key)
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS task_fts USING fts5(id UNINDEXED, title, content, tokenize='unicode61');
      CREATE VIRTUAL TABLE IF NOT EXISTS note_fts USING fts5(id UNINDEXED, title, content, tokenize='unicode61');
    `)

    const now = new Date().toISOString()
    this.db.prepare(`
      INSERT OR IGNORE INTO lists (id, folder_id, name, color, icon, system, position, created_at)
      VALUES ('inbox', NULL, '收集箱', '#3974F6', 'inbox', 1, 0, ?)
    `).run(now)
    this.db.prepare('INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (1, ?)').run(now)

    if (autoMigrate) this.migrateToLatest()
  }

  migrateToLatest(recoverOnFailure = false): void {
    try {
      this.db.transaction(() => {
        this.migrate()
        this.ensureCurrentColumns()
        this.ensureCurrentIndexes()
        const insertSetting = this.db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES (?, ?)')
        for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insertSetting.run(key, JSON.stringify(value))
        const smartListsRow = this.db.prepare("SELECT value FROM settings WHERE key = 'smartLists'").get() as { value: string } | undefined
        const existingSmartLists = smartListsRow ? safeJson<SettingsDTO['smartLists']>(smartListsRow.value, undefined) : undefined
        const migratedSmartLists = migrateLegacySmartLists(existingSmartLists)
        if (migratedSmartLists !== existingSmartLists) {
          this.db.prepare("UPDATE settings SET value = ? WHERE key = 'smartLists'").run(JSON.stringify(migratedSmartLists))
        }
        if (!this.getInternalSetting('calendar_theme_color_migrated')) {
          const calendarColorModeRow = this.db.prepare("SELECT value FROM settings WHERE key = 'calendarColorMode'").get() as { value: string } | undefined
          if (calendarColorModeRow && safeJson<SettingsDTO['calendarColorMode']>(calendarColorModeRow.value, undefined) === 'list') {
            this.db.prepare("UPDATE settings SET value = ? WHERE key = 'calendarColorMode'").run(JSON.stringify('theme'))
          }
          this.setInternalSetting('calendar_theme_color_migrated', true)
        }
        if (!this.getInternalSetting('default_tags_seeded')) {
          const existingTags = new Set(this.getTags().map((tag) => tag.name.toLocaleLowerCase()))
          const basePosition = Date.now()
          const defaultTags = [['次要', '#FFD324'], ['重要', '#FFAC38'], ['紧急', '#FF6161']] as const
          defaultTags.forEach(([name, color], index) => {
            const tag = this.createTag(name, color)
            if (!existingTags.has(name.toLocaleLowerCase())) this.updateTag(tag.id, { position: basePosition + index })
          })
          this.setInternalSetting('default_tags_seeded', true)
        }
        if (this.isNewDatabase && !this.getInternalSetting('sample_workspace_ids')) this.addSampleWorkspace()
        else if (!this.isNewDatabase && !this.getInternalSetting('sample_workspace_ids') && !this.getInternalSetting('sample_prompt_seen')) this.setInternalSetting('sample_prompt_pending', true)
      })()
    } catch (error) {
      if (!recoverOnFailure) throw error
      this.recoveryRequired = true
    }
  }

  private migrate(): void {
    if (this.schemaVersion() < 2) {
      this.db.transaction(() => {
        this.db.exec(`
          ALTER TABLE lists ADD COLUMN view_type TEXT NOT NULL DEFAULT 'list';
          ALTER TABLE lists ADD COLUMN content_type TEXT NOT NULL DEFAULT 'mixed';
          ALTER TABLE lists ADD COLUMN smart_visibility TEXT NOT NULL DEFAULT 'all';
        `)
        this.db.exec(`
          UPDATE lists
          SET view_type = 'list',
              smart_visibility = 'all',
              content_type = CASE
                WHEN system = 1 THEN 'mixed'
                WHEN EXISTS (SELECT 1 FROM tasks t WHERE t.list_id = lists.id)
                 AND EXISTS (SELECT 1 FROM notes n WHERE n.list_id = lists.id) THEN 'mixed'
                WHEN EXISTS (SELECT 1 FROM notes n WHERE n.list_id = lists.id) THEN 'note'
                ELSE 'task'
              END
        `)
        this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (2, ?)').run(new Date().toISOString())
      })()
    }
    if (this.schemaVersion() < 3) this.db.transaction(() => {
      this.db.exec(`
        CREATE TABLE sections (
          id TEXT PRIMARY KEY,
          list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          position REAL NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_sections_list_position ON sections(list_id, position);

        CREATE TABLE filters (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          expression_json TEXT NOT NULL,
          position REAL NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE view_preferences (
          scope_type TEXT NOT NULL,
          scope_id TEXT NOT NULL,
          layout TEXT NOT NULL DEFAULT 'list',
          group_mode TEXT NOT NULL DEFAULT 'none',
          sort_mode TEXT NOT NULL DEFAULT 'manual',
          sort_direction TEXT NOT NULL DEFAULT 'asc',
          show_completed INTEGER NOT NULL DEFAULT 1,
          show_details INTEGER NOT NULL DEFAULT 1,
          show_check_items INTEGER NOT NULL DEFAULT 1,
          PRIMARY KEY(scope_type, scope_id)
        );

        CREATE TABLE IF NOT EXISTS check_items (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          completed INTEGER NOT NULL DEFAULT 0,
          position REAL NOT NULL
        );
      `)
      this.db.exec(`
        ALTER TABLE tasks ADD COLUMN parent_task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL;
        ALTER TABLE tasks ADD COLUMN section_id TEXT REFERENCES sections(id) ON DELETE SET NULL;
        ALTER TABLE tasks ADD COLUMN status_before_delete TEXT;
        ALTER TABLE notes ADD COLUMN section_id TEXT REFERENCES sections(id) ON DELETE SET NULL;
        ALTER TABLE tags ADD COLUMN parent_tag_id TEXT REFERENCES tags(id) ON DELETE SET NULL;
        ALTER TABLE tags ADD COLUMN position REAL NOT NULL DEFAULT 0;
        ALTER TABLE tags ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE task_tags ADD COLUMN position REAL NOT NULL DEFAULT 0;
      `)
      if (this.tableExists('subtasks')) {
        this.db.exec(`
          INSERT OR IGNORE INTO check_items(id, task_id, title, completed, position)
          SELECT id, task_id, title, completed, position FROM subtasks;
          DROP TABLE subtasks;
        `)
      }
      this.db.exec(`
        UPDATE tags SET position = rowid WHERE position = 0;
        UPDATE task_tags SET position = rowid WHERE position = 0;
        CREATE INDEX idx_tasks_parent_position ON tasks(parent_task_id, position);
        CREATE INDEX idx_tasks_section_status ON tasks(section_id, status, position);
        CREATE INDEX idx_tasks_list_section_status ON tasks(list_id, section_id, status, position);
        CREATE INDEX idx_notes_section_status ON notes(section_id, status, position);
        CREATE INDEX idx_tags_parent_position ON tags(parent_tag_id, pinned DESC, position);
        CREATE INDEX idx_task_tags_task_position ON task_tags(task_id, position);
        CREATE INDEX idx_filters_position ON filters(position);
        DELETE FROM task_fts;
        INSERT INTO task_fts(id, title, content) SELECT id, title, description_text FROM tasks;
        DELETE FROM note_fts;
        INSERT INTO note_fts(id, title, content) SELECT id, title, content_text FROM notes;
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (3, ?)').run(new Date().toISOString())
    })()

    if (this.schemaVersion() < 4) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE tasks ADD COLUMN estimated_focus_minutes INTEGER;
        ALTER TABLE tasks ADD COLUMN abandoned_at TEXT;
        ALTER TABLE check_items ADD COLUMN due_at TEXT;
        ALTER TABLE check_items ADD COLUMN reminder_at TEXT;
        ALTER TABLE check_items ADD COLUMN reminder_fired_at TEXT;
        CREATE TABLE task_templates (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          snapshot_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (4, ?)').run(new Date().toISOString())
    })()

    if (this.schemaVersion() < 5) this.db.transaction(() => {
      this.db.exec(`
        CREATE TABLE focus_sessions (
          id TEXT PRIMARY KEY,
          mode TEXT NOT NULL CHECK(mode IN ('pomodoro','stopwatch')),
          phase TEXT NOT NULL CHECK(phase IN ('focus','short-break','long-break')),
          status TEXT NOT NULL CHECK(status IN ('running','paused')),
          linked_kind TEXT,
          linked_id TEXT,
          linked_title TEXT,
          started_at TEXT NOT NULL,
          paused_at TEXT,
          paused_seconds INTEGER NOT NULL DEFAULT 0,
          target_seconds INTEGER,
          note TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE focus_records (
          id TEXT PRIMARY KEY,
          mode TEXT NOT NULL CHECK(mode IN ('pomodoro','stopwatch')),
          linked_kind TEXT,
          linked_id TEXT,
          linked_title TEXT,
          started_at TEXT NOT NULL,
          ended_at TEXT NOT NULL,
          duration_seconds INTEGER NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_focus_records_started ON focus_records(started_at);
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (5, ?)').run(new Date().toISOString())
    })()

    if (this.schemaVersion() < 6) this.db.transaction(() => {
      this.db.exec(`
        CREATE TABLE habits (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          encouragement TEXT NOT NULL DEFAULT '',
          icon TEXT NOT NULL DEFAULT 'check',
          color TEXT NOT NULL DEFAULT '#5B8FF9',
          section TEXT NOT NULL DEFAULT 'other',
          frequency_json TEXT NOT NULL,
          check_in_mode TEXT NOT NULL DEFAULT 'complete',
          target_amount REAL NOT NULL DEFAULT 1,
          unit TEXT NOT NULL DEFAULT '次',
          reminder_times_json TEXT NOT NULL DEFAULT '[]',
          show_in_today INTEGER NOT NULL DEFAULT 1,
          show_in_next7 INTEGER NOT NULL DEFAULT 1,
          logs_enabled INTEGER NOT NULL DEFAULT 1,
          checked_style TEXT NOT NULL DEFAULT 'check',
          position REAL NOT NULL,
          archived_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE habit_checkins (
          id TEXT PRIMARY KEY,
          habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          amount REAL NOT NULL DEFAULT 0,
          completed INTEGER NOT NULL DEFAULT 0,
          mood TEXT,
          note TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(habit_id, local_date)
        );
        CREATE TABLE habit_reminder_fires (
          habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
          local_date TEXT NOT NULL,
          reminder_time TEXT NOT NULL,
          fired_at TEXT NOT NULL,
          PRIMARY KEY(habit_id, local_date, reminder_time)
        );
        CREATE INDEX idx_habit_checkins_date ON habit_checkins(local_date);
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (6, ?)').run(new Date().toISOString())
    })()

    if (this.schemaVersion() < 7) this.db.transaction(() => {
      this.db.exec(`
        CREATE TABLE assets (
          id TEXT PRIMARY KEY,
          kind TEXT NOT NULL CHECK(kind IN ('attachment','font','background')),
          relative_path TEXT NOT NULL UNIQUE,
          original_name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );
        CREATE TABLE task_attachments (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX idx_task_attachments_task ON task_attachments(task_id, created_at);
        CREATE INDEX idx_assets_kind ON assets(kind, created_at);
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (7, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 8) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE focus_records ADD COLUMN pomodoro_count INTEGER NOT NULL DEFAULT 0 CHECK(pomodoro_count BETWEEN 0 AND 10000);
        UPDATE focus_records SET pomodoro_count = 1 WHERE mode = 'pomodoro';
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (8, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 9) this.db.transaction(() => {
      this.db.exec('ALTER TABLE tags ADD COLUMN icon TEXT')
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (9, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 10) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE lists ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1));
        ALTER TABLE lists ADD COLUMN archived_at TEXT;
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (10, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 11) this.db.transaction(() => {
      const columns = new Set((this.db.pragma('table_info(view_preferences)') as Array<{ name: string }>).map((column) => column.name))
      if (!columns.has('show_details')) this.db.exec('ALTER TABLE view_preferences ADD COLUMN show_details INTEGER NOT NULL DEFAULT 1 CHECK(show_details IN (0, 1))')
      if (!columns.has('show_check_items')) this.db.exec('ALTER TABLE view_preferences ADD COLUMN show_check_items INTEGER NOT NULL DEFAULT 1 CHECK(show_check_items IN (0, 1))')
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (11, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 12) this.db.transaction(() => {
      this.db.exec(`
        CREATE TABLE assets_v12 (
          id TEXT PRIMARY KEY,
          kind TEXT NOT NULL CHECK(kind IN ('attachment','font','background','avatar')),
          relative_path TEXT NOT NULL UNIQUE,
          original_name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size INTEGER NOT NULL,
          sha256 TEXT NOT NULL,
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL
        );
        INSERT INTO assets_v12 SELECT id, kind, relative_path, original_name, mime_type, size, sha256, metadata_json, created_at FROM assets;
        CREATE TABLE task_attachments_v12 (
          id TEXT PRIMARY KEY,
          task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
          asset_id TEXT NOT NULL REFERENCES assets_v12(id) ON DELETE RESTRICT,
          name TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        INSERT INTO task_attachments_v12 SELECT id, task_id, asset_id, name, created_at FROM task_attachments;
        DROP TABLE task_attachments;
        DROP TABLE assets;
        ALTER TABLE assets_v12 RENAME TO assets;
        ALTER TABLE task_attachments_v12 RENAME TO task_attachments;
        CREATE INDEX idx_task_attachments_task ON task_attachments(task_id, created_at);
        CREATE INDEX idx_assets_kind ON assets(kind, created_at);
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (12, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 13) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE filters ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1));
        DROP INDEX IF EXISTS idx_filters_position;
        CREATE INDEX idx_filters_pinned_position ON filters(pinned DESC, position);
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (13, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 14) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE view_preferences ADD COLUMN date_display_mode TEXT NOT NULL DEFAULT 'task-time'
          CHECK(date_display_mode IN ('task-time', 'countdown'));
        CREATE TABLE list_activities (
          id TEXT PRIMARY KEY,
          list_id TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
          task_id TEXT NOT NULL,
          task_title TEXT NOT NULL,
          actor_name TEXT NOT NULL,
          action TEXT NOT NULL CHECK(action IN ('created','completed','deleted','restored','abandoned')),
          occurred_at TEXT NOT NULL
        );
        CREATE INDEX idx_list_activities_list_time ON list_activities(list_id, occurred_at DESC, id DESC);
      `)
      const profileRow = this.db.prepare("SELECT value FROM settings WHERE key = 'profile'").get() as { value: string } | undefined
      const profile = profileRow ? safeJson<ProfileSettingsDTO>(profileRow.value, { nickname: '', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: null }) : undefined
      const actorName = profile?.nickname?.trim() || '我'
      const insert = this.db.prepare(`
        INSERT OR IGNORE INTO list_activities(id, list_id, task_id, task_title, actor_name, action, occurred_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      const tasks = this.db.prepare('SELECT id, list_id, title, created_at, completed_at, deleted_at, abandoned_at FROM tasks').all() as Array<{
        id: string; list_id: string; title: string; created_at: string; completed_at: string | null; deleted_at: string | null; abandoned_at: string | null
      }>
      for (const task of tasks) {
        insert.run(`backfill-created-${task.id}`, task.list_id, task.id, task.title, actorName, 'created', task.created_at)
        if (task.completed_at && !task.abandoned_at) insert.run(`backfill-completed-${task.id}`, task.list_id, task.id, task.title, actorName, 'completed', task.completed_at)
        if (task.deleted_at) insert.run(`backfill-deleted-${task.id}`, task.list_id, task.id, task.title, actorName, 'deleted', task.deleted_at)
        if (task.abandoned_at) insert.run(`backfill-abandoned-${task.id}`, task.list_id, task.id, task.title, actorName, 'abandoned', task.abandoned_at)
      }
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (14, ?)').run(new Date().toISOString())
    })()
    if (this.schemaVersion() < 15) this.db.transaction(() => {
      this.db.exec(`
        ALTER TABLE view_preferences ADD COLUMN timeline_scale TEXT NOT NULL DEFAULT 'day'
          CHECK(timeline_scale IN ('day', 'week'));
      `)
      this.db.prepare('INSERT INTO schema_migrations(version, applied_at) VALUES (15, ?)').run(new Date().toISOString())
    })()
  }

  private ensureCurrentColumns(): void {
    if (!this.tableExists('task_occurrences')) return
    const columns = new Set((this.db.pragma('table_info(task_occurrences)') as Array<{ name: string }>).map((column) => column.name))
    if (!columns.has('override_all_day')) this.db.exec('ALTER TABLE task_occurrences ADD COLUMN override_all_day INTEGER CHECK(override_all_day IN (0,1))')
    if (!columns.has('override_local_date')) this.db.exec('ALTER TABLE task_occurrences ADD COLUMN override_local_date TEXT')
  }

  private ensureCurrentIndexes(): void {
    if (this.schemaVersion() < 3) return
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_lists_folder_position ON lists(folder_id, position);
      CREATE INDEX IF NOT EXISTS idx_lists_archived_pinned_position ON lists(archived_at, pinned DESC, position);
      CREATE INDEX IF NOT EXISTS idx_tasks_parent_position ON tasks(parent_task_id, position);
      CREATE INDEX IF NOT EXISTS idx_tasks_section_status ON tasks(section_id, status, position);
      CREATE INDEX IF NOT EXISTS idx_tasks_list_section_status ON tasks(list_id, section_id, status, position);
      CREATE INDEX IF NOT EXISTS idx_notes_section_status ON notes(section_id, status, position);
      CREATE INDEX IF NOT EXISTS idx_tags_parent_position ON tags(parent_tag_id, pinned DESC, position);
      CREATE INDEX IF NOT EXISTS idx_task_tags_task_position ON task_tags(task_id, position);
      CREATE INDEX IF NOT EXISTS idx_task_tags_tag_task ON task_tags(tag_id, task_id);
      CREATE INDEX IF NOT EXISTS idx_check_items_task_position ON check_items(task_id, position);
      CREATE INDEX IF NOT EXISTS idx_filters_pinned_position ON filters(pinned DESC, position);
    `)
    if (this.tableExists('list_activities')) this.db.exec('CREATE INDEX IF NOT EXISTS idx_list_activities_list_time ON list_activities(list_id, occurred_at DESC, id DESC)')
  }

  private tableExists(name: string): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name))
  }

  integrityCheck(): boolean {
    return !this.recoveryRequired && this.db.pragma('integrity_check', { simple: true }) === 'ok'
  }

  requiresRecovery(): boolean {
    return this.recoveryRequired
  }

  enterRecoveryMode(): void { this.recoveryRequired = true }

  schemaVersion(): number {
    const row = this.db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get() as { version: number | null }
    return row.version ?? 1
  }

  async backupTo(destination: string): Promise<void> {
    await this.db.backup(destination)
  }

  close(): void {
    this.db.close()
  }

  getLists(includeArchived = false): { folders: FolderDTO[]; lists: ListDTO[]; smartCounts: SmartListCountsDTO } {
    const folders = this.db.prepare('SELECT id, name, position FROM folders ORDER BY position').all() as FolderDTO[]
    const rows = this.db.prepare(`
      SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position, l.pinned, l.archived_at,
             l.view_type, l.content_type, l.smart_visibility,
             (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active') AS task_count,
             (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active') AS note_count,
             CASE l.content_type
               WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
               WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                  + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
             END AS item_count
      FROM lists l ${includeArchived ? '' : 'WHERE l.archived_at IS NULL'}
      ORDER BY l.pinned DESC, l.position
    `).all() as Row[]
    const lists = rows.map(hydrateList)
    const counts = this.db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'active' AND EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.archived_at IS NULL AND l.smart_visibility = 'all')) AS all_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'active' AND ${taskRangeStartSql()} <= date('now', 'localtime') AND EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.archived_at IS NULL AND l.smart_visibility = 'all')) AS today_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'active' AND ${taskRangeStartSql()} <= date('now', '+1 day', 'localtime') AND ${taskRangeEndSql()} >= date('now', '+1 day', 'localtime') AND EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.archived_at IS NULL AND l.smart_visibility = 'all')) AS tomorrow_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'active' AND ${taskRangeStartSql()} <= date('now', '+7 days', 'localtime') AND EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.archived_at IS NULL AND l.smart_visibility = 'all')) AS next7_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'completed' AND t.abandoned_at IS NULL) AS completed_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'completed' AND t.abandoned_at IS NOT NULL) AS abandoned_count,
        (SELECT COUNT(*) FROM tasks t WHERE t.status = 'deleted') + (SELECT COUNT(*) FROM notes n WHERE n.status = 'deleted') AS trash_count
    `).get() as Row
    const inbox = lists.find((list) => list.id === 'inbox')
    return {
      folders,
      lists,
      smartCounts: {
        inbox: inbox?.itemCount ?? 0,
        today: Number(counts.today_count),
        tomorrow: Number(counts.tomorrow_count),
        next7: Number(counts.next7_count),
        all: Number(counts.all_count),
        completed: Number(counts.completed_count),
        abandoned: Number(counts.abandoned_count),
        trash: Number(counts.trash_count)
      }
    }
  }

  createList(input: CreateListInput): ListDTO {
    const config = { ...input, name: input.name.trim() }
    this.validateListConfiguration(config, false)
    const id = randomUUID()
    const position = Date.now()
    this.db.prepare(`
      INSERT INTO lists(id, folder_id, name, color, icon, system, position, created_at, view_type, content_type, smart_visibility)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(id, config.folderId, config.name, config.color, config.icon, position, new Date().toISOString(), config.viewType, config.contentType, config.smartVisibility)
    return this.getList(id)
  }

  updateList(id: string, patch: UpdateListInput): ListDTO {
    const current = this.getList(id)
    if (current.system) throw new AppException('VALIDATION_ERROR', '系统清单不能编辑')
    const next = {
      name: patch.name?.trim() ?? current.name,
      folderId: patch.folderId === undefined ? current.folderId : patch.folderId,
      color: patch.color ?? current.color,
      icon: patch.icon ?? normalizeListIcon(current.icon),
      viewType: patch.viewType ?? current.viewType,
      contentType: patch.contentType ?? current.contentType,
      smartVisibility: patch.smartVisibility ?? current.smartVisibility,
      position: patch.position ?? current.position
    }
    this.validateListConfiguration(next, current.contentType === 'mixed' && next.contentType === 'mixed')
    if (next.contentType !== current.contentType) this.assertListCanChangeType(id, next.contentType)
    this.db.transaction(() => {
      this.db.prepare(`
        UPDATE lists
        SET name = ?, folder_id = ?, color = ?, icon = ?, view_type = ?, content_type = ?, smart_visibility = ?, position = ?
        WHERE id = ?
      `).run(next.name, next.folderId, next.color, next.icon, next.viewType, next.contentType, next.smartVisibility, next.position, id)
      if (patch.viewType !== undefined) this.db.prepare("UPDATE view_preferences SET layout = ? WHERE scope_type = 'list' AND scope_id = ?").run(next.viewType, id)
      if (next.contentType !== 'task') this.db.prepare(`
        UPDATE view_preferences SET layout = 'list',
          group_mode = CASE WHEN group_mode IN ('none', 'custom', 'tag') THEN group_mode ELSE 'none' END,
          sort_mode = CASE WHEN sort_mode IN ('manual', 'title', 'created') THEN sort_mode ELSE 'manual' END
        WHERE scope_type = 'list' AND scope_id = ?
      `).run(id)
    })()
    return this.getList(id)
  }

  pinList(id: string, pinned: boolean): ListDTO {
    const list = this.getList(id)
    if (list.system) throw new AppException('VALIDATION_ERROR', '系统清单不能置顶')
    if (list.archivedAt) throw new AppException('VALIDATION_ERROR', '已归档清单不能置顶')
    this.db.prepare('UPDATE lists SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, id)
    return this.getList(id)
  }

  duplicateList(id: string): ListDTO {
    const source = this.getList(id)
    if (source.system) throw new AppException('VALIDATION_ERROR', '系统清单不能复制')
    if (source.archivedAt) throw new AppException('VALIDATION_ERROR', '已归档清单不能复制')
    return this.createList({
      name: `${source.name} 副本`,
      folderId: source.folderId,
      color: source.color,
      icon: isCustomListIcon(source.icon) ? source.icon : 'list',
      viewType: source.viewType,
      contentType: source.contentType === 'mixed' ? 'task' : source.contentType,
      smartVisibility: source.smartVisibility
    })
  }

  archiveList(id: string): ListDTO {
    const list = this.getList(id)
    if (list.system) throw new AppException('VALIDATION_ERROR', '系统清单不能归档')
    if (!list.archivedAt) this.db.prepare('UPDATE lists SET archived_at = ? WHERE id = ?').run(new Date().toISOString(), id)
    return this.getList(id)
  }

  restoreList(id: string): ListDTO {
    const list = this.getList(id)
    if (list.system) throw new AppException('VALIDATION_ERROR', '系统清单不能恢复')
    this.db.prepare('UPDATE lists SET archived_at = NULL WHERE id = ?').run(id)
    return this.getList(id)
  }

  private getList(id: string): ListDTO {
    const row = this.db.prepare(`
      SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position, l.pinned, l.archived_at,
             l.view_type, l.content_type, l.smart_visibility,
             CASE l.content_type
               WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
               WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                  + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
             END AS item_count
      FROM lists l WHERE l.id = ?
    `).get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    return hydrateList(row)
  }

  private validateListConfiguration(config: {
    name: string
    folderId: string | null
    color: string
    icon: unknown
    viewType: ListViewType
    contentType: ListContentType
    smartVisibility: SmartVisibility
  }, allowMixed: boolean): void {
    if (!config.name) throw new AppException('VALIDATION_ERROR', '清单名称不能为空')
    if (!/^#[0-9A-Fa-f]{6}$/.test(config.color)) throw new AppException('VALIDATION_ERROR', '清单颜色格式不正确')
    if (!isCustomListIcon(config.icon)) throw new AppException('VALIDATION_ERROR', '清单图标不受支持')
    if (config.folderId && !this.db.prepare('SELECT 1 FROM folders WHERE id = ?').get(config.folderId)) throw new AppException('NOT_FOUND', '文件夹不存在')
    if (config.contentType === 'mixed' && !allowMixed) throw new AppException('VALIDATION_ERROR', '不能新建混合清单')
    if (config.contentType !== 'task' && config.viewType !== 'list') throw new AppException('VALIDATION_ERROR', '笔记或兼容清单只能使用列表视图')
    if (config.contentType === 'note' && config.smartVisibility !== 'all') throw new AppException('VALIDATION_ERROR', '笔记清单不能设置智能视图范围')
  }

  private assertListCanChangeType(id: string, contentType: ListContentType): void {
    if (contentType === 'task' && this.db.prepare('SELECT 1 FROM notes WHERE list_id = ? LIMIT 1').get(id)) {
      throw new AppException('VALIDATION_ERROR', '清单仍包含笔记，请先恢复并移动回收站内容，或清空回收站')
    }
    if (contentType === 'note' && this.db.prepare('SELECT 1 FROM tasks WHERE list_id = ? LIMIT 1').get(id)) {
      throw new AppException('VALIDATION_ERROR', '清单仍包含任务，请先恢复并移动回收站内容，或清空回收站')
    }
  }

  private assertListAccepts(id: string, kind: 'task' | 'note'): void {
    const row = this.db.prepare('SELECT content_type FROM lists WHERE id = ?').get(id) as { content_type: ListContentType } | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    if (row.content_type !== 'mixed' && row.content_type !== kind) throw new AppException('VALIDATION_ERROR', kind === 'task' ? '目标清单仅允许笔记' : '目标清单仅允许任务')
  }

  createFolder(name: string): FolderDTO {
    const trimmed = name.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '文件夹名称不能为空')
    const folder = { id: randomUUID(), name: trimmed, position: Date.now() }
    this.db.prepare('INSERT INTO folders(id, name, position, created_at) VALUES (?, ?, ?, ?)')
      .run(folder.id, folder.name, folder.position, new Date().toISOString())
    return folder
  }

  updateFolder(id: string, patch: Partial<Pick<FolderDTO, 'name' | 'position'>>): FolderDTO {
    const current = this.getFolder(id)
    const name = patch.name?.trim() ?? current.name
    if (!name) throw new AppException('VALIDATION_ERROR', '文件夹名称不能为空')
    this.db.prepare('UPDATE folders SET name = ?, position = ? WHERE id = ?').run(name, patch.position ?? current.position, id)
    return this.getFolder(id)
  }

  dissolveFolder(id: string): void {
    this.getFolder(id)
    this.db.transaction(() => {
      this.db.prepare('UPDATE lists SET folder_id = NULL WHERE folder_id = ?').run(id)
      this.db.prepare("DELETE FROM view_preferences WHERE scope_type = 'folder' AND scope_id = ?").run(id)
      this.db.prepare('DELETE FROM folders WHERE id = ?').run(id)
    })()
  }

  reorderFolders(ids: string[]): FolderDTO[] {
    this.assertExactOrder(ids, this.db.prepare('SELECT id FROM folders').all() as Array<{ id: string }>, '文件夹')
    const update = this.db.prepare('UPDATE folders SET position = ? WHERE id = ?')
    this.db.transaction(() => ids.forEach((id, index) => update.run(index, id)))()
    return this.getLists().folders
  }

  private getFolder(id: string): FolderDTO {
    const row = this.db.prepare('SELECT id, name, position FROM folders WHERE id = ?').get(id) as FolderDTO | undefined
    if (!row) throw new AppException('NOT_FOUND', '文件夹不存在')
    return row
  }

  getSections(listId: string): SectionDTO[] {
    if (!this.db.prepare('SELECT 1 FROM lists WHERE id = ?').get(listId)) throw new AppException('NOT_FOUND', '清单不存在')
    return (this.db.prepare('SELECT id, list_id, name, position FROM sections WHERE list_id = ? ORDER BY position').all(listId) as Row[])
      .map(hydrateSection)
  }

  createSection(listId: string, name: string): SectionDTO {
    if (!this.db.prepare('SELECT 1 FROM lists WHERE id = ?').get(listId)) throw new AppException('NOT_FOUND', '清单不存在')
    const trimmed = name.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '栏目名称不能为空')
    const section = { id: randomUUID(), listId, name: trimmed, position: Date.now() }
    this.db.prepare('INSERT INTO sections(id, list_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(section.id, listId, section.name, section.position, new Date().toISOString())
    return section
  }

  updateSection(id: string, patch: Partial<Pick<SectionDTO, 'name' | 'position'>>): SectionDTO {
    const current = this.getSection(id)
    const name = patch.name?.trim() ?? current.name
    if (!name) throw new AppException('VALIDATION_ERROR', '栏目名称不能为空')
    this.db.prepare('UPDATE sections SET name = ?, position = ? WHERE id = ?').run(name, patch.position ?? current.position, id)
    return this.getSection(id)
  }

  moveSection(id: string, targetListId: string): SectionDTO {
    const current = this.getSection(id)
    if (current.listId === targetListId) return current
    const target = this.db.prepare('SELECT content_type FROM lists WHERE id = ?').get(targetListId) as { content_type: ListContentType } | undefined
    if (!target) throw new AppException('NOT_FOUND', '目标清单不存在')
    const hasTasks = Boolean(this.db.prepare('SELECT 1 FROM tasks WHERE section_id = ? LIMIT 1').get(id))
    const hasNotes = Boolean(this.db.prepare('SELECT 1 FROM notes WHERE section_id = ? LIMIT 1').get(id))
    if (hasTasks && target.content_type === 'note') throw new AppException('VALIDATION_ERROR', '目标清单仅支持笔记')
    if (hasNotes && target.content_type === 'task') throw new AppException('VALIDATION_ERROR', '目标清单仅支持任务')
    const now = new Date().toISOString()
    this.db.transaction(() => {
      this.db.prepare('UPDATE sections SET list_id = ?, position = ? WHERE id = ?').run(targetListId, Date.now(), id)
      this.db.prepare('UPDATE tasks SET list_id = ?, revision = revision + 1, updated_at = ? WHERE section_id = ?').run(targetListId, now, id)
      this.db.prepare('UPDATE notes SET list_id = ?, revision = revision + 1, updated_at = ? WHERE section_id = ?').run(targetListId, now, id)
    })()
    return this.getSection(id)
  }

  removeSection(id: string): void {
    this.getSection(id)
    this.db.transaction(() => {
      this.db.prepare('UPDATE tasks SET section_id = NULL, revision = revision + 1, updated_at = ? WHERE section_id = ?').run(new Date().toISOString(), id)
      this.db.prepare('UPDATE notes SET section_id = NULL, revision = revision + 1, updated_at = ? WHERE section_id = ?').run(new Date().toISOString(), id)
      this.db.prepare('DELETE FROM sections WHERE id = ?').run(id)
    })()
  }

  reorderSections(listId: string, ids: string[]): SectionDTO[] {
    const rows = this.db.prepare('SELECT id FROM sections WHERE list_id = ?').all(listId) as Array<{ id: string }>
    this.assertExactOrder(ids, rows, '栏目')
    const update = this.db.prepare('UPDATE sections SET position = ? WHERE id = ? AND list_id = ?')
    this.db.transaction(() => ids.forEach((id, index) => update.run(index, id, listId)))()
    return this.getSections(listId)
  }

  private getSection(id: string): SectionDTO {
    const row = this.db.prepare('SELECT id, list_id, name, position FROM sections WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '栏目不存在')
    return hydrateSection(row)
  }

  removeList(id: string): void {
    const row = this.db.prepare('SELECT system FROM lists WHERE id = ?').get(id) as { system: number } | undefined
    if (!row) throw new AppException('NOT_FOUND', '清单不存在')
    if (row.system) throw new AppException('VALIDATION_ERROR', '系统清单不能删除')
    this.db.transaction(() => {
      const now = new Date().toISOString()
      this.db.prepare(`
        UPDATE tasks SET list_id = 'inbox', section_id = NULL,
          status_before_delete = CASE WHEN status = 'deleted' THEN status_before_delete ELSE status END,
          status = 'deleted', deleted_at = COALESCE(deleted_at, ?), revision = revision + 1, updated_at = ?
        WHERE list_id = ?
      `).run(now, now, id)
      this.db.prepare(`
        UPDATE notes SET list_id = 'inbox', section_id = NULL, status = 'deleted',
          deleted_at = COALESCE(deleted_at, ?), revision = revision + 1, updated_at = ? WHERE list_id = ?
      `).run(now, now, id)
      this.db.prepare("DELETE FROM view_preferences WHERE scope_type = 'list' AND scope_id = ?").run(id)
      this.db.prepare('DELETE FROM lists WHERE id = ?').run(id)
      if (this.getSettings().defaultListId === id) {
        this.db.prepare(`INSERT INTO settings(key, value) VALUES ('defaultListId', '"inbox"') ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run()
      }
    })()
  }

  getTags(): TagDTO[] {
    const tags = (this.db.prepare('SELECT id, name, color, icon, parent_tag_id, position, pinned FROM tags').all() as Row[]).map(hydrateTag)
    const compare = (left: TagDTO, right: TagDTO) => Number(right.pinned) - Number(left.pinned) || left.position - right.position || left.name.localeCompare(right.name)
    const roots = tags.filter((tag) => !tag.parentTagId).sort(compare)
    const ordered = roots.flatMap((root) => [root, ...tags.filter((tag) => tag.parentTagId === root.id).sort(compare)])
    const included = new Set(ordered.map((tag) => tag.id))
    return [...ordered, ...tags.filter((tag) => !included.has(tag.id)).sort(compare)]
  }

  createTag(name: string, color = '#64748B', parentTagId: string | null = null, icon: string | null = null): TagDTO {
    const trimmed = name.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '标签名称不能为空')
    this.assertTagParent(null, parentTagId)
    const tag = { id: randomUUID(), name: trimmed, color, icon, parentTagId, position: Date.now(), pinned: false }
    try {
      this.db.prepare('INSERT INTO tags(id, name, color, icon, parent_tag_id, position, pinned, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
        .run(tag.id, tag.name, tag.color, tag.icon, tag.parentTagId, tag.position, new Date().toISOString())
      return tag
    } catch {
      const existing = this.db.prepare('SELECT id, name, color, icon, parent_tag_id, position, pinned FROM tags WHERE name = ? COLLATE NOCASE').get(tag.name) as Row | undefined
      if (existing) return hydrateTag(existing)
      throw new AppException('DATABASE_ERROR', '标签创建失败')
    }
  }

  updateTag(id: string, patch: Partial<Pick<TagDTO, 'name' | 'color' | 'icon' | 'parentTagId' | 'position' | 'pinned'>>): TagDTO {
    const current = this.getTag(id)
    const name = patch.name?.trim() ?? current.name
    if (!name) throw new AppException('VALIDATION_ERROR', '标签名称不能为空')
    const parentTagId = patch.parentTagId === undefined ? current.parentTagId : patch.parentTagId
    this.assertTagParent(id, parentTagId)
    try {
      this.db.prepare('UPDATE tags SET name = ?, color = ?, icon = ?, parent_tag_id = ?, position = ?, pinned = ? WHERE id = ?')
        .run(name, patch.color ?? current.color, patch.icon === undefined ? current.icon : patch.icon, parentTagId, patch.position ?? current.position, (patch.pinned ?? current.pinned) ? 1 : 0, id)
    } catch {
      throw new AppException('VALIDATION_ERROR', '标签名称已存在')
    }
    return this.getTag(id)
  }

  removeTag(id: string): void {
    this.getTag(id)
    this.db.transaction(() => {
      const settings = this.getSettings()
      const defaultTagIds = (settings.defaultTagIds ?? []).filter((tagId) => tagId !== id)
      if (defaultTagIds.length !== (settings.defaultTagIds ?? []).length) {
        this.db.prepare(`INSERT INTO settings(key, value) VALUES ('defaultTagIds', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
          .run(JSON.stringify(defaultTagIds))
      }
      this.db.prepare('UPDATE tags SET parent_tag_id = NULL WHERE parent_tag_id = ?').run(id)
      this.db.prepare('DELETE FROM tags WHERE id = ?').run(id)
    })()
  }

  mergeTags(sourceId: string, targetId: string): TagDTO {
    if (sourceId === targetId) throw new AppException('VALIDATION_ERROR', '请选择不同的目标标签')
    const source = this.getTag(sourceId)
    const target = this.getTag(targetId)
    this.db.transaction(() => {
      const filters = this.getFilters()
      const targetWasChild = target.parentTagId === source.id
      if (targetWasChild) this.db.prepare('UPDATE tags SET parent_tag_id = ? WHERE id = ?').run(source.parentTagId, target.id)
      const childParentId = targetWasChild || !target.parentTagId ? target.id : target.parentTagId
      this.db.prepare('UPDATE tags SET parent_tag_id = ? WHERE parent_tag_id = ? AND id <> ?').run(childParentId, source.id, target.id)

      this.db.prepare('INSERT OR IGNORE INTO task_tags(task_id, tag_id, position) SELECT task_id, ?, position FROM task_tags WHERE tag_id = ?').run(target.id, source.id)
      this.db.prepare('DELETE FROM task_tags WHERE tag_id = ?').run(source.id)
      this.db.prepare('INSERT OR IGNORE INTO note_tags(note_id, tag_id) SELECT note_id, ? FROM note_tags WHERE tag_id = ?').run(target.id, source.id)
      this.db.prepare('DELETE FROM note_tags WHERE tag_id = ?').run(source.id)

      const settings = this.getSettings()
      const defaultTagIds = [...new Set((settings.defaultTagIds ?? []).map((id) => id === source.id ? target.id : id))]
      this.db.prepare(`INSERT INTO settings(key, value) VALUES ('defaultTagIds', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(JSON.stringify(defaultTagIds))
      const updateFilter = this.db.prepare('UPDATE filters SET expression_json = ?, updated_at = ? WHERE id = ?')
      for (const filter of filters) {
        const expression = replaceTagInFilterExpression(filter.expression, source.id, target.id)
        if (expression !== filter.expression) updateFilter.run(JSON.stringify(expression), new Date().toISOString(), filter.id)
      }
      this.db.prepare("DELETE FROM view_preferences WHERE scope_type = 'tag' AND scope_id = ?").run(source.id)
      this.db.prepare('DELETE FROM tags WHERE id = ?').run(source.id)
    })()
    return this.getTag(target.id)
  }

  reorderTags(parentTagId: string | null, ids: string[]): TagDTO[] {
    if (parentTagId) this.getTag(parentTagId)
    const rows = this.db.prepare('SELECT id FROM tags WHERE parent_tag_id IS ?').all(parentTagId) as Array<{ id: string }>
    this.assertExactOrder(ids, rows, '标签')
    const update = this.db.prepare('UPDATE tags SET position = ? WHERE id = ?')
    this.db.transaction(() => ids.forEach((id, index) => update.run(index, id)))()
    return this.getTags()
  }

  private getTag(id: string): TagDTO {
    const row = this.db.prepare('SELECT id, name, color, icon, parent_tag_id, position, pinned FROM tags WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '标签不存在')
    return hydrateTag(row)
  }

  private assertTagParent(id: string | null, parentTagId: string | null): void {
    if (!parentTagId) return
    if (id === parentTagId) throw new AppException('VALIDATION_ERROR', '标签不能成为自己的父标签')
    const parent = this.getTag(parentTagId)
    if (parent.parentTagId) throw new AppException('VALIDATION_ERROR', '标签最多支持两级')
    if (id && this.db.prepare('SELECT 1 FROM tags WHERE parent_tag_id = ? LIMIT 1').get(id)) throw new AppException('VALIDATION_ERROR', '包含子标签的标签不能再成为子标签')
  }

  listTasks(query: TaskQuery = {}): TaskDTO[] {
    const where: string[] = []
    const params: unknown[] = []
    const scope = query.scope ?? { kind: 'smart', view: 'all' }
    this.assertScopeExists(scope)
    const view = scope.kind === 'smart' ? scope.view : 'all'
    const includeCompleted = query.includeCompleted === true && view !== 'completed' && view !== 'trash'

    let filterExpression: FilterExpression | null = null
    if (scope.kind === 'filter') filterExpression = this.getFilter(scope.filterId).expression
    if (view === 'completed') where.push(`t.status = 'completed' AND t.abandoned_at IS NULL`)
    else if (view === 'abandoned') where.push(`t.status = 'completed' AND t.abandoned_at IS NOT NULL`)
    else if (view === 'trash') where.push(`t.status = 'deleted'`)
    else if (filterExpression && filterContainsStatus(filterExpression)) { /* expression owns status */ }
    else if (includeCompleted) where.push(`(t.status = 'active' OR (t.status = 'completed' AND t.abandoned_at IS NULL))`)
    else where.push(`t.status = 'active'`)

    if (view === 'inbox') where.push(`t.list_id = 'inbox'`)
    if (view === 'today') where.push(`${taskRangeStartSql()} <= date('now', 'localtime')`)
    if (view === 'tomorrow') where.push(`${taskRangeStartSql()} <= date('now', '+1 day', 'localtime') AND ${taskRangeEndSql()} >= date('now', '+1 day', 'localtime')`)
    if (view === 'next7') where.push(`${taskRangeStartSql()} <= date('now', '+7 days', 'localtime')`)
    if (scope.kind === 'smart' && ['all', 'today', 'tomorrow', 'next7', 'quadrant', 'calendar'].includes(view)) {
      where.push(`EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.archived_at IS NULL AND l.smart_visibility = 'all')`)
    }
    if (scope.kind === 'list') { where.push('t.list_id = ?'); params.push(scope.listId) }
    if (scope.kind === 'folder') { where.push('EXISTS (SELECT 1 FROM lists l WHERE l.id = t.list_id AND l.folder_id = ?)'); params.push(scope.folderId) }
    if (scope.kind === 'tag') { where.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)'); params.push(scope.tagId) }
    if (filterExpression) {
      const compiled = compileFilterExpression(filterExpression)
      where.push(compiled.sql)
      params.push(...compiled.params)
    }
    if (query.search?.trim()) { where.push('(t.title LIKE ? OR t.description_text LIKE ?)'); params.push(`%${query.search.trim()}%`, `%${query.search.trim()}%`) }

    const order = sortClause(query.sort ?? 'manual', query.direction ?? 'asc')
    const ordered = includeCompleted
      ? `CASE WHEN t.status = 'active' THEN 0 ELSE 1 END,
         CASE WHEN t.status = 'completed' THEN t.completed_at END DESC,
         CASE WHEN t.status = 'completed' THEN t.updated_at END DESC,
         CASE WHEN t.status = 'completed' THEN t.id END ASC,
         t.pinned DESC, ${order}`
      : `t.pinned DESC, ${order}`
    const limit = Math.min(Math.max(query.limit ?? 1000, 1), 10000)
    const offset = Math.max(query.offset ?? 0, 0)
    const rows = this.db.prepare(`SELECT t.* FROM tasks t WHERE ${where.join(' AND ')} ORDER BY ${ordered} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as Row[]
    return rows.map((row) => this.hydrateTask(row))
  }

  getTask(id: string): TaskDTO {
    const row = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '任务不存在')
    return this.hydrateTask(row)
  }

  createTask(input: CreateTaskInput): TaskDTO {
    const id = randomUUID()
    const now = new Date().toISOString()
    const settings = this.getSettings()
    const timezone = input.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
    const scheduleSpecified = ['startAt', 'dueAt', 'localDate', 'allDay'].some((key) => Object.prototype.hasOwnProperty.call(input, key))
    const defaultDay = !scheduleSpecified && !input.startAt && !input.dueAt && !input.localDate
      ? settings.defaultDate === 'today' ? dateToLocalKey(new Date())
        : settings.defaultDate === 'tomorrow' ? addLocalDays(dateToLocalKey(new Date()), 1) : null
      : null
    const localDate = input.localDate ?? defaultDay
    const allDay = Boolean(localDate) || Boolean(input.allDay)
    const startAt = localDate ? null : input.startAt ?? null
    const dueAt = input.dueAt
      ? localDate && input.startAt ? allDayDueAtFromExclusiveEnd(localDate, input.startAt, input.dueAt, timezone) : input.dueAt
      : (localDate
      ? localDateToEndIso(localDate, timezone)
      : startAt && settings.defaultDurationMinutes
        ? new Date(new Date(startAt).getTime() + settings.defaultDurationMinutes * 60_000).toISOString()
        : null)
    assertTaskSchedule(allDay, localDate, startAt, dueAt)
    const defaultReminderMinutes = (allDay ? settings.defaultAllDayReminderMinutes : settings.defaultTimedReminderMinutes) ?? settings.defaultReminderMinutes
    const reminders = input.reminders ?? (defaultReminderMinutes !== null && defaultReminderMinutes !== undefined && dueAt
      ? [{ offsetMinutes: defaultReminderMinutes, triggerAt: null }]
      : undefined)
    const tags = input.tags ?? settings.defaultTagIds ?? []
    let listId = input.listId ?? settings.defaultListId ?? 'inbox'
    let sectionId = input.sectionId ?? null
    const parentTaskId = input.parentTaskId ?? null
    if (parentTaskId) {
      const parent = this.getTask(parentTaskId)
      if (this.taskDepth(parentTaskId) + 2 > 5) throw new AppException('VALIDATION_ERROR', '任务最多支持五级')
      if (input.listId !== undefined && input.listId !== parent.listId) throw new AppException('VALIDATION_ERROR', '父子任务必须位于同一清单')
      if (input.sectionId !== undefined && input.sectionId !== parent.sectionId) throw new AppException('VALIDATION_ERROR', '父子任务必须位于同一栏目')
      listId = parent.listId
      sectionId = parent.sectionId
    }
    this.assertListAccepts(listId, 'task')
    this.assertSectionBelongsToList(sectionId, listId)
    this.db.transaction(() => {
      const firstPosition = this.db.prepare(`
        SELECT MIN(position) AS position FROM tasks
        WHERE list_id = ? AND status <> 'deleted'
          AND (parent_task_id = ? OR (? IS NULL AND parent_task_id IS NULL))
          AND (section_id = ? OR (? IS NULL AND section_id IS NULL))
      `).get(listId, parentTaskId, parentTaskId, sectionId, sectionId) as { position: number | null }
      const position = settings.defaultTaskPosition === 'top' ? (firstPosition.position ?? Date.now()) - 1 : Date.now()
      this.db.prepare(`
        INSERT INTO tasks(id, list_id, parent_task_id, section_id, title, description_json, description_text, priority, start_at, due_at, all_day, local_date, timezone, repeat_rule, estimated_focus_minutes, position, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        listId,
        parentTaskId,
        sectionId,
        input.title.trim(),
        JSON.stringify(input.description ?? EMPTY_DOCUMENT),
        input.descriptionText ?? '',
        input.priority ?? settings.defaultPriority ?? 'none',
        startAt,
        dueAt,
        allDay ? 1 : 0,
        localDate,
        timezone,
        input.repeatRule ? JSON.stringify(input.repeatRule) : null,
        input.estimatedFocusMinutes ?? null,
        position,
        now,
        now
      )
      this.replaceTaskRelations(id, tags, reminders)
      if (input.checkItems) {
        const insert = this.db.prepare('INSERT INTO check_items(id, task_id, title, completed, position, due_at, reminder_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        for (const item of input.checkItems) insert.run(randomUUID(), id, item.title.trim(), item.completed ? 1 : 0, item.position, item.dueAt ?? null, item.reminderAt ?? null)
      }
      this.syncTaskFts(id, input.title.trim(), input.descriptionText ?? '')
      this.recordListActivity({ id, listId, title: input.title.trim() }, 'created', now)
    })()
    return this.getTask(id)
  }

  duplicateTask(id: string): TaskDTO {
    const source = this.getTask(id)
    if (source.status === 'deleted') throw new AppException('VALIDATION_ERROR', '不能复制回收站任务')
    const duplicateOne = (task: TaskDTO, parentTaskId: string | null): TaskDTO => {
      const created = this.createTask({
        title: task.title,
        listId: task.listId,
        parentTaskId,
        sectionId: task.sectionId,
        description: task.description,
        descriptionText: task.descriptionText,
        priority: task.priority,
        startAt: task.startAt,
        dueAt: task.dueAt,
        allDay: task.allDay,
        localDate: task.localDate,
        timezone: task.timezone,
        repeatRule: task.repeatRule,
        estimatedFocusMinutes: task.estimatedFocusMinutes,
        tags: task.tags.map((tag) => tag.id),
        checkItems: task.checkItems.map((item) => ({ title: item.title, completed: item.completed, position: item.position, dueAt: item.dueAt, reminderAt: item.reminderAt })),
        reminders: task.reminders.map((item) => ({ offsetMinutes: item.offsetMinutes, triggerAt: item.triggerAt }))
      })
      if (task.pinned) this.db.prepare('UPDATE tasks SET pinned = 1 WHERE id = ?').run(created.id)
      for (const attachment of task.attachments ?? []) {
        this.db.prepare('INSERT INTO task_attachments(id, task_id, asset_id, name, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(randomUUID(), created.id, attachment.assetId, attachment.name, new Date().toISOString())
      }
      const children = (this.db.prepare("SELECT id FROM tasks WHERE parent_task_id = ? AND status <> 'deleted' ORDER BY position, id").all(task.id) as Array<{ id: string }>)
        .map((row) => this.getTask(row.id))
      for (const child of children) duplicateOne(child, created.id)
      return this.getTask(created.id)
    }
    return this.db.transaction(() => duplicateOne(source, source.parentTaskId))()
  }

  convertTaskToNote(id: string, expectedRevision: number): NoteDTO {
    const task = this.getTask(id)
    if (task.status !== 'active') throw new AppException('VALIDATION_ERROR', '只能转换未完成任务')
    if (task.revision !== expectedRevision) throw new AppException('CONFLICT', '任务已在其他操作中更新，请重试')
    if (this.db.prepare("SELECT 1 FROM tasks WHERE parent_task_id = ? AND status <> 'deleted' LIMIT 1").get(id)) {
      throw new AppException('VALIDATION_ERROR', '请先处理子任务再转换为笔记')
    }
    const noteId = randomUUID()
    const now = new Date().toISOString()
    this.db.transaction(() => {
      this.db.prepare("UPDATE lists SET content_type = 'mixed', smart_visibility = 'all' WHERE id = ? AND content_type = 'task'").run(task.listId)
      this.db.prepare(`INSERT INTO notes(id, list_id, section_id, title, content_json, content_text, pinned, position, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(noteId, task.listId, task.sectionId, task.title, JSON.stringify(task.description ?? EMPTY_DOCUMENT), task.descriptionText, task.pinned ? 1 : 0, task.position, now, now)
      this.db.prepare('INSERT OR IGNORE INTO note_tags(note_id, tag_id) SELECT ?, tag_id FROM task_tags WHERE task_id = ?').run(noteId, id)
      const result = this.db.prepare(`UPDATE tasks SET status_before_delete = status, status = 'deleted', deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?`).run(now, now, id, expectedRevision)
      if (!result.changes) throw new AppException('CONFLICT', '任务转换冲突')
      this.recordListActivity(task, 'deleted', now)
      this.syncNoteFts(noteId, task.title, task.descriptionText)
    })()
    return this.getNote(noteId)
  }

  updateTask(id: string, patch: TaskPatchInput, expectedRevision: number): TaskDTO {
    const current = this.getTask(id)
    if (current.revision !== expectedRevision) throw new AppException('CONFLICT', '任务已在其他操作中更新，请重试')
    const rawPatch = patch as unknown as Record<string, unknown>
    if ('listId' in rawPatch || 'parentTaskId' in rawPatch || 'sectionId' in rawPatch) throw new AppException('VALIDATION_ERROR', '任务层级、清单和栏目请使用 relocate 操作')
    if ('checkItems' in rawPatch) throw new AppException('VALIDATION_ERROR', '检查事项请使用独立操作')
    if (['startAt', 'dueAt', 'allDay', 'localDate'].some((key) => key in rawPatch)) {
      assertTaskSchedule(
        patch.allDay ?? current.allDay,
        patch.localDate !== undefined ? patch.localDate : current.localDate,
        patch.startAt !== undefined ? patch.startAt : current.startAt,
        patch.dueAt !== undefined ? patch.dueAt : current.dueAt
      )
    }
    this.db.transaction(() => {
      const values: unknown[] = []
      const fields: string[] = []
      const fieldMap: Array<[keyof TaskPatchInput, string, (value: unknown) => unknown]> = [
        ['title', 'title', (value) => String(value).trim()],
        ['description', 'description_json', JSON.stringify],
        ['descriptionText', 'description_text', String],
        ['priority', 'priority', String],
        ['pinned', 'pinned', (value) => value ? 1 : 0],
        ['startAt', 'start_at', identity],
        ['dueAt', 'due_at', identity],
        ['allDay', 'all_day', (value) => value ? 1 : 0],
        ['localDate', 'local_date', identity],
        ['timezone', 'timezone', String],
        ['repeatRule', 'repeat_rule', (value) => value ? JSON.stringify(value) : null],
        ['estimatedFocusMinutes', 'estimated_focus_minutes', identity],
        ['position', 'position', Number]
      ]
      for (const [key, column, transform] of fieldMap) {
        if (patch[key] !== undefined) { fields.push(`${column} = ?`); values.push(transform(patch[key])) }
      }
      if (fields.length) {
        fields.push('revision = revision + 1', 'updated_at = ?')
        values.push(new Date().toISOString(), id, expectedRevision)
        const result = this.db.prepare(`UPDATE tasks SET ${fields.join(', ')} WHERE id = ? AND revision = ?`).run(...values)
        if (!result.changes) throw new AppException('CONFLICT', '任务更新冲突')
      } else if (patch.tags !== undefined || patch.reminders !== undefined) {
        const result = this.db.prepare('UPDATE tasks SET revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?')
          .run(new Date().toISOString(), id, expectedRevision)
        if (!result.changes) throw new AppException('CONFLICT', '任务更新冲突')
      }
      if (patch.reminders === undefined && patch.dueAt !== undefined && patch.dueAt !== current.dueAt) {
        this.rearmRelativeTaskReminders(id)
      }
      this.replaceTaskRelations(id, patch.tags, patch.reminders)
      const task = this.db.prepare('SELECT title, description_text FROM tasks WHERE id = ?').get(id) as { title: string; description_text: string }
      this.syncTaskFts(id, task.title, task.description_text)
    })()
    return this.getTask(id)
  }

  relocateTask(input: RelocateTaskInput): TaskDTO {
    const current = this.getTask(input.taskId)
    if (current.revision !== input.expectedRevision) throw new AppException('CONFLICT', '任务已在其他操作中更新，请重试')
    const parentTaskId = input.parentTaskId === undefined ? current.parentTaskId : input.parentTaskId
    let listId = input.listId ?? current.listId
    let sectionId = input.sectionId === undefined ? current.sectionId : input.sectionId
    if (parentTaskId) {
      if (parentTaskId === input.taskId || this.subtreeIds(input.taskId).includes(parentTaskId)) throw new AppException('VALIDATION_ERROR', '任务层级不能形成循环')
      const parent = this.getTask(parentTaskId)
      if (input.listId !== undefined && input.listId !== parent.listId) throw new AppException('VALIDATION_ERROR', '父子任务必须位于同一清单')
      if (input.sectionId !== undefined && input.sectionId !== parent.sectionId) throw new AppException('VALIDATION_ERROR', '父子任务必须位于同一栏目')
      listId = parent.listId
      sectionId = parent.sectionId
      if (this.taskDepth(parentTaskId) + 1 + this.subtreeHeight(input.taskId) > 5) throw new AppException('VALIDATION_ERROR', '任务最多支持五级')
    } else if (this.subtreeHeight(input.taskId) > 5) {
      throw new AppException('VALIDATION_ERROR', '任务最多支持五级')
    }
    this.assertListAccepts(listId, 'task')
    this.assertSectionBelongsToList(sectionId, listId)
    const now = new Date().toISOString()
    const ids = this.subtreeIds(input.taskId)
    const descendants = ids.filter((id) => id !== input.taskId)
    this.db.transaction(() => {
      if (descendants.length && (listId !== current.listId || sectionId !== current.sectionId)) {
        const placeholders = descendants.map(() => '?').join(',')
        this.db.prepare(`UPDATE tasks SET list_id = ?, section_id = ?, revision = revision + 1, updated_at = ? WHERE id IN (${placeholders})`)
          .run(listId, sectionId, now, ...descendants)
      }
      const result = this.db.prepare('UPDATE tasks SET list_id = ?, section_id = ?, parent_task_id = ?, position = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?')
        .run(listId, sectionId, parentTaskId, input.position ?? current.position, now, input.taskId, input.expectedRevision)
      if (!result.changes) throw new AppException('CONFLICT', '任务移动冲突')
    })()
    return this.getTask(input.taskId)
  }

  completeTask(id: string, occurrenceKey?: string | null, includeDescendants = true): TaskDTO {
    const task = this.getTask(id)
    const now = new Date().toISOString()
    if (task.repeatRule) {
      const anchor = task.allDay && task.localDate
        ? zonedMidnightToUtc(task.localDate, task.timezone)
        : new Date(task.startAt ?? task.dueAt ?? now)
      const key = occurrenceKey ?? anchor.toISOString()
      const occurrenceAnchor = new Date(key)
      if (!Number.isFinite(occurrenceAnchor.getTime())) throw new AppException('VALIDATION_ERROR', '重复实例标识无效')
      this.db.transaction(() => {
        this.db.prepare(`
          INSERT INTO task_occurrences(task_id, occurrence_key, completed_at)
          VALUES (?, ?, ?) ON CONFLICT(task_id, occurrence_key) DO UPDATE SET completed_at = excluded.completed_at
        `).run(id, key, now)
        const completionAnchor = task.allDay
          ? zonedMidnightToUtc(dateKeyInTimeZone(new Date(now), task.timezone), task.timezone)
          : new Date(now)
        const next = this.nextTaskOccurrence(task, task.repeatRule!.mode === 'completion' ? completionAnchor : occurrenceAnchor)
        if (!next) {
          this.db.prepare(`UPDATE tasks SET status = 'completed', completed_at = ?, abandoned_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
        } else {
          if (task.allDay) {
            const nextLocalDate = dateKeyInTimeZone(next, task.timezone)
            this.db.prepare(`UPDATE tasks SET start_at = NULL, due_at = ?, local_date = ?, all_day = 1, revision = revision + 1, updated_at = ? WHERE id = ?`)
              .run(shiftedAllDayDueAt(task, nextLocalDate), nextLocalDate, now, id)
          } else {
            const duration = task.startAt && task.dueAt ? new Date(task.dueAt).getTime() - new Date(task.startAt).getTime() : 0
            const nextStart = task.startAt ? next.toISOString() : null
            const nextDue = task.dueAt ? new Date(next.getTime() + duration).toISOString() : next.toISOString()
            this.db.prepare(`UPDATE tasks SET start_at = ?, due_at = ?, local_date = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`)
              .run(nextStart, nextDue, now, id)
          }
          this.rearmRelativeTaskReminders(id)
          this.db.prepare('UPDATE check_items SET completed = 0 WHERE task_id = ?').run(id)
        }
        this.recordListActivity(task, 'completed', now)
      })()
    } else {
      const ids = includeDescendants ? this.subtreeIds(id) : [id]
      const affected = ids.map((taskId) => this.getTask(taskId)).filter((item) => item.status === 'active')
      const placeholders = ids.map(() => '?').join(',')
      this.db.transaction(() => {
        this.db.prepare(`UPDATE tasks SET status = 'completed', completed_at = ?, abandoned_at = NULL, revision = revision + 1, updated_at = ? WHERE status = 'active' AND id IN (${placeholders})`)
          .run(now, now, ...ids)
        affected.forEach((item) => this.recordListActivity(item, 'completed', now))
      })()
    }
    return this.getTask(id)
  }

  abandonTask(id: string): TaskDTO {
    this.getTask(id)
    const now = new Date().toISOString()
    const ids = this.subtreeIds(id)
    const affected = ids.map((taskId) => this.getTask(taskId)).filter((item) => item.status !== 'deleted')
    const placeholders = ids.map(() => '?').join(',')
    this.db.transaction(() => {
      this.db.prepare(`
        UPDATE tasks SET status = 'completed', completed_at = NULL, abandoned_at = ?,
          revision = revision + 1, updated_at = ?
        WHERE status <> 'deleted' AND id IN (${placeholders})
      `).run(now, now, ...ids)
      affected.forEach((item) => this.recordListActivity(item, 'abandoned', now))
    })()
    return this.getTask(id)
  }

  skipTaskOccurrence(id: string, occurrenceKey: string): void {
    const task = this.getTask(id)
    if (!task.repeatRule) throw new AppException('VALIDATION_ERROR', '只有重复任务可以跳过单次')
    const parsed = new Date(occurrenceKey)
    if (!Number.isFinite(parsed.getTime())) throw new AppException('VALIDATION_ERROR', '重复实例标识无效')
    const now = new Date().toISOString()
    this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO task_occurrences(task_id, occurrence_key, deleted_at)
        VALUES (?, ?, ?) ON CONFLICT(task_id, occurrence_key) DO UPDATE SET deleted_at = excluded.deleted_at
      `).run(id, occurrenceKey, now)
      const anchor = task.allDay && task.localDate
        ? zonedMidnightToUtc(task.localDate, task.timezone)
        : new Date(task.startAt ?? task.dueAt ?? occurrenceKey)
      if (anchor.toISOString() !== parsed.toISOString()) return
      const next = this.nextTaskOccurrence(task, parsed)
      if (!next) {
        this.db.prepare(`UPDATE tasks SET status = 'completed', completed_at = ?, abandoned_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`)
          .run(now, now, id)
      } else if (task.allDay) {
        const nextLocalDate = dateKeyInTimeZone(next, task.timezone)
        this.db.prepare(`UPDATE tasks SET start_at = NULL, due_at = ?, local_date = ?, all_day = 1, revision = revision + 1, updated_at = ? WHERE id = ?`)
          .run(shiftedAllDayDueAt(task, nextLocalDate), nextLocalDate, now, id)
      } else {
        const duration = task.startAt && task.dueAt ? new Date(task.dueAt).getTime() - new Date(task.startAt).getTime() : 0
        const nextStart = task.startAt ? next.toISOString() : null
        const nextDue = task.dueAt ? new Date(next.getTime() + duration).toISOString() : next.toISOString()
        this.db.prepare(`UPDATE tasks SET start_at = ?, due_at = ?, local_date = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`)
          .run(nextStart, nextDue, now, id)
      }
      this.rearmRelativeTaskReminders(id)
      this.db.prepare('UPDATE check_items SET completed = 0 WHERE task_id = ?').run(id)
    })()
  }

  removeTask(id: string): void {
    this.getTask(id)
    const latestDeletion = this.db.prepare('SELECT MAX(deleted_at) AS deleted_at FROM tasks').get() as { deleted_at: string | null }
    const wallClock = Date.now()
    const latestTime = latestDeletion.deleted_at ? new Date(latestDeletion.deleted_at).getTime() : Number.NaN
    const now = new Date(Number.isFinite(latestTime) && latestTime >= wallClock ? latestTime + 1 : wallClock).toISOString()
    const ids = this.subtreeIds(id)
    const affected = ids.map((taskId) => this.getTask(taskId)).filter((item) => item.status !== 'deleted')
    const placeholders = ids.map(() => '?').join(',')
    this.db.transaction(() => {
      this.db.prepare(`
        UPDATE tasks SET status_before_delete = status,
          status = 'deleted', deleted_at = ?, revision = revision + 1, updated_at = ?
        WHERE status <> 'deleted' AND id IN (${placeholders})
      `).run(now, now, ...ids)
      affected.forEach((item) => this.recordListActivity(item, 'deleted', now))
    })()
  }

  restoreTask(id: string): TaskDTO {
    const current = this.db.prepare('SELECT list_id, status, deleted_at FROM tasks WHERE id = ?').get(id) as { list_id: string; status: TaskDTO['status']; deleted_at: string | null } | undefined
    if (!current) throw new AppException('NOT_FOUND', '任务不存在')
    this.assertListAccepts(current.list_id, 'task')
    const now = new Date().toISOString()
    if (current.status === 'completed') {
      const task = this.getTask(id)
      this.db.transaction(() => {
        this.db.prepare("UPDATE tasks SET status = 'active', completed_at = NULL, abandoned_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?").run(now, id)
        this.recordListActivity(task, 'restored', now)
      })()
      return this.getTask(id)
    }
    const ids = this.subtreeIds(id)
    const affected = ids.map((taskId) => this.getTask(taskId)).filter((item) => item.status === 'deleted' && item.deletedAt === current.deleted_at)
    const placeholders = ids.map(() => '?').join(',')
    this.db.transaction(() => {
      this.db.prepare(`
        UPDATE tasks SET status = COALESCE(status_before_delete, 'active'), status_before_delete = NULL,
          deleted_at = NULL,
          completed_at = CASE WHEN COALESCE(status_before_delete, 'active') = 'completed' THEN completed_at ELSE NULL END,
          revision = revision + 1, updated_at = ?
        WHERE id IN (${placeholders}) AND status = 'deleted' AND deleted_at IS ?
      `).run(now, ...ids, current.deleted_at)
      affected.forEach((item) => this.recordListActivity(item, 'restored', now))
    })()
    return this.getTask(id)
  }

  createCheckItem(taskId: string, title: string): CheckItemDTO {
    this.getTask(taskId)
    const trimmed = title.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '检查事项不能为空')
    const item: CheckItemDTO = { id: randomUUID(), taskId, title: trimmed, completed: false, position: Date.now(), dueAt: null, reminderAt: null }
    this.db.prepare('INSERT INTO check_items(id, task_id, title, completed, position) VALUES (?, ?, ?, 0, ?)')
      .run(item.id, taskId, item.title, item.position)
    return item
  }

  updateCheckItem(id: string, patch: Partial<Pick<CheckItemDTO, 'title' | 'completed' | 'position' | 'dueAt' | 'reminderAt'>>): CheckItemDTO {
    const current = this.getCheckItem(id)
    const title = patch.title?.trim() ?? current.title
    if (!title) throw new AppException('VALIDATION_ERROR', '检查事项不能为空')
    this.db.prepare('UPDATE check_items SET title = ?, completed = ?, position = ?, due_at = ?, reminder_at = ?, reminder_fired_at = CASE WHEN ? THEN NULL ELSE reminder_fired_at END WHERE id = ?')
      .run(title, (patch.completed ?? current.completed) ? 1 : 0, patch.position ?? current.position, patch.dueAt === undefined ? current.dueAt : patch.dueAt, patch.reminderAt === undefined ? current.reminderAt : patch.reminderAt, patch.reminderAt !== undefined ? 1 : 0, id)
    this.completeTaskWhenChecklistFinishes(current.taskId)
    return this.getCheckItem(id)
  }

  removeCheckItem(id: string): void {
    const current = this.getCheckItem(id)
    this.db.prepare('DELETE FROM check_items WHERE id = ?').run(id)
    this.completeTaskWhenChecklistFinishes(current.taskId)
  }

  reorderCheckItems(taskId: string, ids: string[]): CheckItemDTO[] {
    this.getTask(taskId)
    const rows = this.db.prepare('SELECT id FROM check_items WHERE task_id = ?').all(taskId) as Array<{ id: string }>
    this.assertExactOrder(ids, rows, '检查事项')
    const update = this.db.prepare('UPDATE check_items SET position = ? WHERE id = ? AND task_id = ?')
    this.db.transaction(() => ids.forEach((id, index) => update.run(index, id, taskId)))()
    return this.getCheckItems(taskId)
  }

  private getCheckItems(taskId: string): CheckItemDTO[] {
    return (this.db.prepare('SELECT id, task_id, title, completed, position, due_at, reminder_at FROM check_items WHERE task_id = ? ORDER BY position').all(taskId) as Row[])
      .map(hydrateCheckItem)
  }

  private getCheckItem(id: string): CheckItemDTO {
    const row = this.db.prepare('SELECT id, task_id, title, completed, position, due_at, reminder_at FROM check_items WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '检查事项不存在')
    return hydrateCheckItem(row)
  }

  private completeTaskWhenChecklistFinishes(taskId: string): void {
    const counts = this.db.prepare('SELECT COUNT(*) AS total, SUM(completed) AS completed FROM check_items WHERE task_id = ?').get(taskId) as { total: number; completed: number | null }
    const task = this.getTask(taskId)
    if (task.status === 'active' && counts.total > 0 && counts.completed === counts.total) this.completeTask(taskId, null, false)
  }

  listNotes(listId?: string, status: 'active' | 'deleted' = 'active'): NoteDTO[] {
    const rows = listId
      ? this.db.prepare(`SELECT * FROM notes WHERE status = ? AND list_id = ? ORDER BY pinned DESC, position`).all(status, listId)
      : this.db.prepare(`SELECT * FROM notes WHERE status = ? ORDER BY pinned DESC, position`).all(status)
    return (rows as Row[]).map((row) => this.hydrateNote(row))
  }

  getNote(id: string): NoteDTO {
    const row = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '笔记不存在')
    return this.hydrateNote(row)
  }

  createNote(input: CreateNoteInput): NoteDTO {
    const id = randomUUID()
    const now = new Date().toISOString()
    const listId = input.listId ?? 'inbox'
    this.assertListAccepts(listId, 'note')
    this.assertSectionBelongsToList(input.sectionId ?? null, listId)
    this.db.transaction(() => {
      this.db.prepare(`INSERT INTO notes(id, list_id, section_id, title, content_json, content_text, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, listId, input.sectionId ?? null, input.title.trim(), JSON.stringify(input.content ?? EMPTY_DOCUMENT), input.contentText ?? '', Date.now(), now, now)
      this.replaceNoteTags(id, input.tags)
      this.syncNoteFts(id, input.title.trim(), input.contentText ?? '')
    })()
    return this.getNote(id)
  }

  updateNote(id: string, patch: NotePatchInput, expectedRevision: number): NoteDTO {
    const current = this.db.prepare('SELECT revision FROM notes WHERE id = ?').get(id) as { revision: number } | undefined
    if (!current) throw new AppException('NOT_FOUND', '笔记不存在')
    if (current.revision !== expectedRevision) throw new AppException('CONFLICT', '笔记已更新，请重试')
    const currentNote = this.getNote(id)
    const nextListId = patch.listId ?? currentNote.listId
    if (patch.listId !== undefined) this.assertListAccepts(patch.listId, 'note')
    this.assertSectionBelongsToList(patch.sectionId === undefined ? currentNote.sectionId : patch.sectionId, nextListId)
    this.db.transaction(() => {
      const fields: string[] = []
      const values: unknown[] = []
      const add = (condition: boolean, sql: string, value: unknown) => { if (condition) { fields.push(sql); values.push(value) } }
      add(patch.title !== undefined, 'title = ?', patch.title?.trim())
      add(patch.listId !== undefined, 'list_id = ?', patch.listId)
      add(patch.sectionId !== undefined, 'section_id = ?', patch.sectionId)
      add(patch.content !== undefined, 'content_json = ?', patch.content ? JSON.stringify(patch.content) : null)
      add(patch.contentText !== undefined, 'content_text = ?', patch.contentText)
      add(patch.pinned !== undefined, 'pinned = ?', patch.pinned ? 1 : 0)
      add(patch.position !== undefined, 'position = ?', patch.position)
      if (fields.length) {
        fields.push('revision = revision + 1', 'updated_at = ?')
        values.push(new Date().toISOString(), id, expectedRevision)
        this.db.prepare(`UPDATE notes SET ${fields.join(', ')} WHERE id = ? AND revision = ?`).run(...values)
      } else if (patch.tags !== undefined) {
        const result = this.db.prepare('UPDATE notes SET revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?')
          .run(new Date().toISOString(), id, expectedRevision)
        if (!result.changes) throw new AppException('CONFLICT', '笔记更新冲突')
      }
      this.replaceNoteTags(id, patch.tags)
      const note = this.db.prepare('SELECT title, content_text FROM notes WHERE id = ?').get(id) as { title: string; content_text: string }
      this.syncNoteFts(id, note.title, note.content_text)
    })()
    return this.getNote(id)
  }

  removeNote(id: string): void {
    const now = new Date().toISOString()
    const result = this.db.prepare(`UPDATE notes SET status = 'deleted', deleted_at = ?, revision = revision + 1, updated_at = ? WHERE id = ?`).run(now, now, id)
    if (!result.changes) throw new AppException('NOT_FOUND', '笔记不存在')
  }

  restoreNote(id: string): NoteDTO {
    const current = this.db.prepare('SELECT list_id FROM notes WHERE id = ?').get(id) as { list_id: string } | undefined
    if (!current) throw new AppException('NOT_FOUND', '笔记不存在')
    this.assertListAccepts(current.list_id, 'note')
    const result = this.db.prepare(`UPDATE notes SET status = 'active', deleted_at = NULL, revision = revision + 1, updated_at = ? WHERE id = ?`).run(new Date().toISOString(), id)
    if (!result.changes) throw new AppException('NOT_FOUND', '笔记不存在')
    return this.getNote(id)
  }

  emptyTrash(): AssetDTO[] {
    return this.db.transaction(() => {
      const taskIds = this.db.prepare(`SELECT id FROM tasks WHERE status = 'deleted'`).all() as Array<{ id: string }>
      const noteIds = this.db.prepare(`SELECT id FROM notes WHERE status = 'deleted'`).all() as Array<{ id: string }>
      const deleteTaskFts = this.db.prepare('DELETE FROM task_fts WHERE id = ?')
      const deleteNoteFts = this.db.prepare('DELETE FROM note_fts WHERE id = ?')
      for (const { id } of taskIds) deleteTaskFts.run(id)
      for (const { id } of noteIds) deleteNoteFts.run(id)
      this.db.prepare(`DELETE FROM tasks WHERE status = 'deleted'`).run()
      this.db.prepare(`DELETE FROM notes WHERE status = 'deleted'`).run()
      const unreferenced = (this.db.prepare(`
        SELECT a.* FROM assets a
        WHERE a.kind = 'attachment'
          AND NOT EXISTS (SELECT 1 FROM task_attachments ta WHERE ta.asset_id = a.id)
      `).all() as Row[]).map(hydrateAsset)
      const removeAsset = this.db.prepare('DELETE FROM assets WHERE id = ?')
      for (const asset of unreferenced) removeAsset.run(asset.id)
      return unreferenced
    })()
  }

  search(query: SearchQuery): SearchResultDTO {
    const text = query.text?.trim() ?? ''
    if (query.kind === 'list') {
      if (!text) return { tasks: [], lists: [] }
      const rows = this.db.prepare(`
      SELECT l.id, l.folder_id, l.name, l.color, l.icon, l.system, l.position, l.pinned, l.archived_at,
               l.view_type, l.content_type, l.smart_visibility,
               CASE l.content_type
                 WHEN 'task' THEN (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                 WHEN 'note' THEN (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
                 ELSE (SELECT COUNT(*) FROM tasks t WHERE t.list_id = l.id AND t.status = 'active')
                    + (SELECT COUNT(*) FROM notes n WHERE n.list_id = l.id AND n.status = 'active')
               END AS item_count
        FROM lists l
        WHERE l.name LIKE ? COLLATE NOCASE AND l.archived_at IS NULL
        ORDER BY l.system DESC, l.pinned DESC, l.position
        LIMIT 100
      `).all(`%${text}%`) as Row[]
      return {
        tasks: [],
        lists: rows.map(hydrateList)
      }
    }

    const hasFilter = Boolean(query.listId || query.tagId || query.date || query.priority !== undefined || query.status)
    if (!text && !hasFilter) return { tasks: [], lists: [] }

    const buildPredicates = (textPredicate?: { sql: string; params: unknown[] }) => {
      const where: string[] = []
      const params: unknown[] = []
      if (textPredicate) { where.push(textPredicate.sql); params.push(...textPredicate.params) }

      if (query.status === 'all') where.push(`t.status IN ('active', 'completed')`)
      else if (query.status === 'completed') where.push(`t.status = 'completed' AND t.abandoned_at IS NULL`)
      else if (query.status === 'abandoned') where.push(`t.status = 'completed' AND t.abandoned_at IS NOT NULL`)
      else where.push(`t.status = 'active'`)

      if (query.listId) { where.push('t.list_id = ?'); params.push(query.listId) }
      if (query.tagId) { where.push('EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id = ?)'); params.push(query.tagId) }
      if (query.priority !== undefined) { where.push('t.priority = ?'); params.push(query.priority) }

      const rangeStart = taskRangeStartSql()
      const rangeEnd = taskRangeEndSql()
      if (query.date === 'overdue') where.push(`${rangeEnd} < date('now', 'localtime')`)
      if (query.date === 'today') where.push(`${rangeStart} <= date('now', 'localtime') AND ${rangeEnd} >= date('now', 'localtime')`)
      if (query.date === 'tomorrow') where.push(`${rangeStart} <= date('now', '+1 day', 'localtime') AND ${rangeEnd} >= date('now', '+1 day', 'localtime')`)
      if (query.date === 'next7') where.push(`${rangeStart} <= date('now', '+7 days', 'localtime')`)
      if (query.date === 'no-date') where.push('t.local_date IS NULL AND t.due_at IS NULL AND t.start_at IS NULL')
      return { where, params }
    }

    const selectTasks = (join: string, textPredicate?: { sql: string; params: unknown[] }) => {
      const { where, params } = buildPredicates(textPredicate)
      return this.db.prepare(`
        SELECT t.* FROM tasks t ${join}
        WHERE ${where.join(' AND ')}
        ORDER BY t.pinned DESC, t.updated_at DESC
        LIMIT 100
      `).all(...params) as Row[]
    }

    let rows: Row[]
    if (!text) rows = selectTasks('')
    else {
      const pattern = `%${text}%`
      const likeRows = selectTasks('', { sql: '(t.title LIKE ? OR t.description_text LIKE ?)', params: [pattern, pattern] })
      try {
        const match = text.split(/\s+/).map((part) => `"${part.replaceAll('"', '""')}"*`).join(' AND ')
        const ftsRows = selectTasks('JOIN task_fts ON task_fts.id = t.id', { sql: 'task_fts MATCH ?', params: [match] })
        rows = [...new Map([...ftsRows, ...likeRows].map((row) => [String(row.id), row])).values()].slice(0, 100)
      } catch {
        rows = likeRows
      }
    }
    return { tasks: rows.map((row) => this.hydrateTask(row)), lists: [] }
  }

  getFilters(): FilterDTO[] {
    return (this.db.prepare('SELECT * FROM filters ORDER BY pinned DESC, position, name COLLATE NOCASE').all() as Row[]).map(hydrateFilter)
  }

  createFilter(name: string, expression: FilterExpression): FilterDTO {
    const trimmed = name.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '过滤器名称不能为空')
    validateFilterExpression(expression)
    const now = new Date().toISOString()
    const filter = { id: randomUUID(), name: trimmed, expression, position: Date.now(), pinned: false, createdAt: now, updatedAt: now }
    this.db.prepare('INSERT INTO filters(id, name, expression_json, position, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)')
      .run(filter.id, filter.name, JSON.stringify(expression), filter.position, now, now)
    return filter
  }

  duplicateFilter(id: string): FilterDTO {
    const source = this.getFilter(id)
    return this.createFilter(`${source.name} 副本`, source.expression)
  }

  updateFilter(id: string, patch: Partial<Pick<FilterDTO, 'name' | 'expression' | 'position' | 'pinned'>>): FilterDTO {
    const current = this.getFilter(id)
    const name = patch.name?.trim() ?? current.name
    if (!name) throw new AppException('VALIDATION_ERROR', '过滤器名称不能为空')
    const expression = patch.expression ?? current.expression
    validateFilterExpression(expression)
    this.db.prepare('UPDATE filters SET name = ?, expression_json = ?, position = ?, pinned = ?, updated_at = ? WHERE id = ?')
      .run(name, JSON.stringify(expression), patch.position ?? current.position, (patch.pinned ?? current.pinned) ? 1 : 0, new Date().toISOString(), id)
    return this.getFilter(id)
  }

  removeFilter(id: string): void {
    this.getFilter(id)
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM view_preferences WHERE scope_type = 'filter' AND scope_id = ?").run(id)
      this.db.prepare('DELETE FROM filters WHERE id = ?').run(id)
    })()
  }

  previewFilter(expression: FilterExpression, limit = 200): TaskDTO[] {
    validateFilterExpression(expression)
    const compiled = compileFilterExpression(expression)
    const where = filterContainsStatus(expression) ? compiled.sql : `t.status = 'active' AND ${compiled.sql}`
    const rows = this.db.prepare(`SELECT t.* FROM tasks t WHERE ${where} ORDER BY t.pinned DESC, t.position LIMIT ?`)
      .all(...compiled.params, Math.min(Math.max(limit, 1), 1000)) as Row[]
    return rows.map((row) => this.hydrateTask(row))
  }

  private getFilter(id: string): FilterDTO {
    const row = this.db.prepare('SELECT * FROM filters WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '过滤器不存在')
    return hydrateFilter(row)
  }

  getViewPreference(scope: TaskScope): ViewPreferenceDTO {
    this.assertScopeExists(scope)
    const [scopeType, scopeId] = scopeKey(scope)
    const row = this.db.prepare('SELECT * FROM view_preferences WHERE scope_type = ? AND scope_id = ?').get(scopeType, scopeId) as Row | undefined
    if (row) return hydrateViewPreference(row, scope)
    let layout: ViewPreferenceDTO['layout'] = 'list'
    if (scope.kind === 'list') layout = this.getList(scope.listId).viewType
    return { scope, layout, timelineScale: 'day', groupMode: 'none', sortMode: 'manual', sortDirection: 'asc', showCompleted: true, showDetails: true, showCheckItems: true, dateDisplayMode: 'task-time' }
  }

  updateViewPreference(scope: TaskScope, patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>): ViewPreferenceDTO {
    const current = this.getViewPreference(scope)
    const next = { ...current, ...patch, scope }
    if (scope.kind !== 'list' && next.groupMode === 'custom') throw new AppException('VALIDATION_ERROR', '只有普通清单支持自定义栏目分组')
    if (scope.kind === 'list') {
      const list = this.getList(scope.listId)
      if (list.contentType !== 'task' && next.layout !== 'list') throw new AppException('VALIDATION_ERROR', '笔记清单只能使用列表视图')
      if (list.contentType === 'note' && !['none', 'custom', 'created', 'tag'].includes(next.groupMode)) throw new AppException('VALIDATION_ERROR', '笔记清单仅支持栏目、创建时间或标签分组')
      if (list.contentType === 'note' && ['due', 'priority'].includes(next.sortMode)) throw new AppException('VALIDATION_ERROR', '笔记清单不支持日期或优先级排序')
    }
    const [scopeType, scopeId] = scopeKey(scope)
    this.db.prepare(`
      INSERT INTO view_preferences(scope_type, scope_id, layout, timeline_scale, group_mode, sort_mode, sort_direction, show_completed, show_details, show_check_items, date_display_mode)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(scope_type, scope_id) DO UPDATE SET
        layout = excluded.layout, timeline_scale = excluded.timeline_scale, group_mode = excluded.group_mode, sort_mode = excluded.sort_mode,
        sort_direction = excluded.sort_direction, show_completed = excluded.show_completed,
        show_details = excluded.show_details, show_check_items = excluded.show_check_items,
        date_display_mode = excluded.date_display_mode
    `).run(scopeType, scopeId, next.layout, next.timelineScale, next.groupMode, next.sortMode, next.sortDirection, next.showCompleted ? 1 : 0, next.showDetails ? 1 : 0, next.showCheckItems ? 1 : 0, next.dateDisplayMode)
    if (scope.kind === 'list') this.db.prepare('UPDATE lists SET view_type = ? WHERE id = ?').run(next.layout, scope.listId)
    return next
  }

  listActivities(listId: string, cursor?: string, limit = 50): ListActivityPageDTO {
    if (!this.db.prepare('SELECT 1 FROM lists WHERE id = ?').get(listId)) throw new AppException('NOT_FOUND', '清单不存在')
    const pageSize = Math.min(Math.max(limit, 1), 100)
    const cursorValue = cursor ? decodeActivityCursor(cursor) : null
    const cursorSql = cursorValue ? 'AND (a.occurred_at < ? OR (a.occurred_at = ? AND a.id < ?))' : ''
    const params = cursorValue
      ? [listId, cursorValue.occurredAt, cursorValue.occurredAt, cursorValue.id, pageSize + 1]
      : [listId, pageSize + 1]
    const rows = this.db.prepare(`
      SELECT a.*, EXISTS(SELECT 1 FROM tasks t WHERE t.id = a.task_id) AS task_exists
      FROM list_activities a
      WHERE a.list_id = ? ${cursorSql}
      ORDER BY a.occurred_at DESC, a.id DESC
      LIMIT ?
    `).all(...params) as Row[]
    const hasMore = rows.length > pageSize
    const items = rows.slice(0, pageSize).map(hydrateListActivity)
    const last = items.at(-1)
    return { items, nextCursor: hasMore && last ? encodeActivityCursor(last.occurredAt, last.id) : null }
  }

  sampleWorkspaceStatus(): SampleWorkspaceStateDTO {
    return {
      available: true,
      installed: Boolean(this.getInternalSetting('sample_workspace_ids')),
      promptPending: Boolean(this.getInternalSetting('sample_prompt_pending'))
    }
  }

  dismissSamplePrompt(): void {
    this.setInternalSetting('sample_prompt_pending', false)
    this.setInternalSetting('sample_prompt_seen', true)
  }

  addSampleWorkspace(): void {
    if (this.getInternalSetting('sample_workspace_ids')) {
      this.setInternalSetting('sample_prompt_pending', false)
      this.setInternalSetting('sample_prompt_seen', true)
      return
    }
    const created: { folderId?: string; listIds: string[]; tagIds: string[]; filterIds: string[] } = { listIds: [], tagIds: [], filterIds: [] }
    this.db.transaction(() => {
      const folder = this.createFolder('示例工作区')
      created.folderId = folder.id
      const project = this.createList({ name: '项目推进', folderId: folder.id, color: '#3974F6', icon: 'work', viewType: 'board', contentType: 'task', smartVisibility: 'all' })
      const horizon = this.createList({ name: '时间视野', folderId: folder.id, color: '#8B5CF6', icon: 'project', viewType: 'board', contentType: 'task', smartVisibility: 'all' })
      const gtd = this.createList({ name: 'GTD 工作流', folderId: folder.id, color: '#0EA5E9', icon: 'list', viewType: 'list', contentType: 'task', smartVisibility: 'all' })
      const knowledge = this.createList({ name: '个人资料库', folderId: folder.id, color: '#F59E0B', icon: 'study', viewType: 'list', contentType: 'note', smartVisibility: 'all' })
      created.listIds.push(project.id, horizon.id, gtd.id, knowledge.id)
      const projectSections = ['待规划', '进行中', '等待'].map((name) => this.createSection(project.id, name))
      const horizonSections = ['本周', '下周', '本月', '将来'].map((name) => this.createSection(horizon.id, name))
      const gtdSections = ['下一步行动', '等待', '将来可能'].map((name) => this.createSection(gtd.id, name))
      const noteSections = ['收集', '加工', '归档笔记'].map((name) => this.createSection(knowledge.id, name))
      const existingTagIds = new Set(this.getTags().map((tag) => tag.id))
      const tags = ['电脑前', '电话', '外出'].map((name, index) => this.createTag(name, ['#3974F6', '#10B981', '#F97316'][index]))
      created.tagIds.push(...tags.filter((tag) => !existingTagIds.has(tag.id)).map((tag) => tag.id))
      const today = new Date().toLocaleDateString('sv-SE')
      this.createTask({ title: '拆解第一个项目里程碑', listId: project.id, sectionId: projectSections[0].id, priority: 'high', localDate: today, allDay: true, tags: [tags[0].id] })
      this.createTask({ title: '等待合作方确认排期', listId: project.id, sectionId: projectSections[2].id, tags: [tags[1].id] })
      this.createTask({ title: '安排本周最重要的三件事', listId: horizon.id, sectionId: horizonSections[0].id, priority: 'high' })
      this.createTask({ title: '电话确认下一步行动', listId: gtd.id, sectionId: gtdSections[0].id, tags: [tags[1].id] })
      this.createNote({ title: '把零散资料先放到这里', listId: knowledge.id, sectionId: noteSections[0].id, tags: [tags[0].id] })
      const recent = this.createFilter('近期重点', { kind: 'group', operator: 'and', children: [
        { kind: 'condition', field: 'priority', operator: 'any-of', value: ['high'] },
        { kind: 'condition', field: 'date', operator: 'is', value: 'next7' }
      ] })
      const waiting = this.createFilter('等待跟进', { kind: 'condition', field: 'keyword', operator: 'contains', value: '等待' })
      created.filterIds.push(recent.id, waiting.id)
      this.updateViewPreference({ kind: 'list', listId: project.id }, { layout: 'board', groupMode: 'custom' })
      this.updateViewPreference({ kind: 'list', listId: horizon.id }, { layout: 'board', groupMode: 'custom' })
      this.setInternalSetting('sample_workspace_ids', created)
      this.setInternalSetting('sample_prompt_pending', false)
      this.setInternalSetting('sample_prompt_seen', true)
    })()
  }

  removeSampleWorkspace(): void {
    const ids = this.getInternalSetting('sample_workspace_ids') as { folderId?: string; listIds?: string[]; tagIds?: string[]; filterIds?: string[] } | null
    if (!ids) return
    this.db.transaction(() => {
      for (const listId of ids.listIds ?? []) {
        if (this.db.prepare('SELECT 1 FROM lists WHERE id = ?').get(listId)) this.removeList(listId)
        this.db.prepare("DELETE FROM view_preferences WHERE scope_type = 'list' AND scope_id = ?").run(listId)
      }
      for (const filterId of ids.filterIds ?? []) if (this.db.prepare('SELECT 1 FROM filters WHERE id = ?').get(filterId)) this.removeFilter(filterId)
      for (const tagId of ids.tagIds ?? []) if (this.db.prepare('SELECT 1 FROM tags WHERE id = ?').get(tagId)) this.removeTag(tagId)
      if (ids.folderId && this.db.prepare('SELECT 1 FROM folders WHERE id = ?').get(ids.folderId)) this.dissolveFolder(ids.folderId)
      this.setInternalSetting('sample_workspace_ids', null)
      this.setInternalSetting('sample_prompt_pending', false)
      this.setInternalSetting('sample_prompt_seen', true)
    })()
  }

  calendarRange(startIso: string, endIso: string): CalendarItemDTO[] {
    const rangeStart = new Date(startIso)
    const rangeEnd = new Date(endIso)
    const rows = this.db.prepare(`
      SELECT t.*, l.color AS list_color FROM tasks t
      JOIN lists l ON l.id = t.list_id
      WHERE t.status IN ('active', 'completed') AND l.archived_at IS NULL AND l.smart_visibility = 'all' AND (
        t.repeat_rule IS NOT NULL
        OR (t.start_at IS NOT NULL AND t.due_at IS NOT NULL AND t.start_at < ? AND t.due_at > ?)
        OR (t.start_at IS NOT NULL AND t.due_at IS NULL AND t.start_at >= ? AND t.start_at < ?)
        OR (t.start_at IS NULL AND t.due_at IS NOT NULL AND t.due_at >= ? AND t.due_at < ?)
        OR (t.local_date IS NOT NULL AND t.local_date < date(?, '+1 day') AND (
          (t.due_at IS NULL AND t.local_date >= date(?, '-1 day'))
          OR t.due_at >= ?
        ))
      )
    `).all(endIso, startIso, startIso, endIso, startIso, endIso, endIso, startIso, startIso) as Row[]
    const items: CalendarItemDTO[] = []
    for (const row of rows) {
      const task = this.hydrateTask(row)
      const listColor = String(row.list_color ?? '#3974F6')
      const baseStart = task.startAt ?? task.dueAt
      if (!baseStart && !task.localDate) continue
      if (!task.repeatRule) {
        const item: CalendarItemDTO = {
          kind: 'task', id: task.id, taskId: task.id, listId: task.listId, occurrenceKey: null, title: task.title,
          start: task.localDate ?? baseStart!, end: task.allDay && task.localDate ? allDayExclusiveEndDate(task.localDate, task.dueAt, task.timezone) : task.dueAt,
          allDay: task.allDay, priority: task.priority, completed: task.status === 'completed', listColor, tagIds: task.tags.map((tag) => tag.id), parentPath: task.parentPath
        }
        if (calendarItemOverlaps(item.start, item.end, item.allDay, task.timezone, rangeStart, rangeEnd)) items.push(item)
        continue
      }
      const anchor = task.allDay && task.localDate
        ? zonedMidnightToUtc(task.localDate, task.timezone)
        : new Date(baseStart!)
      const duration = task.startAt && task.dueAt ? new Date(task.dueAt).getTime() - new Date(task.startAt).getTime() : 0
      const allDayDuration = task.allDay && task.localDate ? allDaySpanDays(task.localDate, task.dueAt, task.timezone) * 86_400_000 : 0
      const occurrenceRangeStart = new Date(rangeStart.getTime() - Math.max(0, duration, allDayDuration))
      const dates = repeatOccurrencesBetween({
        rule: task.repeatRule,
        currentAnchor: anchor,
        seriesAnchor: this.scheduledSeriesAnchor(task.id, anchor),
        processedCount: this.processedOccurrenceCount(task.id),
        rangeStart: occurrenceRangeStart,
        rangeEnd
      })
      const createOccurrenceItem = (key: string, date: Date, occurrence?: Row): CalendarItemDTO => {
        const occurrenceAllDay = occurrence?.override_all_day === null || occurrence?.override_all_day === undefined ? task.allDay : Boolean(occurrence.override_all_day)
        const overrideStart = nullableString(occurrence?.override_start_at)
        const occurrenceLocalDate = nullableString(occurrence?.override_local_date)
          ?? (occurrenceAllDay ? dateKeyInTimeZone(overrideStart ? new Date(overrideStart) : date, task.timezone) : null)
        const itemStart = occurrenceAllDay ? occurrenceLocalDate! : overrideStart ?? date.toISOString()
        const overrideDueAt = nullableString(occurrence?.override_due_at)
        const itemEnd = occurrenceAllDay
          ? overrideDueAt
            ? allDayExclusiveEndDate(occurrenceLocalDate!, overrideDueAt, task.timezone)
            : addCalendarDays(occurrenceLocalDate!, task.localDate ? allDaySpanDays(task.localDate, task.dueAt, task.timezone) : 1)
          : overrideDueAt ?? (duration ? new Date(date.getTime() + duration).toISOString() : task.dueAt ? date.toISOString() : null)
        return {
          kind: 'task', id: `${task.id}:${key}`, taskId: task.id, listId: task.listId, occurrenceKey: key, title: task.title,
          start: itemStart, end: itemEnd, allDay: occurrenceAllDay, priority: task.priority,
          completed: Boolean(occurrence?.completed_at), listColor, tagIds: task.tags.map((tag) => tag.id), parentPath: task.parentPath
        }
      }
      const seenOccurrenceKeys = new Set<string>()
      for (const date of dates) {
        const key = date.toISOString()
        seenOccurrenceKeys.add(key)
        const occurrence = this.db.prepare('SELECT * FROM task_occurrences WHERE task_id = ? AND occurrence_key = ?').get(task.id, key) as Row | undefined
        if (occurrence?.deleted_at) continue
        const item = createOccurrenceItem(key, date, occurrence)
        if (calendarItemOverlaps(item.start, item.end, item.allDay, task.timezone, rangeStart, rangeEnd)) items.push(item)
      }
      const exceptionalOccurrences = this.db.prepare(`
        SELECT * FROM task_occurrences
        WHERE task_id = ? AND deleted_at IS NULL AND (
          completed_at IS NOT NULL OR override_start_at IS NOT NULL OR override_due_at IS NOT NULL
          OR override_all_day IS NOT NULL OR override_local_date IS NOT NULL
        )
      `).all(task.id) as Row[]
      for (const occurrence of exceptionalOccurrences) {
        const key = String(occurrence.occurrence_key)
        if (seenOccurrenceKeys.has(key)) continue
        const item = createOccurrenceItem(key, new Date(key), occurrence)
        if (calendarItemOverlaps(item.start, item.end, item.allDay, task.timezone, rangeStart, rangeEnd)) items.push(item)
      }
    }
    return items
  }

  updateOccurrence(input: UpdateTaskOccurrenceInput): void {
    const task = this.getTask(input.taskId)
    if (input.scope === 'series' || !input.occurrenceKey) {
      const dueAt = input.allDay && input.localDate ? allDayDueAtFromExclusiveEnd(input.localDate, input.startAt, input.dueAt, task.timezone) : input.dueAt
      this.db.transaction(() => {
        this.db.prepare(`UPDATE tasks SET start_at = ?, due_at = ?, local_date = ?, all_day = ?, revision = revision + 1, updated_at = ? WHERE id = ?`)
          .run(input.allDay && input.localDate ? null : input.startAt, dueAt, input.localDate, input.allDay ? 1 : 0, new Date().toISOString(), input.taskId)
        if (dueAt !== task.dueAt) this.rearmRelativeTaskReminders(input.taskId)
      })()
      return
    }
    const startAt = input.allDay && input.localDate ? zonedMidnightToUtc(input.localDate, task.timezone).toISOString() : input.startAt
    const dueAt = input.allDay && input.localDate ? allDayDueAtFromExclusiveEnd(input.localDate, input.startAt, input.dueAt, task.timezone) : input.dueAt
    this.db.prepare(`
      INSERT INTO task_occurrences(task_id, occurrence_key, override_start_at, override_due_at, override_all_day, override_local_date)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(task_id, occurrence_key) DO UPDATE SET
        override_start_at = excluded.override_start_at,
        override_due_at = excluded.override_due_at,
        override_all_day = excluded.override_all_day,
        override_local_date = excluded.override_local_date
    `).run(input.taskId, input.occurrenceKey, startAt, dueAt, input.allDay ? 1 : 0, input.localDate)
  }

  taskOccurrenceExceptions(taskId: string): Array<{ occurrenceKey: string; completedAt: string | null; deletedAt: string | null; overrideStartAt?: string | null; overrideDueAt?: string | null; overrideAllDay?: boolean | null; overrideLocalDate?: string | null }> {
    this.getTask(taskId)
    return (this.db.prepare('SELECT occurrence_key, completed_at, deleted_at, override_start_at, override_due_at, override_all_day, override_local_date FROM task_occurrences WHERE task_id = ? ORDER BY occurrence_key').all(taskId) as Row[])
      .map((row) => ({
        occurrenceKey: String(row.occurrence_key),
        completedAt: nullableString(row.completed_at),
        deletedAt: nullableString(row.deleted_at),
        overrideStartAt: nullableString(row.override_start_at),
        overrideDueAt: nullableString(row.override_due_at),
        overrideAllDay: row.override_all_day === null || row.override_all_day === undefined ? null : Boolean(row.override_all_day),
        overrideLocalDate: nullableString(row.override_local_date)
      }))
  }

  listTemplates(): TaskTemplateDTO[] {
    return (this.db.prepare('SELECT * FROM task_templates ORDER BY created_at DESC, id').all() as Row[]).map(hydrateTaskTemplate)
  }

  createTemplate(name: string, taskId: string): TaskTemplateDTO {
    const task = this.getTask(taskId)
    const trimmed = name.trim()
    if (!trimmed) throw new AppException('VALIDATION_ERROR', '模板名称不能为空')
    const id = randomUUID()
    const now = new Date().toISOString()
    const snapshot: CreateTaskInput = {
      title: task.title, listId: task.listId, sectionId: task.sectionId, description: task.description, descriptionText: task.descriptionText,
      priority: task.priority, startAt: task.startAt, dueAt: task.dueAt, allDay: task.allDay, localDate: task.localDate, timezone: task.timezone,
      repeatRule: task.repeatRule, estimatedFocusMinutes: task.estimatedFocusMinutes, tags: task.tags.map((tag) => tag.id),
      checkItems: task.checkItems.map((item) => ({ title: item.title, completed: false, position: item.position, dueAt: item.dueAt, reminderAt: item.reminderAt })),
      reminders: task.reminders.map((item) => ({ offsetMinutes: item.offsetMinutes, triggerAt: item.triggerAt }))
    }
    this.db.prepare('INSERT INTO task_templates(id, name, snapshot_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, trimmed, JSON.stringify(snapshot), now, now)
    return this.getTemplate(id)
  }

  createTaskFromTemplate(templateId: string, overrides: Partial<CreateTaskInput> = {}): TaskDTO {
    const template = this.getTemplate(templateId)
    const snapshot = { ...template.snapshot }
    if (snapshot.listId && !this.db.prepare('SELECT 1 FROM lists WHERE id = ?').get(snapshot.listId)) { snapshot.listId = 'inbox'; snapshot.sectionId = null }
    if (snapshot.sectionId && !this.db.prepare('SELECT 1 FROM sections WHERE id = ?').get(snapshot.sectionId)) snapshot.sectionId = null
    if (snapshot.tags) snapshot.tags = snapshot.tags.filter((id) => this.db.prepare('SELECT 1 FROM tags WHERE id = ?').get(id))
    return this.createTask({ ...snapshot, ...overrides })
  }

  removeTemplate(id: string): void {
    const result = this.db.prepare('DELETE FROM task_templates WHERE id = ?').run(id)
    if (!result.changes) throw new AppException('NOT_FOUND', '任务模板不存在')
  }

  private getTemplate(id: string): TaskTemplateDTO {
    const row = this.db.prepare('SELECT * FROM task_templates WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '任务模板不存在')
    return hydrateTaskTemplate(row)
  }

  currentFocus(): FocusSessionDTO | null {
    const row = this.db.prepare('SELECT * FROM focus_sessions LIMIT 1').get() as Row | undefined
    return row ? hydrateFocusSession(row) : null
  }

  startFocus(input: CreateFocusSessionInput): FocusSessionDTO {
    if (this.currentFocus()) throw new AppException('CONFLICT', '已有正在进行的专注')
    validateFocusLink(input.linkKind, input.linkId)
    const phase = input.mode === 'stopwatch' ? 'focus' : input.phase ?? 'focus'
    const settings = this.getSettings().focus ?? DEFAULT_SETTINGS.focus!
    const targetSeconds = input.mode === 'stopwatch'
      ? null
      : input.targetSeconds ?? (phase === 'focus' ? settings.focusMinutes : phase === 'long-break' ? settings.longBreakMinutes : settings.shortBreakMinutes) * 60
    if (targetSeconds !== null && (!Number.isInteger(targetSeconds) || targetSeconds <= 0 || targetSeconds > 86_400)) {
      throw new AppException('VALIDATION_ERROR', '专注时长无效')
    }
    const linkedTitle = input.linkKind && input.linkId ? this.resolveLinkedTitle(input.linkKind, input.linkId) : null
    const id = randomUUID()
    this.db.prepare(`
      INSERT INTO focus_sessions(id, mode, phase, status, linked_kind, linked_id, linked_title, started_at, paused_seconds, target_seconds, note)
      VALUES (?, ?, ?, 'running', ?, ?, ?, ?, 0, ?, ?)
    `).run(id, input.mode, phase, input.linkKind ?? null, input.linkId ?? null, linkedTitle, new Date().toISOString(), targetSeconds, input.note?.trim() ?? '')
    return this.currentFocus()!
  }

  pauseFocus(): FocusSessionDTO {
    const current = this.requireFocus()
    if (current.status === 'paused') return current
    this.db.prepare("UPDATE focus_sessions SET status = 'paused', paused_at = ? WHERE id = ?")
      .run(new Date().toISOString(), current.id)
    return this.requireFocus()
  }

  resumeFocus(): FocusSessionDTO {
    const current = this.requireFocus()
    if (current.status === 'running') return current
    const pausedAt = current.pausedAt ? new Date(current.pausedAt).getTime() : Date.now()
    const pausedSeconds = current.pausedSeconds + Math.max(0, Math.floor((Date.now() - pausedAt) / 1000))
    this.db.prepare("UPDATE focus_sessions SET status = 'running', paused_at = NULL, paused_seconds = ? WHERE id = ?")
      .run(pausedSeconds, current.id)
    return this.requireFocus()
  }

  finishFocus(note?: string, completion?: { endedAt: string; durationSeconds: number }): FocusRecordDTO | null {
    const current = this.requireFocus()
    const finishedAt = Date.now()
    const startedAt = Date.parse(current.startedAt)
    const currentPause = current.status === 'paused' && current.pausedAt
      ? Math.max(0, Math.floor((finishedAt - new Date(current.pausedAt).getTime()) / 1000))
      : 0
    const durationSeconds = completion?.durationSeconds ?? Math.max(1, Math.floor((finishedAt - startedAt) / 1000) - current.pausedSeconds - currentPause)
    const endedAt = completion?.endedAt ?? new Date(Math.max(finishedAt, startedAt + durationSeconds * 1000)).toISOString()
    if (!Number.isInteger(durationSeconds) || durationSeconds <= 0 || durationSeconds > 604_800 || !Number.isFinite(Date.parse(endedAt)) || Date.parse(endedAt) <= startedAt) throw new AppException('VALIDATION_ERROR', '专注完成时间无效')
    let record: FocusRecordDTO | null = null
    this.db.transaction(() => {
      if (current.phase === 'focus') {
        record = this.addFocusRecord({
          mode: current.mode,
          linkedKind: current.linkedKind,
          linkedId: current.linkedId,
          linkedTitle: current.linkedTitle,
          startedAt: current.startedAt,
          endedAt,
          durationSeconds,
          pomodoroCount: current.mode === 'pomodoro' ? 1 : 0,
          note: note?.trim() ?? current.note
        })
      }
      this.db.prepare('DELETE FROM focus_sessions WHERE id = ?').run(current.id)
    })()
    return record
  }

  cancelFocus(): void {
    const result = this.db.prepare('DELETE FROM focus_sessions').run()
    if (!result.changes) throw new AppException('NOT_FOUND', '没有正在进行的专注')
  }

  listFocusRecords(start?: string, end?: string): FocusRecordDTO[] {
    const where: string[] = []
    const params: string[] = []
    if (start) { where.push('started_at >= ?'); params.push(start) }
    if (end) { where.push('started_at < ?'); params.push(end) }
    const rows = this.db.prepare(`SELECT * FROM focus_records${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY started_at DESC, id`).all(...params) as Row[]
    return rows.map(hydrateFocusRecord)
  }

  private listOverlappingFocusRecords(start: string, end: string): FocusRecordDTO[] {
    const rows = this.db.prepare(`
      SELECT * FROM focus_records
      WHERE ended_at > ? AND started_at < ?
      ORDER BY started_at DESC, id
    `).all(start, end) as Row[]
    return rows.map(hydrateFocusRecord)
  }

  addFocusRecord(input: CreateFocusRecordInput): FocusRecordDTO {
    const startedAt = new Date(input.startedAt)
    const endedAt = new Date(input.endedAt)
    if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime()) || endedAt <= startedAt) throw new AppException('VALIDATION_ERROR', '专注记录时间无效')
    if (!Number.isInteger(input.durationSeconds) || input.durationSeconds <= 0 || input.durationSeconds > 604_800) throw new AppException('VALIDATION_ERROR', '专注记录时长无效')
    const pomodoroCount = input.pomodoroCount ?? (input.mode === 'pomodoro' ? 1 : 0)
    validatePomodoroCount(input.mode, pomodoroCount)
    validateFocusLink(input.linkedKind, input.linkedId)
    const linkedTitle = input.linkedKind && input.linkedId ? input.linkedTitle ?? this.resolveLinkedTitle(input.linkedKind, input.linkedId) : null
    const id = randomUUID()
    const createdAt = new Date().toISOString()
    this.db.prepare(`
      INSERT INTO focus_records(id, mode, linked_kind, linked_id, linked_title, started_at, ended_at, duration_seconds, pomodoro_count, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.mode, input.linkedKind ?? null, input.linkedId ?? null, linkedTitle, input.startedAt, input.endedAt, input.durationSeconds, pomodoroCount, input.note?.trim() ?? '', createdAt)
    return this.getFocusRecord(id)
  }

  updateFocusRecord(id: string, patch: Partial<CreateFocusRecordInput>): FocusRecordDTO {
    const current = this.getFocusRecord(id)
    const next: CreateFocusRecordInput = {
      mode: patch.mode ?? current.mode,
      linkedKind: patch.linkedKind === undefined ? current.linkedKind : patch.linkedKind,
      linkedId: patch.linkedId === undefined ? current.linkedId : patch.linkedId,
      linkedTitle: patch.linkedTitle === undefined ? current.linkedTitle : patch.linkedTitle,
      startedAt: patch.startedAt ?? current.startedAt,
      endedAt: patch.endedAt ?? current.endedAt,
      durationSeconds: patch.durationSeconds ?? current.durationSeconds,
      pomodoroCount: patch.pomodoroCount ?? (patch.mode === 'stopwatch' ? 0 : current.pomodoroCount),
      note: patch.note ?? current.note
    }
    const startedAt = new Date(next.startedAt)
    const endedAt = new Date(next.endedAt)
    if (!Number.isFinite(startedAt.getTime()) || !Number.isFinite(endedAt.getTime()) || endedAt <= startedAt) throw new AppException('VALIDATION_ERROR', '专注记录时间无效')
    if (!Number.isInteger(next.durationSeconds) || next.durationSeconds <= 0 || next.durationSeconds > 604_800) throw new AppException('VALIDATION_ERROR', '专注记录时长无效')
    validatePomodoroCount(next.mode, next.pomodoroCount ?? 0)
    validateFocusLink(next.linkedKind, next.linkedId)
    const linkedTitle = next.linkedKind && next.linkedId
      ? patch.linkedTitle !== undefined
        ? patch.linkedTitle
        : patch.linkedKind !== undefined || patch.linkedId !== undefined
          ? this.resolveLinkedTitle(next.linkedKind, next.linkedId)
          : next.linkedTitle
      : null
    this.db.prepare(`UPDATE focus_records SET mode = ?, linked_kind = ?, linked_id = ?, linked_title = ?, started_at = ?, ended_at = ?, duration_seconds = ?, pomodoro_count = ?, note = ? WHERE id = ?`)
      .run(next.mode, next.linkedKind ?? null, next.linkedId ?? null, linkedTitle, next.startedAt, next.endedAt, next.durationSeconds, next.pomodoroCount ?? 0, next.note?.trim() ?? '', id)
    return this.getFocusRecord(id)
  }

  removeFocusRecord(id: string): void {
    const result = this.db.prepare('DELETE FROM focus_records WHERE id = ?').run(id)
    if (!result.changes) throw new AppException('NOT_FOUND', '专注记录不存在')
  }

  focusStats(start: string, end: string): FocusStatsDTO {
    const records = this.listFocusRecords(start, end)
    const daily = new Map<string, { seconds: number; sessions: number }>()
    const byEntity = new Map<string, { kind: FocusStatsDTO['byEntity'][number]['kind']; id: string | null; title: string; seconds: number }>()
    for (const record of records) {
      const date = dateToLocalKey(new Date(record.startedAt))
      const day = daily.get(date) ?? { seconds: 0, sessions: 0 }
      day.seconds += record.durationSeconds; day.sessions += record.pomodoroCount; daily.set(date, day)
      const key = record.linkedKind && record.linkedId ? `${record.linkedKind}:${record.linkedId}` : 'unlinked'
      const entity = byEntity.get(key) ?? { kind: record.linkedKind ?? 'unlinked', id: record.linkedId, title: record.linkedTitle ?? '未关联', seconds: 0 }
      entity.seconds += record.durationSeconds; byEntity.set(key, entity)
    }
    return {
      totalSeconds: records.reduce((sum, item) => sum + item.durationSeconds, 0),
      sessionCount: records.reduce((sum, item) => sum + item.pomodoroCount, 0),
      focusedDays: daily.size,
      daily: [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, ...value })),
      byEntity: [...byEntity.values()].sort((a, b) => b.seconds - a.seconds)
    }
  }

  private getFocusRecord(id: string): FocusRecordDTO {
    const row = this.db.prepare('SELECT * FROM focus_records WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '专注记录不存在')
    return hydrateFocusRecord(row)
  }

  private requireFocus(): FocusSessionDTO {
    const current = this.currentFocus()
    if (!current) throw new AppException('NOT_FOUND', '没有正在进行的专注')
    return current
  }

  private resolveLinkedTitle(kind: 'task' | 'habit', id: string): string {
    if (kind === 'task') return this.getTask(id).title
    return this.getHabit(id).name
  }

  listHabits(includeArchived = false): HabitDTO[] {
    const rows = this.db.prepare(`SELECT * FROM habits${includeArchived ? '' : ' WHERE archived_at IS NULL'} ORDER BY position, created_at`).all() as Row[]
    return rows.map(hydrateHabit)
  }

  createHabit(input: CreateHabitInput): HabitDTO {
    const name = input.name.trim()
    if (!name) throw new AppException('VALIDATION_ERROR', '习惯名称不能为空')
    const frequency = input.frequency ?? { type: 'daily', target: 1, daysOfWeek: [] }
    validateHabitFrequency(frequency)
    validateHabitReminderTimes(input.reminderTimes ?? [])
    const id = randomUUID()
    const now = new Date().toISOString()
    this.db.prepare(`
      INSERT INTO habits(id, name, encouragement, icon, color, section, frequency_json, check_in_mode, target_amount, unit, reminder_times_json, show_in_today, show_in_next7, logs_enabled, checked_style, position, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, input.encouragement?.trim() ?? '', input.icon ?? 'check', input.color ?? '#5B8FF9', input.section ?? 'other', JSON.stringify(frequency), input.checkInMode ?? 'complete', input.targetAmount ?? 1, input.unit?.trim() || '次', JSON.stringify(input.reminderTimes ?? []), input.showInToday === false ? 0 : 1, input.showInNext7 === false ? 0 : 1, input.logsEnabled === false ? 0 : 1, input.checkedStyle ?? 'check', Date.now(), now, now)
    return this.getHabit(id)
  }

  updateHabit(id: string, patch: HabitPatchInput): HabitDTO {
    const current = this.getHabit(id)
    const next = {
      ...current,
      ...patch,
      name: patch.name?.trim() ?? current.name,
      frequency: patch.frequency ?? current.frequency,
      reminderTimes: patch.reminderTimes ?? current.reminderTimes
    }
    if (!next.name) throw new AppException('VALIDATION_ERROR', '习惯名称不能为空')
    validateHabitFrequency(next.frequency)
    validateHabitReminderTimes(next.reminderTimes)
    this.db.prepare(`
      UPDATE habits SET name = ?, encouragement = ?, icon = ?, color = ?, section = ?, frequency_json = ?, check_in_mode = ?, target_amount = ?, unit = ?, reminder_times_json = ?, show_in_today = ?, show_in_next7 = ?, logs_enabled = ?, checked_style = ?, position = ?, updated_at = ? WHERE id = ?
    `).run(next.name, next.encouragement, next.icon, next.color, next.section, JSON.stringify(next.frequency), next.checkInMode, next.targetAmount, next.unit, JSON.stringify(next.reminderTimes), next.showInToday ? 1 : 0, next.showInNext7 ? 1 : 0, next.logsEnabled ? 1 : 0, next.checkedStyle, next.position, new Date().toISOString(), id)
    return this.getHabit(id)
  }

  archiveHabit(id: string): HabitDTO {
    this.getHabit(id)
    this.db.prepare('UPDATE habits SET archived_at = ?, updated_at = ? WHERE id = ?').run(new Date().toISOString(), new Date().toISOString(), id)
    return this.getHabit(id)
  }

  restoreHabit(id: string): HabitDTO {
    this.getHabit(id)
    this.db.prepare('UPDATE habits SET archived_at = NULL, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id)
    return this.getHabit(id)
  }

  removeHabit(id: string): void {
    const result = this.db.prepare('DELETE FROM habits WHERE id = ?').run(id)
    if (!result.changes) throw new AppException('NOT_FOUND', '习惯不存在')
  }

  getHabit(id: string): HabitDTO {
    const row = this.db.prepare('SELECT * FROM habits WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '习惯不存在')
    return hydrateHabit(row)
  }

  habitReminderCandidates(now = new Date()): HabitReminderCandidate[] {
    const result: HabitReminderCandidate[] = []
    const today = dateToLocalKey(now)
    for (const localDate of [today, addLocalDays(today, 1)]) {
      for (const habit of this.listHabits(false)) {
        if (!isHabitScheduled(habit, localDate)) continue
        if (habit.frequency.type === 'weekly') {
          const weekStart = weekKey(localDate)
          const completed = this.db.prepare('SELECT COUNT(*) AS count FROM habit_checkins WHERE habit_id = ? AND local_date >= ? AND local_date < ? AND completed = 1')
            .get(habit.id, weekStart, addLocalDays(weekStart, 7)) as { count: number }
          if (completed.count >= habit.frequency.target) continue
        }
        const checkIn = this.db.prepare('SELECT completed FROM habit_checkins WHERE habit_id = ? AND local_date = ?').get(habit.id, localDate) as { completed: number } | undefined
        if (checkIn?.completed) continue
        for (const reminderTime of habit.reminderTimes) {
          const fired = this.db.prepare('SELECT 1 FROM habit_reminder_fires WHERE habit_id = ? AND local_date = ? AND reminder_time = ?').get(habit.id, localDate, reminderTime)
          if (fired) continue
          result.push({ reminderId: `habit:${habit.id}:${localDate}:${reminderTime}`, habitId: habit.id, title: habit.name, triggerAt: new Date(`${localDate}T${reminderTime}:00`).toISOString() })
        }
      }
    }
    return result.sort((left, right) => left.triggerAt.localeCompare(right.triggerAt))
  }

  markHabitReminderFired(candidate: HabitReminderCandidate): void {
    const match = candidate.reminderId.match(/^habit:([^:]+):(\d{4}-\d{2}-\d{2}):(([01]\d|2[0-3]):[0-5]\d)$/)
    if (!match || match[1] !== candidate.habitId) return
    const [, habitId, localDate, reminderTime] = match
    this.db.prepare('INSERT OR IGNORE INTO habit_reminder_fires(habit_id, local_date, reminder_time, fired_at) VALUES (?, ?, ?, ?)')
      .run(habitId, localDate, reminderTime, new Date().toISOString())
    this.db.prepare("DELETE FROM habit_reminder_fires WHERE local_date < date('now', 'localtime', '-35 days')").run()
  }

  listHabitCheckIns(habitId: string, start?: string, end?: string): HabitCheckInDTO[] {
    this.getHabit(habitId)
    const where = ['habit_id = ?']
    const params: string[] = [habitId]
    if (start) { where.push('local_date >= ?'); params.push(start) }
    if (end) { where.push('local_date < ?'); params.push(end) }
    return (this.db.prepare(`SELECT * FROM habit_checkins WHERE ${where.join(' AND ')} ORDER BY local_date`).all(...params) as Row[]).map(hydrateHabitCheckIn)
  }

  setHabitCheckIn(habitId: string, localDate: string, amount: number, note = '', mood: HabitCheckInDTO['mood'] = null): HabitCheckInDTO {
    const habit = this.getHabit(habitId)
    if (!isHabitScheduled(habit, localDate) || localDate > dateToLocalKey(new Date())) throw new AppException('VALIDATION_ERROR', '该日期不能打卡')
    if (habit.archivedAt) throw new AppException('CONFLICT', '已归档习惯不能新增打卡')
    const existing = this.db.prepare('SELECT amount FROM habit_checkins WHERE habit_id = ? AND local_date = ?').get(habitId, localDate) as { amount: number } | undefined
    const nextAmount = habit.checkInMode === 'auto' ? (existing?.amount ?? 0) + 1 : habit.checkInMode === 'complete' ? habit.targetAmount : amount
    if (!Number.isFinite(nextAmount) || nextAmount < 0 || nextAmount > 1_000_000) throw new AppException('VALIDATION_ERROR', '打卡数量无效')
    const now = new Date().toISOString()
    this.db.prepare(`
      INSERT INTO habit_checkins(id, habit_id, local_date, amount, completed, mood, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(habit_id, local_date) DO UPDATE SET amount = excluded.amount, completed = excluded.completed, mood = excluded.mood, note = excluded.note, updated_at = excluded.updated_at
    `).run(randomUUID(), habitId, localDate, nextAmount, nextAmount >= habit.targetAmount ? 1 : 0, mood, note.trim(), now, now)
    return hydrateHabitCheckIn(this.db.prepare('SELECT * FROM habit_checkins WHERE habit_id = ? AND local_date = ?').get(habitId, localDate) as Row)
  }

  removeHabitCheckIn(habitId: string, localDate: string): void {
    this.getHabit(habitId)
    const result = this.db.prepare('DELETE FROM habit_checkins WHERE habit_id = ? AND local_date = ?').run(habitId, localDate)
    if (!result.changes) throw new AppException('NOT_FOUND', '习惯打卡不存在')
  }

  habitStats(id: string, start: string, end: string): HabitStatsDTO {
    const habit = this.getHabit(id)
    const checkIns = this.listHabitCheckIns(id, start, end)
    const history = this.listHabitCheckIns(id)
    const completed = history.filter((item) => item.completed).map((item) => item.localDate)
    const streaks = habitStreakSummary(habit.frequency, completed, dateToLocalKey(new Date()))
    return {
      completedDays: checkIns.filter((item) => item.completed).length,
      ...streaks,
      totalAmount: history.reduce((sum, item) => sum + item.amount, 0),
      checkIns
    }
  }

  calendarEntries(startIso: string, endIso: string, options: CalendarEntryOptions = {}): CalendarEntryDTO[] {
    const include = { tasks: options.tasks !== false, habits: options.habits !== false, focus: options.focus !== false }
    const entries: CalendarEntryDTO[] = include.tasks ? this.calendarRange(startIso, endIso) : []
    if (include.habits) {
      const startDate = dateToLocalKey(new Date(startIso))
      const endDate = dateToLocalKey(new Date(endIso))
      const habits = this.listHabits(false)
      const checkIns = new Map<string, HabitCheckInDTO>()
      for (const habit of habits) for (const item of this.listHabitCheckIns(habit.id, startDate, endDate)) checkIns.set(`${habit.id}:${item.localDate}`, item)
      for (const date of localDateRange(startDate, endDate)) for (const habit of habits) {
        if (!isHabitScheduled(habit, date)) continue
        entries.push({ kind: 'habit', id: `habit:${habit.id}:${date}`, habitId: habit.id, title: habit.name, start: `${date}T09:00:00`, end: null, allDay: false, completed: checkIns.get(`${habit.id}:${date}`)?.completed ?? false, color: habit.color })
      }
    }
    if (include.focus) {
      for (const record of this.listOverlappingFocusRecords(startIso, endIso)) entries.push({
        kind: 'focus', id: `focus:${record.id}`, recordId: record.id, title: record.linkedTitle ? `专注 · ${record.linkedTitle}` : '专注',
        start: record.startedAt, end: record.endedAt, allDay: false, color: '#8B5CF6'
      })
    }
    return entries
  }

  listAssets(kind?: AssetDTO['kind']): AssetDTO[] {
    const rows = kind
      ? this.db.prepare('SELECT * FROM assets WHERE kind = ? ORDER BY created_at, id').all(kind)
      : this.db.prepare('SELECT * FROM assets ORDER BY created_at, id').all()
    return (rows as Row[]).map(hydrateAsset)
  }

  getAsset(id: string): AssetDTO {
    const row = this.db.prepare('SELECT * FROM assets WHERE id = ?').get(id) as Row | undefined
    if (!row) throw new AppException('NOT_FOUND', '资源不存在')
    return hydrateAsset(row)
  }

  createAsset(input: Omit<AssetDTO, 'id' | 'createdAt'>, metadata: Record<string, unknown> = {}): AssetDTO {
    const id = randomUUID()
    this.db.prepare(`
      INSERT INTO assets(id, kind, relative_path, original_name, mime_type, size, sha256, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, input.kind, input.relativePath, input.originalName, input.mimeType, input.size, input.sha256, JSON.stringify(metadata), new Date().toISOString())
    return this.getAsset(id)
  }

  attachAssetToTask(taskId: string, assetId: string, name: string): AttachmentDTO {
    this.getTask(taskId)
    const asset = this.getAsset(assetId)
    if (asset.kind !== 'attachment') throw new AppException('VALIDATION_ERROR', '资源不是附件')
    const count = (this.db.prepare('SELECT COUNT(*) AS count FROM task_attachments WHERE task_id = ?').get(taskId) as { count: number }).count
    if (count >= 20) throw new AppException('CONFLICT', '每个任务最多添加 20 个附件')
    const id = randomUUID()
    const createdAt = new Date().toISOString()
    this.db.prepare('INSERT INTO task_attachments(id, task_id, asset_id, name, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, taskId, assetId, name, createdAt)
    return { id, taskId, assetId, name, mimeType: asset.mimeType, size: asset.size, createdAt }
  }

  taskAttachments(taskId: string): AttachmentDTO[] {
    return this.getTask(taskId).attachments ?? []
  }

  removeTaskAttachment(id: string): { taskId: string; asset: AssetDTO | null } {
    const row = this.db.prepare('SELECT task_id, asset_id FROM task_attachments WHERE id = ?').get(id) as { task_id: string; asset_id: string } | undefined
    if (!row) throw new AppException('NOT_FOUND', '附件不存在')
    const asset = this.getAsset(row.asset_id)
    let deletedAsset: AssetDTO | null = null
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM task_attachments WHERE id = ?').run(id)
      const referenced = this.db.prepare('SELECT 1 FROM task_attachments WHERE asset_id = ? LIMIT 1').get(row.asset_id)
      if (!referenced) { this.db.prepare('DELETE FROM assets WHERE id = ?').run(row.asset_id); deletedAsset = asset }
    })()
    return { taskId: row.task_id, asset: deletedAsset }
  }

  listImportedFonts(): FontAssetDTO[] {
    return (this.db.prepare("SELECT * FROM assets WHERE kind = 'font' ORDER BY created_at, id").all() as Row[]).map((row) => {
      const asset = hydrateAsset(row)
      const metadata = safeJson(String(row.metadata_json), {} as Record<string, unknown>)
      return { ...asset, kind: 'font', family: String(metadata.family ?? asset.originalName.replace(/\.[^.]+$/, '')) }
    })
  }

  removeAsset(id: string): AssetDTO {
    const asset = this.getAsset(id)
    const settings = this.getSettings()
    if (settings.appearance?.backgroundAssetId === id || settings.appearance?.fontAssetId === id) throw new AppException('CONFLICT', '资源正在使用，请先从外观设置中移除')
    if (settings.profile?.avatarAssetId === id) throw new AppException('CONFLICT', '头像正在使用，请先恢复默认头像')
    if (this.db.prepare('SELECT 1 FROM task_attachments WHERE asset_id = ? LIMIT 1').get(id)) throw new AppException('CONFLICT', '附件仍被任务引用，请从任务中移除')
    this.db.prepare('DELETE FROM assets WHERE id = ?').run(id)
    return asset
  }

  getSettings(): SettingsDTO {
    const result = JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) as SettingsDTO
    const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{ key: keyof SettingsDTO; value: string }>
    for (const row of rows) {
      if (row.key in result) (result as unknown as Record<string, unknown>)[row.key] = safeJson(row.value, result[row.key])
    }
    const storedAppearance: Partial<AppearanceSettingsDTO> = result.appearance ?? {}
    const themeSource: AppearanceSettingsDTO['themeSource'] = storedAppearance.themeSource
      ?? (storedAppearance.backgroundAssetId || storedAppearance.backgroundPreset ? 'image' : 'color')
    const appearance = {
      ...DEFAULT_SETTINGS.appearance!,
      ...storedAppearance,
      themeSource
    }
    const profile: ProfileSettingsDTO = { ...DEFAULT_SETTINGS.profile!, ...(result.profile ?? {}) }
    const storedFeatures: Partial<FeatureSettingsDTO> = result.features ?? {}
    const features = {
      ...DEFAULT_SETTINGS.features!,
      ...storedFeatures,
      order: normalizeActivityRailOrder(storedFeatures.order)
    }
    return {
      ...DEFAULT_SETTINGS,
      ...result,
      features,
      appearance,
      profile,
      focus: { ...DEFAULT_SETTINGS.focus!, ...(result.focus ?? {}) },
      smartLists: { ...DEFAULT_SETTINGS.smartLists!, ...(result.smartLists ?? {}) },
      sidebarSections: { ...DEFAULT_SETTINGS.sidebarSections!, ...(result.sidebarSections ?? {}) }
    }
  }

  updateSettings(patch: Partial<SettingsDTO>): SettingsDTO {
    const statement = this.db.prepare(`INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
    this.db.transaction(() => {
      for (const [key, value] of Object.entries(patch)) if (value !== undefined) statement.run(key, JSON.stringify(value))
    })()
    return this.getSettings()
  }

  reminderCandidates(): ReminderCandidate[] {
    return this.db.prepare(`
      SELECT 'task' AS kind, r.id AS reminder_id, r.task_id, NULL AS check_item_id, t.title, t.due_at, r.offset_minutes, r.trigger_at, r.snoozed_until, r.fired_at
      FROM reminders r JOIN tasks t ON t.id = r.task_id
      WHERE t.status = 'active'
      UNION ALL
      SELECT 'check-item' AS kind, 'check:' || c.id AS reminder_id, c.task_id, c.id AS check_item_id,
        c.title || ' · ' || t.title AS title, c.due_at, NULL AS offset_minutes, c.reminder_at AS trigger_at,
        NULL AS snoozed_until, c.reminder_fired_at AS fired_at
      FROM check_items c JOIN tasks t ON t.id = c.task_id
      WHERE t.status = 'active' AND c.completed = 0 AND c.reminder_at IS NOT NULL
    `).all().map((row: any) => ({
      kind: row.kind,
      reminderId: row.reminder_id,
      taskId: row.task_id,
      checkItemId: row.check_item_id,
      title: row.title,
      dueAt: row.due_at,
      offsetMinutes: row.offset_minutes,
      triggerAt: row.trigger_at,
      snoozedUntil: row.snoozed_until,
      firedAt: row.fired_at
    }))
  }

  markReminderFired(id: string): void {
    if (id.startsWith('check:')) {
      this.db.prepare('UPDATE check_items SET reminder_fired_at = ? WHERE id = ?').run(new Date().toISOString(), id.slice(6))
      return
    }
    this.db.prepare('UPDATE reminders SET fired_at = ?, snoozed_until = NULL WHERE id = ?').run(new Date().toISOString(), id)
  }

  snoozeReminder(id: string, minutes: number): void {
    if (id.startsWith('check:')) {
      this.db.prepare('UPDATE check_items SET reminder_at = ?, reminder_fired_at = NULL WHERE id = ?')
        .run(new Date(Date.now() + minutes * 60_000).toISOString(), id.slice(6))
      return
    }
    this.db.prepare('UPDATE reminders SET snoozed_until = ?, fired_at = NULL WHERE id = ?')
      .run(new Date(Date.now() + minutes * 60_000).toISOString(), id)
  }

  private hydrateTask(row: Row): TaskDTO {
    const id = String(row.id)
    const tags = (this.db.prepare(`
      SELECT g.id, g.name, g.color, g.icon, g.parent_tag_id, g.position, g.pinned
      FROM tags g JOIN task_tags tt ON tt.tag_id = g.id WHERE tt.task_id = ? ORDER BY tt.position, g.position
    `).all(id) as Row[]).map(hydrateTag)
    const reminders = (this.db.prepare(`SELECT id, task_id, offset_minutes, trigger_at, snoozed_until, fired_at FROM reminders WHERE task_id = ?`).all(id) as Row[]).map((item) => ({
      id: String(item.id), taskId: String(item.task_id), offsetMinutes: nullableNumber(item.offset_minutes), triggerAt: nullableString(item.trigger_at), snoozedUntil: nullableString(item.snoozed_until), firedAt: nullableString(item.fired_at)
    }))
    const attachments = (this.db.prepare(`
      SELECT ta.id, ta.task_id, ta.asset_id, ta.name, ta.created_at, a.mime_type, a.size
      FROM task_attachments ta JOIN assets a ON a.id = ta.asset_id
      WHERE ta.task_id = ? ORDER BY ta.created_at, ta.id
    `).all(id) as Row[]).map((item) => ({
      id: String(item.id), taskId: String(item.task_id), assetId: String(item.asset_id), name: String(item.name),
      mimeType: String(item.mime_type), size: Number(item.size), createdAt: String(item.created_at)
    }))
    const abandonedAt = nullableString(row.abandoned_at)
    return {
      id,
      listId: String(row.list_id),
      parentTaskId: nullableString(row.parent_task_id),
      sectionId: nullableString(row.section_id),
      parentPath: this.parentPath(nullableString(row.parent_task_id)),
      title: String(row.title),
      description: safeJson(String(row.description_json), EMPTY_DOCUMENT),
      descriptionText: String(row.description_text ?? ''),
      status: row.status === 'completed' && abandonedAt ? 'abandoned' : row.status as TaskDTO['status'],
      priority: row.priority as Priority,
      pinned: Boolean(row.pinned),
      startAt: nullableString(row.start_at),
      dueAt: nullableString(row.due_at),
      allDay: Boolean(row.all_day),
      localDate: nullableString(row.local_date),
      timezone: String(row.timezone),
      repeatRule: row.repeat_rule ? safeJson(String(row.repeat_rule), null as RepeatRuleDTO | null) : null,
      estimatedFocusMinutes: nullableNumber(row.estimated_focus_minutes),
      position: Number(row.position),
      revision: Number(row.revision),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      completedAt: nullableString(row.completed_at),
      abandonedAt,
      deletedAt: nullableString(row.deleted_at),
      tags,
      checkItems: this.getCheckItems(id),
      reminders,
      attachments
    }
  }

  private hydrateNote(row: Row): NoteDTO {
    const id = String(row.id)
    const tags = (this.db.prepare(`
      SELECT g.id, g.name, g.color, g.icon, g.parent_tag_id, g.position, g.pinned
      FROM tags g JOIN note_tags nt ON nt.tag_id = g.id WHERE nt.note_id = ? ORDER BY g.position, g.name
    `).all(id) as Row[]).map(hydrateTag)
    return {
      id,
      listId: String(row.list_id),
      sectionId: nullableString(row.section_id),
      title: String(row.title),
      content: safeJson(String(row.content_json), EMPTY_DOCUMENT),
      contentText: String(row.content_text ?? ''),
      pinned: Boolean(row.pinned),
      status: row.status as NoteDTO['status'],
      position: Number(row.position),
      revision: Number(row.revision),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      deletedAt: nullableString(row.deleted_at),
      tags
    }
  }

  private replaceTaskRelations(
    taskId: string,
    tags?: string[],
    reminders?: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>
  ): void {
    if (tags !== undefined) {
      this.db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId)
      const insert = this.db.prepare('INSERT OR IGNORE INTO task_tags(task_id, tag_id, position) VALUES (?, ?, ?)')
      tags.forEach((tagId, index) => insert.run(taskId, tagId, index))
    }
    if (reminders !== undefined) {
      this.db.prepare('DELETE FROM reminders WHERE task_id = ?').run(taskId)
      const insert = this.db.prepare('INSERT INTO reminders(id, task_id, offset_minutes, trigger_at) VALUES (?, ?, ?, ?)')
      for (const reminder of reminders) insert.run(randomUUID(), taskId, reminder.offsetMinutes, reminder.triggerAt)
    }
  }

  private rearmRelativeTaskReminders(taskId: string): void {
    this.db.prepare('UPDATE reminders SET fired_at = NULL, snoozed_until = NULL WHERE task_id = ? AND offset_minutes IS NOT NULL').run(taskId)
  }

  private replaceNoteTags(noteId: string, tags?: string[]): void {
    if (tags === undefined) return
    this.db.prepare('DELETE FROM note_tags WHERE note_id = ?').run(noteId)
    const insert = this.db.prepare('INSERT OR IGNORE INTO note_tags(note_id, tag_id) VALUES (?, ?)')
    for (const tagId of tags) insert.run(noteId, tagId)
  }

  private syncTaskFts(id: string, title: string, content: string): void {
    this.db.prepare('DELETE FROM task_fts WHERE id = ?').run(id)
    this.db.prepare('INSERT INTO task_fts(id, title, content) VALUES (?, ?, ?)').run(id, title, content)
  }

  private syncNoteFts(id: string, title: string, content: string): void {
    this.db.prepare('DELETE FROM note_fts WHERE id = ?').run(id)
    this.db.prepare('INSERT INTO note_fts(id, title, content) VALUES (?, ?, ?)').run(id, title, content)
  }

  private processedOccurrenceCount(taskId: string): number {
    return Number((this.db.prepare(`
      SELECT COUNT(*) AS count FROM task_occurrences
      WHERE task_id = ? AND (completed_at IS NOT NULL OR deleted_at IS NOT NULL)
    `).get(taskId) as { count: number }).count)
  }

  private nextTaskOccurrence(task: TaskDTO, anchor: Date): Date | null {
    const processedKeys = this.processedOccurrenceKeys(task.id)
    return nextUnprocessedRepeatOccurrence({
      rule: task.repeatRule!,
      cursor: anchor,
      seriesAnchor: this.scheduledSeriesAnchor(task.id, anchor),
      processedCount: processedKeys.size,
      processedKeys
    })
  }

  private processedOccurrenceKeys(taskId: string): Set<string> {
    const rows = this.db.prepare(`
      SELECT occurrence_key FROM task_occurrences
      WHERE task_id = ? AND (completed_at IS NOT NULL OR deleted_at IS NOT NULL)
    `).all(taskId) as Array<{ occurrence_key: string }>
    return new Set(rows.map((row) => row.occurrence_key))
  }

  private scheduledSeriesAnchor(taskId: string, fallback: Date): Date {
    const row = this.db.prepare(`
      SELECT MIN(occurrence_key) AS occurrence_key FROM task_occurrences
      WHERE task_id = ? AND (completed_at IS NOT NULL OR deleted_at IS NOT NULL)
    `).get(taskId) as { occurrence_key: string | null }
    if (!row.occurrence_key) return fallback
    const stored = new Date(row.occurrence_key)
    return Number.isFinite(stored.getTime()) && stored < fallback ? stored : fallback
  }

  private parentPath(parentTaskId: string | null): Array<{ id: string; title: string }> {
    const path: Array<{ id: string; title: string }> = []
    let currentId = parentTaskId
    const visited = new Set<string>()
    while (currentId && !visited.has(currentId) && path.length < 5) {
      visited.add(currentId)
      const row = this.db.prepare('SELECT id, title, parent_task_id FROM tasks WHERE id = ?').get(currentId) as { id: string; title: string; parent_task_id: string | null } | undefined
      if (!row) break
      path.unshift({ id: row.id, title: row.title })
      currentId = row.parent_task_id
    }
    return path
  }

  private taskDepth(id: string): number {
    const row = this.db.prepare('SELECT parent_task_id FROM tasks WHERE id = ?').get(id) as { parent_task_id: string | null } | undefined
    if (!row) throw new AppException('NOT_FOUND', '任务不存在')
    return this.parentPath(row.parent_task_id).length
  }

  private subtreeIds(id: string): string[] {
    const rows = this.db.prepare(`
      WITH RECURSIVE tree(id) AS (
        SELECT id FROM tasks WHERE id = ?
        UNION ALL SELECT t.id FROM tasks t JOIN tree p ON t.parent_task_id = p.id
      ) SELECT id FROM tree
    `).all(id) as Array<{ id: string }>
    if (!rows.length) throw new AppException('NOT_FOUND', '任务不存在')
    return rows.map((row) => row.id)
  }

  private subtreeHeight(id: string): number {
    const row = this.db.prepare(`
      WITH RECURSIVE tree(id, depth) AS (
        SELECT id, 1 FROM tasks WHERE id = ?
        UNION ALL SELECT t.id, p.depth + 1 FROM tasks t JOIN tree p ON t.parent_task_id = p.id
      ) SELECT MAX(depth) AS depth FROM tree
    `).get(id) as { depth: number | null }
    return row.depth ?? 1
  }

  private assertSectionBelongsToList(sectionId: string | null, listId: string): void {
    if (!sectionId) return
    const row = this.db.prepare('SELECT list_id FROM sections WHERE id = ?').get(sectionId) as { list_id: string } | undefined
    if (!row) throw new AppException('NOT_FOUND', '栏目不存在')
    if (row.list_id !== listId) throw new AppException('VALIDATION_ERROR', '栏目不属于目标清单')
  }

  private assertExactOrder(ids: string[], rows: Array<{ id: string }>, label: string): void {
    const expected = new Set(rows.map((row) => row.id))
    if (ids.length !== expected.size || new Set(ids).size !== ids.length || ids.some((id) => !expected.has(id))) {
      throw new AppException('VALIDATION_ERROR', `${label}排序内容不完整`)
    }
  }

  private assertScopeExists(scope: TaskScope): void {
    if (scope.kind === 'list') this.getList(scope.listId)
    if (scope.kind === 'folder') this.getFolder(scope.folderId)
    if (scope.kind === 'tag') this.getTag(scope.tagId)
    if (scope.kind === 'filter') this.getFilter(scope.filterId)
  }

  private getInternalSetting(key: string): unknown {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return row ? safeJson(row.value, null) : null
  }

  private setInternalSetting(key: string, value: unknown): void {
    this.db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, JSON.stringify(value))
  }

  private recordListActivity(task: Pick<TaskDTO, 'id' | 'listId' | 'title'>, action: ListActivityAction, occurredAt: string): void {
    const actorName = this.getSettings().profile?.nickname.trim() || '我'
    this.db.prepare(`
      INSERT INTO list_activities(id, list_id, task_id, task_title, actor_name, action, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), task.listId, task.id, task.title, actorName, action, occurredAt)
  }
}

function sortClause(sort: TaskQuery['sort'], direction: NonNullable<TaskQuery['direction']>): string {
  const sqlDirection = direction === 'desc' ? 'DESC' : 'ASC'
  switch (sort) {
    case 'due': return `CASE WHEN COALESCE(t.due_at, t.start_at) IS NULL THEN 1 ELSE 0 END, COALESCE(t.due_at, t.start_at) ${sqlDirection}, t.position ${sqlDirection}, t.id`
    case 'priority': return `CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 WHEN 'low' THEN 2 ELSE 3 END ${sqlDirection}, t.position ${sqlDirection}, t.id`
    case 'title': return `t.title COLLATE NOCASE ${sqlDirection}, t.position ${sqlDirection}, t.id`
    case 'created': return `t.created_at ${sqlDirection}, t.position ${sqlDirection}, t.id`
    case 'updated': return `t.updated_at ${sqlDirection}, t.position ${sqlDirection}, t.id`
    case 'tag': return `
      CASE WHEN EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id) THEN 0 ELSE 1 END,
      (SELECT tg.pinned FROM task_tags tt JOIN tags tg ON tg.id = tt.tag_id WHERE tt.task_id = t.id ORDER BY tg.pinned DESC, tg.position, tg.name COLLATE NOCASE LIMIT 1) ${direction === 'asc' ? 'DESC' : 'ASC'},
      (SELECT tg.position FROM task_tags tt JOIN tags tg ON tg.id = tt.tag_id WHERE tt.task_id = t.id ORDER BY tg.pinned DESC, tg.position, tg.name COLLATE NOCASE LIMIT 1) ${sqlDirection},
      (SELECT tg.name FROM task_tags tt JOIN tags tg ON tg.id = tt.tag_id WHERE tt.task_id = t.id ORDER BY tg.pinned DESC, tg.position, tg.name COLLATE NOCASE LIMIT 1) COLLATE NOCASE ${sqlDirection},
      t.position ${sqlDirection}, t.id`
    default: return `t.position ${sqlDirection}, t.id`
  }
}

function hydrateList(row: Row): ListDTO {
  return {
    id: String(row.id),
    folderId: nullableString(row.folder_id),
    name: String(row.name),
    color: String(row.color),
    icon: normalizeListIcon(row.icon, Boolean(row.system)),
    system: Boolean(row.system),
    position: Number(row.position),
    pinned: Boolean(row.pinned),
    archivedAt: nullableString(row.archived_at),
    itemCount: Number(row.item_count),
    taskCount: Number(row.task_count ?? 0),
    noteCount: Number(row.note_count ?? 0),
    viewType: row.view_type as ListViewType,
    contentType: row.content_type as ListContentType,
    smartVisibility: row.smart_visibility as SmartVisibility
  }
}

function hydrateSection(row: Row): SectionDTO {
  return { id: String(row.id), listId: String(row.list_id), name: String(row.name), position: Number(row.position) }
}

function hydrateTag(row: Row): TagDTO {
  return {
    id: String(row.id),
    name: String(row.name),
    color: String(row.color),
    icon: nullableString(row.icon),
    parentTagId: nullableString(row.parent_tag_id),
    position: Number(row.position),
    pinned: Boolean(row.pinned)
  }
}

function replaceTagInFilterExpression(expression: FilterExpression, sourceId: string, targetId: string): FilterExpression {
  const replaceCondition = (condition: FilterCondition): FilterCondition => {
    if (condition.field !== 'tag' || !condition.value.includes(sourceId)) return condition
    return { ...condition, value: [...new Set(condition.value.map((id) => id === sourceId ? targetId : id))] }
  }
  if (expression.kind === 'condition') return replaceCondition(expression)
  return {
    ...expression,
    children: expression.children.map((child) => child.kind === 'condition'
      ? replaceCondition(child)
      : { ...child, children: child.children.map(replaceCondition) })
  }
}

function hydrateCheckItem(row: Row): CheckItemDTO {
  return {
    id: String(row.id), taskId: String(row.task_id), title: String(row.title), completed: Boolean(row.completed), position: Number(row.position),
    dueAt: nullableString(row.due_at), reminderAt: nullableString(row.reminder_at)
  }
}

function hydrateTaskTemplate(row: Row): TaskTemplateDTO {
  return {
    id: String(row.id),
    name: String(row.name),
    snapshot: safeJson(String(row.snapshot_json), { title: '' } as CreateTaskInput),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  }
}

function hydrateAsset(row: Row): AssetDTO {
  return {
    id: String(row.id),
    kind: row.kind as AssetDTO['kind'],
    relativePath: String(row.relative_path),
    originalName: String(row.original_name),
    mimeType: String(row.mime_type),
    size: Number(row.size),
    sha256: String(row.sha256),
    createdAt: String(row.created_at)
  }
}

function hydrateFocusSession(row: Row): FocusSessionDTO {
  return {
    id: String(row.id),
    mode: row.mode as FocusSessionDTO['mode'],
    phase: row.phase as FocusSessionDTO['phase'],
    status: row.status as FocusSessionDTO['status'],
    linkedKind: nullableString(row.linked_kind) as FocusSessionDTO['linkedKind'],
    linkedId: nullableString(row.linked_id),
    linkedTitle: nullableString(row.linked_title),
    startedAt: String(row.started_at),
    pausedAt: nullableString(row.paused_at),
    pausedSeconds: Number(row.paused_seconds),
    targetSeconds: nullableNumber(row.target_seconds),
    note: String(row.note ?? '')
  }
}

function validateFocusLink(kind: CreateFocusRecordInput['linkedKind'], id: string | null | undefined): void {
  if (Boolean(kind) !== Boolean(id)) throw new AppException('VALIDATION_ERROR', '专注关联类型与对象必须同时提供')
}

function validatePomodoroCount(mode: FocusMode, count: number): void {
  if (!Number.isInteger(count) || count < 0 || count > 10_000 || mode === 'stopwatch' && count !== 0) {
    throw new AppException('VALIDATION_ERROR', '番茄个数无效')
  }
}

function assertTaskSchedule(allDay: boolean, localDate: string | null, startAt: string | null, dueAt: string | null): void {
  if (allDay !== Boolean(localDate)) throw new AppException('VALIDATION_ERROR', '全天任务需要有效的本地日期，定时任务不能保留全天日期')
  if (allDay && startAt) throw new AppException('VALIDATION_ERROR', '全天任务不能同时保存开始时刻')
  if (!allDay && startAt && dueAt && new Date(dueAt).getTime() < new Date(startAt).getTime()) {
    throw new AppException('VALIDATION_ERROR', '结束时间不能早于开始时间')
  }
}

function allDaySpanDays(day: string, dueAt: string | null, timeZone: string): number {
  const end = allDayExclusiveEndDate(day, dueAt, timeZone)
  const startDate = new Date(`${day}T00:00:00.000Z`)
  const endDate = new Date(`${end}T00:00:00.000Z`)
  return Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000))
}

function shiftedAllDayDueAt(task: Pick<TaskDTO, 'localDate' | 'dueAt' | 'timezone'>, nextLocalDate: string): string {
  const spanDays = task.localDate ? allDaySpanDays(task.localDate, task.dueAt, task.timezone) : 1
  return localDateToEndIso(addCalendarDays(nextLocalDate, spanDays - 1), task.timezone)
}

function hydrateFocusRecord(row: Row): FocusRecordDTO {
  return {
    id: String(row.id),
    mode: row.mode as FocusMode,
    linkedKind: nullableString(row.linked_kind) as FocusRecordDTO['linkedKind'],
    linkedId: nullableString(row.linked_id),
    linkedTitle: nullableString(row.linked_title),
    startedAt: String(row.started_at),
    endedAt: String(row.ended_at),
    durationSeconds: Number(row.duration_seconds),
    pomodoroCount: Number(row.pomodoro_count),
    note: String(row.note ?? ''),
    createdAt: String(row.created_at)
  }
}

function hydrateHabit(row: Row): HabitDTO {
  return {
    id: String(row.id),
    name: String(row.name),
    encouragement: String(row.encouragement ?? ''),
    icon: String(row.icon),
    color: String(row.color),
    section: row.section as HabitDTO['section'],
    frequency: safeJson(String(row.frequency_json), { type: 'daily', target: 1, daysOfWeek: [] }),
    checkInMode: row.check_in_mode as HabitDTO['checkInMode'],
    targetAmount: Number(row.target_amount),
    unit: String(row.unit),
    reminderTimes: safeJson(String(row.reminder_times_json), [] as string[]),
    showInToday: Boolean(row.show_in_today),
    showInNext7: Boolean(row.show_in_next7),
    logsEnabled: Boolean(row.logs_enabled),
    checkedStyle: row.checked_style as HabitDTO['checkedStyle'],
    position: Number(row.position),
    archivedAt: nullableString(row.archived_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  }
}

function hydrateHabitCheckIn(row: Row): HabitCheckInDTO {
  return {
    id: String(row.id),
    habitId: String(row.habit_id),
    localDate: String(row.local_date),
    amount: Number(row.amount),
    completed: Boolean(row.completed),
    mood: nullableString(row.mood) as HabitCheckInDTO['mood'],
    note: String(row.note ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  }
}

function validateHabitFrequency(frequency: HabitDTO['frequency']): void {
  if (!['daily', 'weekly', 'specific-days', 'interval'].includes(frequency.type)) throw new AppException('VALIDATION_ERROR', '习惯频率无效')
  if (!Number.isInteger(frequency.target) || frequency.target < 1 || frequency.target > 7) throw new AppException('VALIDATION_ERROR', '习惯频率目标无效')
  if (frequency.daysOfWeek.some((day) => !Number.isInteger(day) || day < 0 || day > 6) || new Set(frequency.daysOfWeek).size !== frequency.daysOfWeek.length) {
    throw new AppException('VALIDATION_ERROR', '习惯星期设置无效')
  }
  if (!validateHabitDateRange(frequency)) throw new AppException('VALIDATION_ERROR', '习惯开始/结束日期无效')
  if (frequency.type === 'specific-days' && frequency.daysOfWeek.length === 0) throw new AppException('VALIDATION_ERROR', '请至少选择一天')
  if (frequency.type === 'interval') {
    const intervalDays = frequency.intervalDays
    if (!frequency.startDate || intervalDays === undefined || !Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 3650) {
      throw new AppException('VALIDATION_ERROR', '习惯时间间隔无效')
    }
  }
}

function validateHabitReminderTimes(values: string[]): void {
  if (values.length > 20 || new Set(values).size !== values.length || values.some((value) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) {
    throw new AppException('VALIDATION_ERROR', '习惯提醒时间无效或重复')
  }
}

function calendarItemOverlaps(start: string, end: string | null, allDay: boolean, timeZone: string, rangeStart: Date, rangeEnd: Date): boolean {
  let itemStart: Date
  let itemEnd: Date | null
  try {
    if (allDay) {
      const startDate = start.slice(0, 10)
      itemStart = zonedMidnightToUtc(startDate, timeZone)
      itemEnd = zonedMidnightToUtc(end?.slice(0, 10) ?? addCalendarDays(startDate, 1), timeZone)
    } else {
      itemStart = new Date(start)
      itemEnd = end ? new Date(end) : null
    }
  } catch { return false }
  if (!Number.isFinite(itemStart.getTime()) || itemEnd && !Number.isFinite(itemEnd.getTime())) return false
  if (!itemEnd || itemEnd.getTime() <= itemStart.getTime()) return itemStart >= rangeStart && itemStart < rangeEnd
  return itemStart < rangeEnd && itemEnd > rangeStart
}

function dateToLocalKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addLocalDays(value: string, amount: number): string {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return dateToLocalKey(date)
}

function localDateRange(start: string, end: string): string[] {
  const result: string[] = []
  for (let cursor = start, guard = 0; cursor < end && guard < 4000; cursor = addLocalDays(cursor, 1), guard += 1) result.push(cursor)
  return result
}

function weekKey(localDate: string): string {
  const date = new Date(`${localDate}T12:00:00`)
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return dateToLocalKey(date)
}

function isHabitScheduled(habit: HabitDTO, localDate: string): boolean {
  return isHabitScheduledOn(habit.frequency, localDate)
}

function hydrateFilter(row: Row): FilterDTO {
  return {
    id: String(row.id),
    name: String(row.name),
    expression: safeJson(String(row.expression_json), { kind: 'group', operator: 'and', children: [] } as FilterExpression),
    position: Number(row.position),
    pinned: Boolean(row.pinned),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at)
  }
}

function hydrateViewPreference(row: Row, scope: TaskScope): ViewPreferenceDTO {
  return {
    scope,
    layout: row.layout as ViewPreferenceDTO['layout'],
    timelineScale: row.timeline_scale === 'week' ? 'week' : 'day',
    groupMode: row.group_mode as ViewPreferenceDTO['groupMode'],
    sortMode: row.sort_mode as ViewPreferenceDTO['sortMode'],
    sortDirection: row.sort_direction as ViewPreferenceDTO['sortDirection'],
    showCompleted: Boolean(row.show_completed),
    showDetails: row.show_details === undefined ? true : Boolean(row.show_details),
    showCheckItems: row.show_check_items === undefined ? true : Boolean(row.show_check_items),
    dateDisplayMode: row.date_display_mode === 'countdown' ? 'countdown' : 'task-time'
  }
}

function hydrateListActivity(row: Row): ListActivityDTO {
  return {
    id: String(row.id),
    listId: String(row.list_id),
    taskId: String(row.task_id),
    taskTitle: String(row.task_title),
    taskExists: Boolean(row.task_exists),
    actorName: String(row.actor_name),
    action: row.action as ListActivityAction,
    occurredAt: String(row.occurred_at)
  }
}

function encodeActivityCursor(occurredAt: string, id: string): string {
  return `${occurredAt}|${id}`
}

function decodeActivityCursor(cursor: string): { occurredAt: string; id: string } {
  const separator = cursor.lastIndexOf('|')
  const occurredAt = cursor.slice(0, separator)
  const id = cursor.slice(separator + 1)
  if (separator <= 0 || !id || !Number.isFinite(new Date(occurredAt).getTime())) throw new AppException('VALIDATION_ERROR', '清单动态游标无效')
  return { occurredAt, id }
}

function scopeKey(scope: TaskScope): [TaskScope['kind'], string] {
  switch (scope.kind) {
    case 'smart': return ['smart', scope.view]
    case 'list': return ['list', scope.listId]
    case 'folder': return ['folder', scope.folderId]
    case 'tag': return ['tag', scope.tagId]
    case 'filter': return ['filter', scope.filterId]
  }
}

function filterContainsStatus(expression: FilterExpression): boolean {
  return expression.kind === 'condition'
    ? expression.field === 'status'
    : expression.children.some((child) => filterContainsStatus(child as FilterExpression))
}

function validateFilterExpression(expression: FilterExpression, depth = 0): void {
  if (expression.kind === 'condition') {
    if (Array.isArray(expression.value) && expression.value.length > 100) throw new AppException('VALIDATION_ERROR', '过滤条件选择过多')
    if (expression.field === 'keyword' && !expression.value.trim()) throw new AppException('VALIDATION_ERROR', '关键词不能为空')
    return
  }
  if (depth > 1) throw new AppException('VALIDATION_ERROR', '高级过滤器最多支持两层且/或分组')
  if (!expression.children.length) throw new AppException('VALIDATION_ERROR', '过滤器至少需要一个条件')
  if (expression.children.length > 30) throw new AppException('VALIDATION_ERROR', '过滤条件过多')
  for (const child of expression.children) validateFilterExpression(child as FilterExpression, depth + 1)
}

function taskRangeStartSql(alias = 't'): string {
  return `COALESCE(${alias}.local_date, date(${alias}.start_at, 'localtime'), date(${alias}.due_at, 'localtime'))`
}

function taskRangeEndSql(alias = 't'): string {
  return `COALESCE(date(${alias}.due_at, 'localtime'), ${alias}.local_date, date(${alias}.start_at, 'localtime'))`
}

function compileFilterExpression(expression: FilterExpression): { sql: string; params: unknown[] } {
  if (expression.kind === 'group') {
    const compiled = expression.children.map((child) => compileFilterExpression(child as FilterExpression))
    return {
      sql: `(${compiled.map((item) => item.sql).join(expression.operator === 'and' ? ' AND ' : ' OR ')})`,
      params: compiled.flatMap((item) => item.params)
    }
  }
  const values = Array.isArray(expression.value) ? expression.value : []
  const placeholders = values.map(() => '?').join(',')
  if (expression.field === 'keyword') {
    const sql = '(t.title LIKE ? OR t.description_text LIKE ?)'
    const params = [`%${expression.value}%`, `%${expression.value}%`]
    return expression.operator === 'not-contains' ? { sql: `NOT ${sql}`, params } : { sql, params }
  }
  if (expression.field === 'list') {
    if (!values.length) return { sql: expression.operator === 'none-of' ? '1 = 1' : '1 = 0', params: [] }
    return { sql: `t.list_id ${expression.operator === 'none-of' ? 'NOT IN' : 'IN'} (${placeholders})`, params: values }
  }
  if (expression.field === 'tag') {
    if (!values.length) return { sql: expression.operator === 'none' ? '1 = 1' : '1 = 0', params: [] }
    if (expression.operator === 'all') {
      return { sql: `(SELECT COUNT(DISTINCT tt.tag_id) FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id IN (${placeholders})) = ?`, params: [...values, values.length] }
    }
    return { sql: `${expression.operator === 'none' ? 'NOT ' : ''}EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = t.id AND tt.tag_id IN (${placeholders}))`, params: values }
  }
  if (expression.field === 'priority') {
    if (!values.length) return { sql: expression.operator === 'none-of' ? '1 = 1' : '1 = 0', params: [] }
    return { sql: `t.priority ${expression.operator === 'none-of' ? 'NOT IN' : 'IN'} (${placeholders})`, params: values }
  }
  if (expression.field === 'status') {
    if (expression.value === 'all') return { sql: `t.status IN ('active', 'completed')`, params: [] }
    if (expression.value === 'completed') return { sql: `t.status = 'completed' AND t.abandoned_at IS NULL`, params: [] }
    if (expression.value === 'abandoned') return { sql: `t.status = 'completed' AND t.abandoned_at IS NOT NULL`, params: [] }
    return { sql: `t.status = 'active'`, params: [] }
  }
  const date = `COALESCE(t.local_date, date(t.due_at, 'localtime'), date(t.start_at, 'localtime'))`
  const rangeStart = taskRangeStartSql()
  const rangeEnd = taskRangeEndSql()
  switch (expression.value) {
    case 'overdue': return { sql: `${rangeEnd} < date('now', 'localtime')`, params: [] }
    case 'today': return { sql: `${rangeStart} <= date('now', 'localtime') AND ${rangeEnd} >= date('now', 'localtime')`, params: [] }
    case 'tomorrow': return { sql: `${rangeStart} <= date('now', '+1 day', 'localtime') AND ${rangeEnd} >= date('now', '+1 day', 'localtime')`, params: [] }
    case 'next7': return { sql: `${rangeStart} <= date('now', '+7 days', 'localtime')`, params: [] }
    case 'this-week': return { sql: `${date} BETWEEN date('now', 'localtime', '-' || ((CAST(strftime('%w', 'now', 'localtime') AS INTEGER) + 6) % 7) || ' days') AND date('now', 'localtime', '-' || ((CAST(strftime('%w', 'now', 'localtime') AS INTEGER) + 6) % 7) || ' days', '+6 days')`, params: [] }
    case 'next-week': return { sql: `${date} BETWEEN date('now', 'localtime', '-' || ((CAST(strftime('%w', 'now', 'localtime') AS INTEGER) + 6) % 7) || ' days', '+7 days') AND date('now', 'localtime', '-' || ((CAST(strftime('%w', 'now', 'localtime') AS INTEGER) + 6) % 7) || ' days', '+13 days')`, params: [] }
    case 'this-month': return { sql: `${date} BETWEEN date('now', 'start of month') AND date('now', 'start of month', '+1 month', '-1 day')`, params: [] }
    case 'future': return { sql: `${date} > date('now', '+1 month', 'start of month', '-1 day')`, params: [] }
    case 'no-date': return { sql: 't.local_date IS NULL AND t.due_at IS NULL AND t.start_at IS NULL', params: [] }
  }
}

function safeJson<T>(value: string, fallback: T): T {
  try { return JSON.parse(value) as T } catch { return fallback }
}

function nullableString(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}

function identity(value: unknown): unknown {
  return value
}
