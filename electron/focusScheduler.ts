import { Notification, powerMonitor, type BrowserWindow } from 'electron'
import type { EntityChangedEvent, FocusPhase, FocusSessionDTO } from '../src/shared/types'
import { focusRemainingMilliseconds, focusTargetEndAt } from '../src/shared/focusTime'
import { DoitDatabase } from './database'
import { AppException } from './errors'
import { log } from './logger'

const MAX_TIMEOUT = 2_147_000_000

/**
 * Owns countdown completion in the main process. The renderer only paints the
 * timestamp-derived value, so reloads, minimization and sleep do not reset it.
 */
export class FocusScheduler {
  private timer: NodeJS.Timeout | null = null
  private started = false
  private completing = false
  private readonly resume = () => this.refresh()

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
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.started) {
      powerMonitor.removeListener('resume', this.resume)
      powerMonitor.removeListener('unlock-screen', this.resume)
      this.started = false
    }
  }

  refresh(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (this.database.requiresRecovery()) return
    const session = this.database.currentFocus()
    if (!session || session.status !== 'running' || session.targetSeconds === null) return
    const remaining = focusRemainingMilliseconds(session)
    if (remaining === null) return
    if (remaining <= 0) {
      void this.complete(session)
      return
    }
    this.timer = setTimeout(() => this.refresh(), Math.min(remaining, MAX_TIMEOUT))
  }

  private async complete(snapshot: FocusSessionDTO): Promise<void> {
    if (this.completing) return
    this.completing = true
    let completed: FocusSessionDTO | null = null
    let changedId: string | undefined
    try {
      const current = this.database.currentFocus()
      if (!current || current.id !== snapshot.id || current.status !== 'running') return
      const endedAt = focusTargetEndAt(current)
      const record = this.database.finishFocus(undefined, endedAt && current.targetSeconds !== null ? { endedAt, durationSeconds: current.targetSeconds } : undefined)
      completed = current
      changedId = record?.id ?? current.id
      const settings = this.database.getSettings().focus!
      let next: FocusSessionDTO | null = null
      if (current.mode === 'pomodoro' && current.phase === 'focus' && settings.autoStartBreak) {
        const rounds = this.database.listFocusRecords(startOfLocalDay(), startOfNextLocalDay()).reduce((sum, record) => sum + record.pomodoroCount, 0)
        const phase: FocusPhase = rounds > 0 && rounds % settings.longBreakEvery === 0 ? 'long-break' : 'short-break'
        next = this.startAutomaticPhase(current, phase)
      } else if (current.mode === 'pomodoro' && current.phase !== 'focus' && settings.autoStartFocus) {
        next = this.startAutomaticPhase(current, 'focus')
      }
      changedId = next?.id ?? changedId
      this.notify(current, next)
    } catch (error) {
      log.error('Focus timer completion failed', { name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) })
    } finally {
      this.completing = false
      if (completed) {
        try { this.onChanged({ entity: 'focus', id: changedId ?? completed.id, action: 'updated' }) }
        catch (error) { log.warn('Focus completion broadcast failed', { name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) }) }
      }
      this.refresh()
    }
  }

  private startAutomaticPhase(previous: FocusSessionDTO, phase: FocusPhase): FocusSessionDTO | null {
    const linked = previous.linkedKind && previous.linkedId
      ? { linkKind: previous.linkedKind, linkId: previous.linkedId }
      : {}
    try {
      return this.database.startFocus({ mode: 'pomodoro', phase, ...linked })
    } catch (error) {
      if (!previous.linkedKind || !previous.linkedId || !(error instanceof AppException) || error.code !== 'NOT_FOUND') {
        log.warn('Automatic focus phase could not start', { phase, name: error instanceof Error ? error.name : 'Unknown', message: error instanceof Error ? error.message : String(error) })
        return null
      }
      log.warn('Automatic focus phase lost its linked entity; retrying without a link', {
        phase,
        linkKind: previous.linkedKind,
        linkId: previous.linkedId,
        name: error instanceof Error ? error.name : 'Unknown',
        message: error instanceof Error ? error.message : String(error)
      })
      try { return this.database.startFocus({ mode: 'pomodoro', phase }) }
      catch (fallbackError) {
        log.warn('Unlinked automatic focus phase could not start', { phase, name: fallbackError instanceof Error ? fallbackError.name : 'Unknown', message: fallbackError instanceof Error ? fallbackError.message : String(fallbackError) })
        return null
      }
    }
  }

  private notify(completed: FocusSessionDTO, next: FocusSessionDTO | null): void {
    const allSettings = this.database.getSettings()
    if (allSettings.notificationsEnabled === false) return
    const settings = allSettings.focus!
    const title = completed.phase === 'focus' ? '本轮专注完成' : '休息结束'
    const body = next
      ? next.phase === 'focus' ? '下一轮专注已自动开始' : `${next.phase === 'long-break' ? '长' : '短'}休息已自动开始`
      : completed.phase === 'focus' ? '休息一下，再开始下一轮。' : '准备好后开始下一轮专注。'
    const notification = new Notification({ title: `Doit · ${title}`, body, silent: !settings.notificationSound || allSettings.notificationSoundEnabled === false })
    notification.on('click', () => {
      const window = this.getWindow()
      window?.show(); window?.focus()
    })
    notification.on('failed', (_event, error) => log.warn('Focus notification failed', { error }))
    notification.show()
  }
}

function startOfLocalDay(): string {
  const date = new Date(); date.setHours(0, 0, 0, 0); return date.toISOString()
}

function startOfNextLocalDay(): string {
  const date = new Date(); date.setHours(24, 0, 0, 0); return date.toISOString()
}
