import { CONFIG } from '../core/config'
import type { GameEvent } from '../core/events'
import { arpeggioSchedule, lydianFrequency } from './scale'
import { VoiceLimiter, type VoiceClass } from './voiceLimiter'

const C3 = 130.81
const C5 = 523.25
const E4 = 329.63
const FS4 = 369.99
const B4 = 493.88
const FS5 = 739.99
const G5 = 783.99
const B5 = 987.77
const C6 = 1046.5
const FS6 = 1479.98
const B6 = 1975.53

interface ToneSpec {
  freq: number
  type: OscillatorType
  peak: number
  attack: number
  decay: number
  endFreq?: number
  lowpass?: number
  delay?: number
}

interface Plan {
  key: string
  voiceClass: VoiceClass
  duration: number
  minIntervalS?: number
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
      const notes = arpeggioSchedule()
      const lastOffset = notes[notes.length - 1].offset
      const chord = [lydianFrequency(1), E4, FS4, B4]
      return {
        key: 'golden',
        voiceClass: 'priority',
        duration: lastOffset + 3 + 0.1,
        tones: [
          ...notes.flatMap(({ freq, offset }) => [
            { freq, type: 'triangle' as const, peak: 0.1, attack: 0.01, decay: 2.5, delay: offset },
            { freq: freq * 2, type: 'sine' as const, peak: 0.03, attack: 0.01, decay: 2.5, delay: offset },
          ]),
          ...chord.map((freq) => ({
            freq,
            type: 'sine' as const,
            peak: 0.03,
            attack: 0.3,
            decay: 3,
            delay: lastOffset,
          })),
        ],
      }
    }
    case 'goldenRevealed':
      return {
        key: noteKey([FS5, B5, C6]),
        voiceClass: 'priority',
        duration: 1.3,
        tones: [FS5, B5, C6].map((freq) => ({ freq, type: 'sine' as const, peak: 0.04, attack: 0.02, decay: 1.2 })),
      }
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
    case 'blast':
      return {
        key: 'blast',
        voiceClass: 'normal',
        duration: 0.2,
        tones: [{ freq: 180, endFreq: 90, type: 'sine', peak: 0.06, attack: 0.005, decay: 0.15 }],
      }
    case 'sight':
      return {
        key: 'sight',
        voiceClass: 'minor',
        duration: 0.3,
        minIntervalS: 0.25,
        tones: [FS6, B6].map((freq) => ({ freq, type: 'sine' as const, peak: 0.02, attack: 0.01, decay: 0.25 })),
      }
    case 'glyphRevealed':
      return {
        key: noteKey([C5, G5]),
        voiceClass: 'priority',
        duration: 1.3,
        tones: [C5, G5].map((freq) => ({ freq, type: 'sine' as const, peak: 0.04, attack: 0.02, decay: 1.2 })),
      }
    case 'bolt':
      return {
        key: 'bolt',
        voiceClass: 'minor',
        duration: 0.06,
        minIntervalS: 0.12,
        tones: [{ freq: 1800, endFreq: 900, type: 'triangle', peak: 0.03, attack: 0.003, decay: 0.05 }],
      }
    case 'edge':
    case 'levelComplete':
      return null
  }
}

function startTone(ctx: AudioContext, dest: AudioNode, now: number, spec: ToneSpec) {
  const t = now + (spec.delay ?? 0)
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

export function createSynth(): { resume(): Promise<void>; play(e: GameEvent): void; setDuck(gain: number): void } {
  let ctx: AudioContext | null = null
  let input: AudioNode | null = null
  let duckBus: GainNode | null = null
  let lastDuck = 1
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
        duckBus = ctx.createGain()
        duckBus.connect(compressor)
        input = compressor
      }
      if (ctx.state !== 'running') await ctx.resume()
    },
    play(e) {
      if (!ctx || !input || !duckBus || ctx.state !== 'running') return
      const p = plan(e)
      if (!p) return
      const now = ctx.currentTime
      if (!limiter.tryAcquire(p.key, now, p.duration, p.voiceClass, p.minIntervalS)) return
      for (const tone of p.tones) startTone(ctx, p.voiceClass === 'priority' ? input : duckBus, now, tone)
    },
    setDuck(gain) {
      if (!ctx || !duckBus || (Math.abs(gain - lastDuck) <= 0.01 && !(gain === 1 && lastDuck !== 1))) return
      lastDuck = gain
      const now = ctx.currentTime
      const param = duckBus.gain
      param.cancelScheduledValues(now)
      param.setValueAtTime(param.value, now)
      param.linearRampToValueAtTime(gain, now + 0.2)
    },
  }
}
