import { describe, expect, it } from 'vitest'
import { arpeggioSchedule, lydianFrequency } from '../../src/audio/scale'

describe('arpeggioSchedule', () => {
  it('ascends C4 E4 F#4 G4 B4 C5 in C Lydian', () => {
    const freqs = arpeggioSchedule().map((n) => n.freq)
    const expected = [1, 3, 4, 5, 7].map(lydianFrequency).concat(523.25)
    expect(freqs).toHaveLength(6)
    expected.forEach((f, i) => expect(Math.abs(freqs[i] - f)).toBeLessThanOrEqual(0.01))
  })

  it('spaces notes 0.12 s apart from 0 to 0.6', () => {
    arpeggioSchedule().forEach((n, i) => expect(n.offset).toBeCloseTo(i * 0.12, 6))
  })
})
