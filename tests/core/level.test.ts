import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import { colourWeights, generateLevel } from '../../src/core/level'
import { numeralMask } from '../../src/core/numerals'
import { createRng } from '../../src/core/rng'
import { Cell } from '../../src/core/types'

const N: number = CONFIG.BOARD_SIZE

function expectedColour(level: number): number {
  return colourWeights(level).reduce((sum, w, i) => sum + (i + 1) * w, 0)
}

describe('colourWeights', () => {
  it('has 7 entries summing to 1 for every level', () => {
    for (let level = 0; level <= CONFIG.MAX_LEVEL; level++) {
      const w = colourWeights(level)
      expect(w).toHaveLength(7)
      expect(Math.abs(w.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9)
    }
  })

  it('favours red at level 0 and violet at level 20', () => {
    const first = colourWeights(0)
    const last = colourWeights(20)
    expect(first[0]).toBeGreaterThan(first[6])
    expect(last[6]).toBeGreaterThan(last[0])
  })

  it('shifts the expected colour upwards from level 0 to 20', () => {
    expect(expectedColour(20)).toBeGreaterThan(expectedColour(0))
  })
})

describe('generateLevel', () => {
  const board = generateLevel(7, createRng(42))

  it('draws the numeral in white', () => {
    const mask = numeralMask(7, N)
    for (let i = 0; i < mask.length; i++) {
      expect(board.kind[i] === Cell.White).toBe(mask[i] === 1)
    }
  })

  it('has no empty or golden cells and nothing revealed', () => {
    expect(board.kind.every((k) => k !== Cell.Empty && k !== Cell.Golden)).toBe(true)
    expect(board.revealed.every((r) => r === 0)).toBe(true)
  })

  it('places silver at roughly the configured rate', () => {
    let nonWhite = 0
    let silver = 0
    for (const k of board.kind) {
      if (k !== Cell.White) nonWhite++
      if (k === Cell.Silver) silver++
    }
    expect(silver).toBe(Math.round(CONFIG.SILVER_RATE * nonWhite))
    expect(Math.abs(silver / nonWhite - CONFIG.SILVER_RATE)).toBeLessThan(0.003)
  })

  it('is deterministic for a given seed', () => {
    expect(generateLevel(7, createRng(42)).kind).toEqual(board.kind)
  })

  it('rejects levels outside 0..20', () => {
    expect(() => generateLevel(21, createRng(1))).toThrow()
    expect(() => generateLevel(-1, createRng(1))).toThrow()
  })
})
