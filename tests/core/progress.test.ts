import { describe, expect, it } from 'vitest'
import { createLevelStats, fibThreshold, recordDestroyed } from '../../src/core/progress'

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
    expect(stats.score).toBe(13)
  })

  it('gives no balls for mine-destroys but adds to score', () => {
    const stats = createLevelStats()
    let earned = 0
    for (let n = 0; n < 9; n++) earned += recordDestroyed(stats, 'mine')
    expect(earned).toBe(0)
    expect(stats.score).toBe(9)
    expect(stats.ballDestroyed).toBe(0)
  })

  it('counts mine-destroys toward score but not toward Fibonacci thresholds', () => {
    const stats = createLevelStats()
    for (let n = 0; n < 5; n++) recordDestroyed(stats, 'mine')
    expect(recordDestroyed(stats, 'ball')).toBe(1)
    expect(stats.score).toBe(6)
  })

  it('earns 19 balls for 6765 ball-destroys', () => {
    const stats = createLevelStats()
    let earned = 0
    for (let n = 0; n < 6765; n++) earned += recordDestroyed(stats, 'ball')
    expect(earned).toBe(19)
  })
})
