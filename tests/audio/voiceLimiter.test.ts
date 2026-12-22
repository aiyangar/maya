import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import { VoiceLimiter } from '../../src/audio/voiceLimiter'

const make = () => new VoiceLimiter(CONFIG.MAX_VOICES, CONFIG.SAME_NOTE_MIN_INTERVAL_S, CONFIG.MAX_HIT_VOICES)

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

  it('caps minor-class voices at the sub-cap', () => {
    const l = make()
    let accepted = 0
    for (let i = 0; i < 12; i++) if (l.tryAcquire(`hit:${i}`, 0, 1, 'minor')) accepted++
    expect(accepted).toBe(CONFIG.MAX_HIT_VOICES)
  })

  it('still accepts normal voices while minor voices are saturated', () => {
    const l = make()
    for (let i = 0; i < 12; i++) l.tryAcquire(`hit:${i}`, 0, 1, 'minor')
    for (let i = 0; i < 4; i++) expect(l.tryAcquire(`break:${i}`, 0, 1, 'normal')).toBe(true)
    expect(l.tryAcquire('break:x', 0, 1, 'normal')).toBe(false)
  })

  it('honours a per-call min interval override', () => {
    const l = make()
    expect(l.tryAcquire('sight', 0, 0.3, 'minor', 0.25)).toBe(true)
    expect(l.tryAcquire('sight', 0.2, 0.3, 'minor', 0.25)).toBe(false)
    expect(l.tryAcquire('sight', 0.25, 0.3, 'minor', 0.25)).toBe(true)
  })

  it('lets priority voices bypass the cap', () => {
    const l = make()
    for (let i = 0; i < 8; i++) l.tryAcquire(`hit:${i}`, 0, 1, 'minor')
    for (let i = 0; i < 4; i++) l.tryAcquire(`break:${i}`, 0, 1, 'normal')
    expect(l.tryAcquire('golden', 0, 2, 'priority')).toBe(true)
  })

  it('still rate-limits priority voices per key', () => {
    const l = make()
    expect(l.tryAcquire('golden', 0, 2, 'priority')).toBe(true)
    expect(l.tryAcquire('golden', 0.01, 2, 'priority')).toBe(false)
  })

  it('does not let a hit cancel a break of the same colour', () => {
    const l = make()
    expect(l.tryAcquire('hit:440', 0, 0.2, 'minor')).toBe(true)
    expect(l.tryAcquire('break:440', 0.01, 0.65, 'normal')).toBe(true)
  })
})
