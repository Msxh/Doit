import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useWhiteNoise } from './focusAudio'

const originalAudioContext = window.AudioContext

afterEach(() => {
  Object.defineProperty(window, 'AudioContext', { configurable: true, value: originalAudioContext })
})

describe('persistent focus audio', () => {
  it('keeps one source alive until the session pauses or ends', () => {
    const start = vi.fn()
    const stop = vi.fn()
    const close = vi.fn(async () => undefined)
    const gain = { gain: { value: 0 }, connect: vi.fn((node: unknown) => node) }
    const filter = { type: 'allpass', frequency: { value: 0 }, connect: vi.fn((node: unknown) => node) }
    const source = { buffer: null, loop: false, connect: vi.fn((node: unknown) => node), start, stop }
    const context = {
      sampleRate: 8,
      state: 'running',
      destination: {},
      createBuffer: vi.fn(() => ({ getChannelData: () => new Float32Array(16) })),
      createBufferSource: vi.fn(() => source),
      createBiquadFilter: vi.fn(() => filter),
      createGain: vi.fn(() => gain),
      resume: vi.fn(async () => undefined),
      close
    }
    const Context = vi.fn(function AudioContextMock() { return context })
    Object.defineProperty(window, 'AudioContext', { configurable: true, value: Context })

    const { rerender } = renderHook(({ type, volume }: { type: 'brown' | 'none'; volume: number }) => useWhiteNoise(type, volume), {
      initialProps: { type: 'brown', volume: 50 }
    })
    expect(Context).toHaveBeenCalledOnce()
    expect(source.loop).toBe(true)
    expect(start).toHaveBeenCalledOnce()
    expect(gain.gain.value).toBeCloseTo(0.06)

    rerender({ type: 'brown', volume: 50 })
    expect(Context).toHaveBeenCalledOnce()
    expect(stop).not.toHaveBeenCalled()

    rerender({ type: 'none', volume: 50 })
    expect(stop).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
  })
})
