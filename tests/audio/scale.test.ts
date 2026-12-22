import { describe, expect, it } from 'vitest'
import { lydianFrequency } from '../../src/audio/scale'

describe('lydianFrequency', () => {
  it('maps colours 1..7 to C Lydian from C4', () => {
    const expected = [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88]
    expected.forEach((f, i) => {
      expect(Math.abs(lydianFrequency(i + 1) - f)).toBeLessThanOrEqual(0.01)
    })
  })

  it('throws for colours outside 1..7', () => {
    expect(() => lydianFrequency(0)).toThrow()
    expect(() => lydianFrequency(8)).toThrow()
    expect(() => lydianFrequency(1.5)).toThrow()
  })
})
