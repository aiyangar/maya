import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import { mayaDigits, numeralMask } from '../../src/core/numerals'

const N: number = CONFIG.BOARD_SIZE
const { min, max } = CONFIG.GLYPH_BOX

function bounds(mask: Uint8Array) {
  let x0 = N, x1 = -1, y0 = N, y1 = -1
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!mask[y * N + x]) continue
      x0 = Math.min(x0, x); x1 = Math.max(x1, x)
      y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
  }
  return { x0, x1, y0, y1 }
}

function flood(mask: Uint8Array, target: 0 | 1, seeds: number[]): Set<number> {
  const seen = new Set<number>()
  const stack = seeds.filter((i) => mask[i] === target)
  stack.forEach((i) => seen.add(i))
  while (stack.length) {
    const i = stack.pop() as number
    const x = i % N
    const y = (i - x) / N
    const nbrs = [
      x > 0 ? i - 1 : -1,
      x < N - 1 ? i + 1 : -1,
      y > 0 ? i - N : -1,
      y < N - 1 ? i + N : -1,
    ]
    for (const j of nbrs) {
      if (j >= 0 && mask[j] === target && !seen.has(j)) {
        seen.add(j)
        stack.push(j)
      }
    }
  }
  return seen
}

function components(mask: Uint8Array): number {
  const seen = new Set<number>()
  let count = 0
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1 || seen.has(i)) continue
    count++
    flood(mask, 1, [i]).forEach((j) => seen.add(j))
  }
  return count
}

describe('mayaDigits', () => {
  it('returns vigesimal digits, most significant first', () => {
    expect(mayaDigits(0)).toEqual([0])
    expect(mayaDigits(7)).toEqual([7])
    expect(mayaDigits(19)).toEqual([19])
    expect(mayaDigits(20)).toEqual([1, 0])
  })
})

describe('numeralMask', () => {
  const levels = Array.from({ length: CONFIG.MAX_LEVEL + 1 }, (_, i) => i)

  it('throws for levels outside 0..20', () => {
    expect(() => numeralMask(-1, N)).toThrow()
    expect(() => numeralMask(21, N)).toThrow()
  })

  it('is non-empty and stays inside the glyph box for every level', () => {
    for (const level of levels) {
      const mask = numeralMask(level, N)
      expect(mask.length).toBe(N * N)
      expect(mask.some((v) => v === 1)).toBe(true)
      const b = bounds(mask)
      expect(b.x0).toBeGreaterThanOrEqual(min)
      expect(b.y0).toBeGreaterThanOrEqual(min)
      expect(b.x1).toBeLessThanOrEqual(max)
      expect(b.y1).toBeLessThanOrEqual(max)
    }
  })

  it('centres every glyph horizontally within one cell of the board centre', () => {
    for (const level of levels) {
      const b = bounds(numeralMask(level, N))
      expect(Math.abs((b.x0 + b.x1) / 2 - (N - 1) / 2)).toBeLessThanOrEqual(1)
    }
  })

  it('spans at least 60 cells on the longer axis for bar levels, 0 and 20', () => {
    for (const level of levels.filter((l) => l === 0 || l === 20 || l >= 5)) {
      const b = bounds(numeralMask(level, N))
      expect(Math.max(b.x1 - b.x0 + 1, b.y1 - b.y0 + 1)).toBeGreaterThanOrEqual(60)
    }
  })

  it('has the expected number of 4-connected components', () => {
    const expected: Record<number, number> = { 1: 1, 3: 3, 5: 1, 8: 4, 19: 7, 20: 2 }
    for (const [level, count] of Object.entries(expected)) {
      expect(components(numeralMask(Number(level), N))).toBe(count)
    }
  })

  it('keeps the shell as a single component', () => {
    expect(components(numeralMask(0, N))).toBe(1)
  })

  it('encloses no non-white region for any level', () => {
    for (const level of levels) {
      const mask = numeralMask(level, N)
      const border: number[] = []
      for (let k = 0; k < N; k++) border.push(k, (N - 1) * N + k, k * N, k * N + N - 1)
      const reached = flood(mask, 0, border)
      let empty = 0
      for (const v of mask) if (v === 0) empty++
      expect(reached.size).toBe(empty)
    }
  })

  it('keeps separate components at least 2 cells apart', () => {
    for (const level of [3, 8, 19, 20]) {
      const mask = numeralMask(level, N)
      const grown = new Uint8Array(mask)
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue
        const x = i % N
        const y = (i - x) / N
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy
            if (nx >= 0 && nx < N && ny >= 0 && ny < N) grown[ny * N + nx] = 1
          }
      }
      expect(components(grown)).toBe(components(mask))
    }
  })
})
