import { describe, expect, it } from 'vitest'
import { createRng, nextFloat, nextInt } from '../../src/core/rng'

describe('rng', () => {
  it('produces the same 100-value sequence for the same seed', () => {
    const a = createRng(12345)
    const b = createRng(12345)
    const seqA = Array.from({ length: 100 }, () => nextFloat(a))
    const seqB = Array.from({ length: 100 }, () => nextFloat(b))
    expect(seqA).toEqual(seqB)
  })

  it('keeps nextFloat within [0, 1)', () => {
    const rng = createRng(42)
    for (let i = 0; i < 10000; i++) {
      const x = nextFloat(rng)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
  })

  it('hits every value of nextInt(rng, 7) over 7000 draws', () => {
    const rng = createRng(7)
    const seen = new Set<number>()
    for (let i = 0; i < 7000; i++) {
      const n = nextInt(rng, 7)
      expect(Number.isInteger(n)).toBe(true)
      seen.add(n)
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
  })

  it('continues identically from a copied state', () => {
    const rng = createRng(99)
    for (let i = 0; i < 10; i++) nextFloat(rng)
    const copy = { ...rng }
    const seqA = Array.from({ length: 50 }, () => nextFloat(rng))
    const seqB = Array.from({ length: 50 }, () => nextFloat(copy))
    expect(seqA).toEqual(seqB)
  })
})
