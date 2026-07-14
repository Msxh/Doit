import { Notification, powerMonitor } from 'electron'
import type { BrowserWindow } from 'electron'
import { DoitDatabase, type ReminderCandidate } from './database'
import { log } from './logger'

const MAX_TIMEOUT = 2_147_000_000

export class ReminderScheduler {
  private timer: NodeJS.Timeout | null = null
  private notifications = new Map<string, Notification>()

  constructor(
    private readonly database: DoitDatabase,
    private readonly getWindow: () => BrowserWindow | null
  ) {}

  start(): void {
    powerMonitor.on('resume', () => this.refresh(true))
    powerMonitor.on('unlock-screen', () => this.refresh(true))
    this.refresh()
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  refresh(aggregateMissed = false): void {
    this.stop()
    if (!this.database.getSettings().notificationsEnabled) return
    const now = Date.now()
    const candidates = this.database.reminderCandidates()
      .map((candidate) => ({ candidate, trigger: triggerTime(candidate) }))
      .filter((item): item is { candidate: ReminderCandidate; trigger: number } => item.trigger !== null && !item.candidate.firedAt)
      .sort((a, b) => a.trigger - b.trigger)

    const due = candidates.filter((item) => item.trigger <= now + 1000)
    if (due.length) this.fire(due.map((item) => item.candidate), aggregateMissed)

    const next = candidates.find((item) => item.trigger > now + 1000)
    if (next) this.timer = setTimeout(() => this.refresh(), Math.min(Math.max(next.trigger - now, 500), MAX_TIMEOUT))
  }

  private fire(candidates: ReminderCandidate[], aggregate: boolean): void {
    if (aggregate && candidates.length > 1) {
      const notification = new Notification({
        title: 'Doit · 遗漏提醒',
        body: `休眠期间有 ${candidates.length} 项任务到期，点击查看。`,
        urgency: 'normal'
      })
      notification.on('click', () => this.showWindow())
      notification.show()
      for (const candidate of candidates) this.database.markReminderFired(candidate.reminderId)
      return
    }

    for (const candidate of candidates) {
      const notification = new Notification({
        id: `doit-reminder-${candidate.reminderId}`,
        groupId: 'doit-reminders',
        groupTitle: 'Doit 提醒',
        title: candidate.title,
        body: '任务时间到了',
        actions: [
          { type: 'button', text: '完成' },
          { type: 'button', text: '稍后 10 分钟' }
        ],
        urgency: 'normal'
      })
      notification.on('click', () => this.openTask(candidate.taskId))
      notification.on('action', (actionDetails) => {
        const index = (actionDetails as unknown as { actionIndex: number }).actionIndex
        if (index === 0) this.database.completeTask(candidate.taskId)
        if (index === 1) this.database.snoozeReminder(candidate.reminderId, 10)
        this.refresh()
      })
      notification.on('failed', (_event, error) => log.warn('Notification failed', { error }))
      notification.show()
      this.notifications.set(candidate.reminderId, notification)
      this.database.markReminderFired(candidate.reminderId)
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
}

function triggerTime(candidate: ReminderCandidate): number | null {
  if (candidate.snoozedUntil) return new Date(candidate.snoozedUntil).getTime()
  if (candidate.triggerAt) return new Date(candidate.triggerAt).getTime()
  if (candidate.dueAt && candidate.offsetMinutes !== null) return new Date(candidate.dueAt).getTime() + candidate.offsetMinutes * 60_000
  return null
}
