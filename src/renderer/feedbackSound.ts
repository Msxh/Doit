export function completionGain(volume: number): number {
  return Math.max(0, Math.min(100, volume)) / 500
}

export function playCompletionSound(enabled: boolean, volume: number): void {
  if (!enabled || volume <= 0 || typeof window === 'undefined') return
  const AudioContextCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) return
  try {
    const context = new AudioContextCtor()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const now = context.currentTime
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(660, now)
    oscillator.frequency.linearRampToValueAtTime(880, now + 0.11)
    gain.gain.setValueAtTime(completionGain(volume), now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.addEventListener('ended', () => { void context.close() }, { once: true })
    oscillator.start(now)
    oscillator.stop(now + 0.15)
  } catch {
    // Audio output is optional and may be unavailable in remote/locked sessions.
  }
}
