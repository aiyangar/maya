import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import { VoiceLimiter } from '../../src/audio/voiceLimiter'

const make = () => new VoiceLimiter(CONFIG.MAX_VOICES, CONFIG.SAME_NOTE_MIN_INTERVAL_S)

describe('VoiceLimiter', () => {
  it('accepts up to maxVoices distinct notes and rejects the next', () => {
    const l = make()
    for (let i = 0; i < 12; i++) expect(l.tryAcquire(`n${i}`, 0, 1)).toBe(true)
    expect(l.tryAcquire('n12', 0, 1)).toBe(false)
  })

  it('rejects the same note within the min interval and accepts after it', () => {
    const l = make()
    expect(l.tryAcquire('a', 0, 0.01)).toBe(true)
    expect(l.tryAcquire('a', 0.03, 1)).toBe(false)
    expect(l.tryAcquire('a', 0.05, 1)).toBe(true)
  })

  it('frees voices once their duration has elapsed', () => {
    const l = make()
    for (let i = 0; i < 12; i++) l.tryAcquire(`n${i}`, 0, 0.5)
    expect(l.tryAcquire('x', 0.4, 1)).toBe(false)
    expect(l.tryAcquire('x', 0.5, 1)).toBe(true)
  })

  it('does not record rejected attempts', () => {
    const l = make()
    expect(l.tryAcquire('a', 0, 1)).toBe(true)
    expect(l.tryAcquire('a', 0.01, 1)).toBe(false)
    expect(l.tryAcquire('a', 0.045, 1)).toBe(true)
  })

  it('stays within the voice cap under a 30-ball burst', () => {
    const l = make()
    let accepted = 0
    for (let i = 0; i < 30; i++) if (l.tryAcquire(`n${i}`, 0, 0.6)) accepted++
    expect(accepted).toBe(12)
  })
})
