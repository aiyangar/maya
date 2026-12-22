import { CONFIG } from '../core/config'
import type { GameEvent } from '../core/events'
import { lydianFrequency } from './scale'
import { VoiceLimiter, type VoiceClass } from './voiceLimiter'

const C3 = 130.81
const E4 = 329.63
const FS4 = 369.99
const B4 = 493.88
const G5 = 783.99
const B5 = 987.77
const FS6 = 1479.98

interface ToneSpec {
  freq: number
  type: OscillatorType
  peak: number
  attack: number
  decay: number
  endFreq?: number
  lowpass?: number
}

interface Plan {
  key: string
  voiceClass: VoiceClass
  duration: number
  tones: ToneSpec[]
}

const noteKey = (freqs: number[]) => freqs.map((f) => Math.round(f)).join('+')

function plan(e: GameEvent): Plan | null {
  switch (e.type) {
    case 'break': {
      const f = lydianFrequency(e.colour)
      return {
        key: `break:${noteKey([f])}`,
        voiceClass: 'normal',
        duration: 0.65,
        tones: [
          { freq: f, type: 'triangle', peak: 0.18, attack: 0.005, decay: 0.6 },
          { freq: f * 2, type: 'sine', peak: 0.07, attack: 0.005, decay: 0.5 },
        ],
      }
    }
    case 'hit':
    case 'drop': {
      const f = lydianFrequency(e.colour)
      return {
        key: `hit:${noteKey([f])}`,
        voiceClass: 'minor',
        duration: 0.2,
        tones: [{ freq: f, type: 'sine', peak: 0.25 * 0.35, attack: 0.005, decay: 0.15, lowpass: 1200 }],
      }
    }
    case 'white':
      return {
        key: `hit:${noteKey([C3])}`,
        voiceClass: 'minor',
        duration: 0.15,
        tones: [{ freq: C3, type: 'sine', peak: 0.04, attack: 0.005, decay: 0.1 }],
      }
    case 'golden': {
      const freqs = [lydianFrequency(1), E4, FS4, B4]
      return {
        key: noteKey(freqs),
        voiceClass: 'priority',
        duration: 2.1,
        tones: freqs.map((freq) => ({ freq, type: 'sine' as const, peak: 0.06, attack: 0.01, decay: 2 })),
      }
    }
    case 'goldenRevealed':
      return null
    case 'silver':
      return {
        key: noteKey([B5, FS6]),
        voiceClass: 'priority',
        duration: 0.9,
        tones: [
          { freq: B5, type: 'sine', peak: 0.05, attack: 0.003, decay: 0.8 },
          { freq: FS6, type: 'sine', peak: 0.03, attack: 0.003, decay: 0.6 },
        ],
      }
    case 'silverRevealed':
      return {
        key: noteKey([FS6]),
        voiceClass: 'priority',
        duration: 0.5,
        tones: [{ freq: FS6, type: 'sine', peak: 0.025, attack: 0.005, decay: 0.45 }],
      }
    case 'ballEarned':
      return {
        key: noteKey([G5]),
        voiceClass: 'priority',
        duration: 0.35,
        tones: [{ freq: G5, type: 'triangle', peak: 0.06, attack: 0.003, decay: 0.3, lowpass: 2400 }],
      }
    case 'mine':
      return {
        key: 'mine',
        voiceClass: 'priority',
        duration: 0.45,
        tones: [{ freq: 110, endFreq: 55, type: 'sine', peak: 0.12, attack: 0.01, decay: 0.4 }],
      }
    case 'edge':
    case 'levelComplete':
      return null
  }
}

function startTone(ctx: AudioContext, dest: AudioNode, t: number, spec: ToneSpec) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = spec.type
  osc.frequency.setValueAtTime(spec.freq, t)
  if (spec.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(spec.endFreq, t + spec.decay)
  }
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(spec.peak, t + spec.attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + spec.attack + spec.decay)

  const nodes: AudioNode[] = [osc, gain]
  osc.connect(gain)
  if (spec.lowpass !== undefined) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = spec.lowpass
    gain.connect(filter)
    filter.connect(dest)
    nodes.push(filter)
  } else {
    gain.connect(dest)
  }

  osc.onended = () => nodes.forEach((n) => n.disconnect())
  osc.start(t)
  osc.stop(t + spec.attack + spec.decay + 0.05)
}

export function createSynth(): { resume(): Promise<void>; play(e: GameEvent): void } {
  let ctx: AudioContext | null = null
  let input: AudioNode | null = null
  const limiter = new VoiceLimiter(CONFIG.MAX_VOICES, CONFIG.SAME_NOTE_MIN_INTERVAL_S, CONFIG.MAX_HIT_VOICES)

  return {
    async resume() {
      if (!ctx) {
        ctx = new globalThis.AudioContext()
        const compressor = ctx.createDynamicsCompressor()
        const master = ctx.createGain()
        master.gain.value = 0.5
        compressor.connect(master)
        master.connect(ctx.destination)
        input = compressor
      }
      if (ctx.state !== 'running') await ctx.resume()
    },
    play(e) {
      if (!ctx || !input || ctx.state !== 'running') return
      const p = plan(e)
      if (!p) return
      const now = ctx.currentTime
      if (!limiter.tryAcquire(p.key, now, p.duration, p.voiceClass)) return
      for (const tone of p.tones) startTone(ctx, input, now, tone)
    },
  }
}
