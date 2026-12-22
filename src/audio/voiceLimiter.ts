export class VoiceLimiter {
  private readonly voiceEnds: number[] = []
  private readonly lastAccepted = new Map<string, number>()

  private readonly maxVoices: number
  private readonly minIntervalS: number

  constructor(maxVoices: number, minIntervalS: number) {
    this.maxVoices = maxVoices
    this.minIntervalS = minIntervalS
  }

  tryAcquire(noteKey: string, now: number, durationS: number): boolean {
    let kept = 0
    for (const end of this.voiceEnds) if (end > now) this.voiceEnds[kept++] = end
    this.voiceEnds.length = kept

    if (kept >= this.maxVoices) return false
    const last = this.lastAccepted.get(noteKey)
    if (last !== undefined && now - last < this.minIntervalS) return false

    this.voiceEnds.push(now + durationS)
    this.lastAccepted.set(noteKey, now)
    return true
  }
}
