import { Notification, powerMonitor } from 'electron'
import type { BrowserWindow } from 'electron'
import { DoitDatabase, type HabitReminderCandidate, type ReminderCandidate } from './database'
import type { EntityChangedEvent } from '../src/shared/types'
import { log } from './logger'

const MAX_TIMEOUT = 2_147_000_000

export class ReminderScheduler {
  private timer: NodeJS.Timeout | null = null
  private notifications = new Map<string, Notification>()
  private started = false
  private readonly resume = () => this.refresh(true)

  constructor(
    private readonly database: DoitDatabase,
    private readonly getWindow: () => BrowserWindow | null,
    private readonly onChanged: (event: EntityChangedEvent) => void
  ) {}

  start(): void {
    if (!this.started) {
      powerMonitor.on('resume', this.resume)
      powerMonitor.on('unlock-screen', this.resume)
      this.started = true
    }
    this.refresh()
  }

  stop(): void {
    this.clearTimer()
    if (this.started) {
      powerMonitor.removeListener('resume', this.resume)
      powerMonitor.removeListener('unlock-screen', this.resume)
      this.started = false
    }
  }

  refresh(aggregateMissed = false): void {
    this.clearTimer()
    if (!this.database.getSettings().notificationsEnabled) return
    const now = Date.now()
    const candidates = this.database.reminderCandidates()
      .map((candidate) => ({ candidate, trigger: triggerTime(candidate) }))
      .filter((item): item is { candidate: ReminderCandidate; trigger: number } => item.trigger !== null && !item.candidate.firedAt)
      .sort((a, b) => a.trigger - b.trigger)

    const due = candidates.filter((item) => item.trigger <= now + 1000)
    if (due.length) this.fire(due.map((item) => item.candidate), aggregateMissed)

    const habitCandidates = this.database.habitReminderCandidates()
      .map((candidate) => ({ candidate, trigger: new Date(candidate.triggerAt).getTime() }))
      .sort((a, b) => a.trigger - b.trigger)
    const dueHabits = habitCandidates.filter((item) => item.trigger <= now + 1000)
    if (dueHabits.length) this.fireHabits(dueHabits.map((item) => item.candidate))

    const next = candidates.find((item) => item.trigger > now + 1000)
    const nextHabit = habitCandidates.find((item) => item.trigger > now + 1000)
    const nextRefresh = nextReminderRefreshAt(now, [next?.trigger, nextHabit?.trigger].filter((value): value is number => value !== undefined))
    this.timer = setTimeout(() => this.refresh(), Math.min(Math.max(nextRefresh - now, 500), MAX_TIMEOUT))
  }

  private fire(candidates: ReminderCandidate[], aggregate: boolean): void {
    const settings = this.database.getSettings()
    if (aggregate && candidates.length > 1) {
      const notification = new Notification({
        title: 'Doit · 遗漏提醒',
        body: `休眠期间有 ${candidates.length} 项任务到期，点击查看。`,
        silent: settings.notificationSoundEnabled === false,
        timeoutType: settings.persistentReminders ? 'never' : 'default',
        urgency: 'normal'
      })
      notification.on('click', () => this.showWindow())
      notification.show()
      for (const candidate of candidates) this.database.markReminderFired(candidate.reminderId)
      return
    }

    for (const candidate of candidates) {
      const copy = reminderNotificationCopy(candidate, settings.notificationDetails ?? 'full')
      const notification = new Notification({
        id: `doit-reminder-${candidate.reminderId}`,
        groupId: 'doit-reminders',
        groupTitle: 'Doit 提醒',
        title: copy.title,
        body: copy.body,
        actions: [
          { type: 'button', text: '完成' },
          { type: 'button', text: '稍后 10 分钟' }
        ],
        silent: settings.notificationSoundEnabled === false,
        timeoutType: settings.persistentReminders ? 'never' : 'default',
        urgency: 'normal'
      })
      notification.on('click', () => this.openTask(candidate.taskId))
      notification.on('action', (actionDetails) => {
        try {
          const index = (actionDetails as unknown as { actionIndex: number }).actionIndex
          if (index === 0) {
            if (candidate.kind === 'check-item' && candidate.checkItemId) this.database.updateCheckItem(candidate.checkItemId, { completed: true })
            else this.database.completeTask(candidate.taskId)
            this.onChanged({ entity: 'task', id: candidate.taskId, action: 'updated' })
          }
          if (index === 1) {
            this.database.snoozeReminder(candidate.reminderId, 10)
            this.onChanged({ entity: 'task', id: candidate.taskId, action: 'updated' })
          }
        } catch (error) {
          log.warn('Reminder notification action failed', {
            reminderId: candidate.reminderId,
            name: error instanceof Error ? error.name : 'Unknown',
            message: error instanceof Error ? error.message : String(error)
          })
        } finally {
          this.refresh()
        }
      })
      notification.on('failed', (_event, error) => log.warn('Notification failed', { error }))
      notification.on('close', () => this.notifications.delete(candidate.reminderId))
      notification.show()
      this.notifications.set(candidate.reminderId, notification)
      this.database.markReminderFired(candidate.reminderId)
    }
  }

  private fireHabits(candidates: HabitReminderCandidate[]): void {
    const settings = this.database.getSettings()
    for (const candidate of candidates) {
      const privateMode = settings.notificationDetails === 'private'
      const notification = new Notification({ title: privateMode ? 'Doit 提醒' : candidate.title, body: privateMode ? '有一项习惯需要打卡' : settings.notificationDetails === 'title-only' ? '' : '习惯打卡时间到了', silent: settings.notificationSoundEnabled === false, timeoutType: settings.persistentReminders ? 'never' : 'default', urgency: 'normal' })
      notification.on('click', () => this.showWindow())
      notification.on('failed', (_event, error) => log.warn('Habit notification failed', { error }))
      notification.show()
      this.database.markHabitReminderFired(candidate)
    }
  }

  private openTask(taskId: string): void {
    this.showWindow()
    this.getWindow()?.webContents.send('doit:open-task', taskId)
  }

  private showWindow(): void {
    const window = this.getWindow()
    if (!window) return
    window.show()
    window.focus()
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}

function triggerTime(candidate: ReminderCandidate): number | null {
  if (candidate.snoozedUntil) return new Date(candidate.snoozedUntil).getTime()
  if (candidate.triggerAt) return new Date(candidate.triggerAt).getTime()
  if (candidate.dueAt && candidate.offsetMinutes !== null) return new Date(candidate.dueAt).getTime() + candidate.offsetMinutes * 60_000
  return null
}

export function reminderNotificationCopy(candidate: Pick<ReminderCandidate, 'title' | 'kind'>, mode: 'full' | 'title-only' | 'private'): { title: string; body: string } {
  if (mode === 'private') return { title: 'Doit 提醒', body: '有一项任务到期' }
  if (mode === 'title-only') return { title: candidate.title, body: '' }
  return { title: candidate.title, body: candidate.kind === 'check-item' ? '检查事项时间到了' : '任务时间到了' }
}

export function nextReminderRefreshAt(now: number, futureTriggers: number[]): number {
  const nextDay = new Date(now)
  nextDay.setHours(24, 0, 0, 100)
  const nextTrigger = futureTriggers.filter((value) => Number.isFinite(value) && value > now).sort((left, right) => left - right)[0]
  return Math.min(nextTrigger ?? Number.POSITIVE_INFINITY, nextDay.getTime())
}
