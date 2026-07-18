/**
 * Keeps a rejected global shortcut from repeatedly obscuring the workspace.
 * A successful registration resets the memory so a later genuine failure is
 * still communicated once.
 */
export class ShortcutFailureFeedback {
  private lastReportedShortcut: string | null = null

  shouldAnnounce(shortcut: string, registered: boolean, announceRequested: boolean): boolean {
    if (registered) {
      this.lastReportedShortcut = null
      return false
    }
    if (!announceRequested || this.lastReportedShortcut === shortcut) return false
    this.lastReportedShortcut = shortcut
    return true
  }
}
