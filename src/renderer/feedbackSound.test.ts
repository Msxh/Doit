import { describe, expect, it } from 'vitest'
import { completionGain, playCompletionSound } from './feedbackSound'

describe('completion feedback sound', () => {
  it('clamps user volume to a safe synthesized gain', () => {
    expect(completionGain(-1)).toBe(0)
    expect(completionGain(50)).toBe(0.1)
    expect(completionGain(200)).toBe(0.2)
  })

  it('is a no-op when disabled or audio output is unavailable', () => {
    expect(() => playCompletionSound(false, 50)).not.toThrow()
    expect(() => playCompletionSound(true, 0)).not.toThrow()
  })
})
