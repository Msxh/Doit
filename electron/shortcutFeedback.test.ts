// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ShortcutFailureFeedback } from './shortcutFeedback'

describe('ShortcutFailureFeedback', () => {
  it('reports a rejected shortcut only once until it has registered successfully', () => {
    const feedback = new ShortcutFailureFeedback()

    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, true)).toBe(true)
    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, true)).toBe(false)
    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', true, true)).toBe(false)
    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, true)).toBe(true)
  })

  it('never announces the quiet startup registration attempt', () => {
    const feedback = new ShortcutFailureFeedback()

    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, false)).toBe(false)
    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, true)).toBe(true)
  })

  it('reports a newly chosen rejected shortcut even when a prior shortcut was already reported', () => {
    const feedback = new ShortcutFailureFeedback()

    expect(feedback.shouldAnnounce('CommandOrControl+Shift+A', false, true)).toBe(true)
    expect(feedback.shouldAnnounce('CommandOrControl+Alt+N', false, true)).toBe(true)
  })
})
