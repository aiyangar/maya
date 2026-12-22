import { describe, expect, it } from 'vitest'
import { buy, defaultSkills } from '../../src/core/skills'
import { boxState, treeLayout } from '../../src/ui/treeLayout'

describe('treeLayout', () => {
  const { boxes, edges } = treeLayout()
  const box = (key: string) => boxes.find((b) => b.key === key)

  it('places the general trunk from the catalogue layout', () => {
    expect(box('collect')).toEqual({ key: 'collect', node: 'collect', trunk: 'general', col: 0, row: 0 })
    expect(box('timeBoost')).toEqual({ key: 'timeBoost', node: 'timeBoost', trunk: 'general', col: 0, row: 1 })
  })

  it('synthesises the always-owned red ball at the balls root', () => {
    expect(box('red')).toEqual({ key: 'red', node: 'red', trunk: 'balls', col: 0, row: 0 })
    expect(box('piercing')).toMatchObject({ trunk: 'balls', col: 1, row: 0 })
    expect(box('explosive')).toMatchObject({ trunk: 'balls', col: 2, row: 0 })
  })

  it('expands each track into four boxes, level 1 nearest the ball', () => {
    for (const [kind, col] of [['red', 0], ['piercing', 1], ['explosive', 2]] as const) {
      for (let level = 1; level <= 4; level++) {
        expect(box(`speed:${kind}:${level}`)).toEqual({
          key: `speed:${kind}:${level}`,
          node: `speed:${kind}`,
          level,
          trunk: 'balls',
          col,
          row: -level,
        })
        expect(box(`strength:${kind}:${level}`)).toMatchObject({ node: `strength:${kind}`, level, col, row: level })
      }
    }
    expect(boxes).toHaveLength(2 + 3 + 24)
  })

  it('uses integer grid coordinates and unique keys', () => {
    for (const b of boxes) {
      expect(Number.isInteger(b.col)).toBe(true)
      expect(Number.isInteger(b.row)).toBe(true)
    }
    expect(new Set(boxes.map((b) => b.key)).size).toBe(boxes.length)
  })

  it('joins balls in a chain, tracks from their ball outward, and collect to timeBoost', () => {
    const expected = [
      { from: 'collect', to: 'timeBoost' },
      { from: 'red', to: 'piercing' },
      { from: 'piercing', to: 'explosive' },
    ]
    for (const kind of ['red', 'piercing', 'explosive']) {
      for (const track of ['speed', 'strength']) {
        expected.push({ from: kind, to: `${track}:${kind}:1` })
        for (let level = 2; level <= 4; level++) {
          expected.push({ from: `${track}:${kind}:${level - 1}`, to: `${track}:${kind}:${level}` })
        }
      }
    }
    expect(edges).toHaveLength(expected.length)
    expect(edges).toEqual(expect.arrayContaining(expected))
    const keys = new Set(boxes.map((b) => b.key))
    for (const e of edges) {
      expect(keys.has(e.from) && keys.has(e.to)).toBe(true)
    }
  })

  it('is deterministic', () => {
    expect(treeLayout()).toEqual(treeLayout())
  })
})

describe('boxState', () => {
  const { boxes } = treeLayout()
  const box = (key: string) => boxes.find((b) => b.key === key)!

  it('treats the red ball as owned and its first upgrades as buyable', () => {
    const s = defaultSkills()
    expect(boxState(box('red'), s)).toBe('owned')
    expect(boxState(box('speed:red:1'), s)).toBe('buyable')
    expect(boxState(box('speed:red:2'), s)).toBe('locked')
    expect(boxState(box('strength:red:1'), s)).toBe('buyable')
  })

  it('locks flag nodes until their prerequisite is owned', () => {
    let s = defaultSkills()
    expect(boxState(box('collect'), s)).toBe('buyable')
    expect(boxState(box('timeBoost'), s)).toBe('locked')
    expect(boxState(box('explosive'), s)).toBe('locked')
    s = buy(s, 'collect')
    expect(boxState(box('collect'), s)).toBe('owned')
    expect(boxState(box('timeBoost'), s)).toBe('buyable')
  })

  it('walks track levels and locks tracks of unowned balls', () => {
    let s = defaultSkills()
    expect(boxState(box('speed:piercing:1'), s)).toBe('locked')
    s = buy(s, 'piercing')
    expect(boxState(box('speed:piercing:1'), s)).toBe('buyable')
    s = buy(buy(s, 'speed:piercing'), 'speed:piercing')
    expect(boxState(box('speed:piercing:1'), s)).toBe('owned')
    expect(boxState(box('speed:piercing:2'), s)).toBe('owned')
    expect(boxState(box('speed:piercing:3'), s)).toBe('buyable')
    expect(boxState(box('speed:piercing:4'), s)).toBe('locked')
  })
})
