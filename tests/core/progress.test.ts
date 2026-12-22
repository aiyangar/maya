import { describe, expect, it } from 'vitest'
import { Cell } from '../../src/core/types'
import { createLevelStats, fibThreshold, pointsForDrop, pointsForHit, recordDestroyed, recordHit } from '../../src/core/progress'

describe('fibThreshold', () => {
  it('returns the Fibonacci sequence starting at 1, 2', () => {
    const first = Array.from({ length: 7 }, (_, i) => fibThreshold(i))
    expect(first).toEqual([1, 2, 3, 5, 8, 13, 21])
  })
})

describe('recordDestroyed', () => {
  it('earns a ball at the 1st, 2nd, 3rd, 5th, 8th and 13th ball-destroys', () => {
    const stats = createLevelStats()
    const earnedAt: number[] = []
    for (let n = 1; n <= 13; n++) {
      if (recordDestroyed(stats, 'ball') === 1) earnedAt.push(n)
    }
    expect(earnedAt).toEqual([1, 2, 3, 5, 8, 13])
    expect(stats.ballDestroyed).toBe(13)
    expect(stats.score).toBe(0)
  })

  it('gives no balls for mine-destroys', () => {
    const stats = createLevelStats()
    let earned = 0
    for (let n = 0; n < 9; n++) earned += recordDestroyed(stats, 'mine')
    expect(earned).toBe(0)
    expect(stats.score).toBe(0)
    expect(stats.ballDestroyed).toBe(0)
  })

  it('does not count mine-destroys toward Fibonacci thresholds', () => {
    const stats = createLevelStats()
    for (let n = 0; n < 5; n++) recordDestroyed(stats, 'mine')
    expect(recordDestroyed(stats, 'ball')).toBe(1)
  })

  it('earns 19 balls for 6765 ball-destroys', () => {
    const stats = createLevelStats()
    let earned = 0
    for (let n = 0; n < 6765; n++) earned += recordDestroyed(stats, 'ball')
    expect(earned).toBe(19)
  })
})

describe('pointsForHit', () => {
  it('awards colour + 1 for colours 1..7', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(pointsForHit)).toEqual([2, 3, 4, 5, 6, 7, 8])
  })

  it('awards nothing for white, silver, golden and empty', () => {
    for (const k of [Cell.White, Cell.Silver, Cell.Golden, Cell.Empty]) expect(pointsForHit(k)).toBe(0)
  })
})

describe('pointsForDrop', () => {
  it('sums every colour peeled', () => {
    expect(pointsForDrop(Cell.Violet, Cell.Green)).toBe(8 + 7 + 6)
  })

  it('sums down to red when the cell breaks', () => {
    expect(pointsForDrop(Cell.Yellow, Cell.Empty)).toBe(4 + 3 + 2)
  })

  it('matches pointsForHit for a single colour drop', () => {
    for (let c = 1; c <= 7; c++) expect(pointsForDrop(c, c - 1)).toBe(pointsForHit(c))
  })

  it('awards nothing for non-colour kinds', () => {
    for (const k of [Cell.White, Cell.Silver, Cell.Golden, Cell.Empty]) expect(pointsForDrop(k, 0)).toBe(0)
  })
})

describe('recordHit', () => {
  it('adds and returns the points for the colour', () => {
    const stats = createLevelStats()
    expect(recordHit(stats, Cell.Violet)).toBe(8)
    expect(recordHit(stats, Cell.Red)).toBe(2)
    expect(stats.score).toBe(10)
  })
})
