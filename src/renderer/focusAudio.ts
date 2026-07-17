import { useEffect } from 'react'
import type { FocusSettingsDTO } from '../shared/types'

export function useWhiteNoise(type: FocusSettingsDTO['whiteNoise'], volume: number): void {
  useEffect(() => {
    if (type === 'none') return
    const Context = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return
    const context = new Context()
    const seconds = 2
    const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate)
    const data = buffer.getChannelData(0)
    let brown = 0
    for (let index = 0; index < data.length; index += 1) {
      const white = Math.random() * 2 - 1
      brown = (brown + 0.02 * white) / 1.02
      data[index] = type === 'brown' || type === 'water' ? brown * 3.5 : type === 'pink' || type === 'rain' ? white * 0.6 + brown : white
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = type === 'cafe' ? 'bandpass' : type === 'water' ? 'lowpass' : 'allpass'
    filter.frequency.value = type === 'cafe' ? 850 : 1600
    const gain = context.createGain()
    gain.gain.value = Math.max(0, Math.min(1, volume / 100)) * 0.12
    source.connect(filter).connect(gain).connect(context.destination)
    source.start()
    if (context.state === 'suspended') void context.resume().catch(() => undefined)
    return () => {
      source.stop()
      void context.close()
    }
  }, [type, volume])
}
