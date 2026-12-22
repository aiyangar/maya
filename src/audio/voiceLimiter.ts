export type VoiceClass = 'priority' | 'normal' | 'minor'

interface Voice {
  end: number
  minor: boolean
}

export class VoiceLimiter {
  private voices: Voice[] = []
  private readonly lastAccepted = new Map<string, number>()

  private readonly maxVoices: number
  private readonly minIntervalS: number
  private readonly maxMinorVoices: number

  constructor(maxVoices: number, minIntervalS: number, maxMinorVoices: number = maxVoices) {
    this.maxVoices = maxVoices
    this.minIntervalS = minIntervalS
    this.maxMinorVoices = maxMinorVoices
  }

  tryAcquire(noteKey: string, now: number, durationS: number, voiceClass: VoiceClass = 'normal', minIntervalS: number = this.minIntervalS): boolean {
    this.voices = this.voices.filter((v) => v.end > now)

    if (voiceClass === 'normal' && this.voices.length >= this.maxVoices) return false
    if (voiceClass === 'minor') {
      if (this.voices.length >= this.maxVoices) return false
      if (this.voices.filter((v) => v.minor).length >= this.maxMinorVoices) return false
    }
    const last = this.lastAccepted.get(noteKey)
    if (last !== undefined && now - last < minIntervalS) return false

    this.voices.push({ end: now + durationS, minor: voiceClass === 'minor' })
    this.lastAccepted.set(noteKey, now)
    return true
  }
}
