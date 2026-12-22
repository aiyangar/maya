import { describe, expect, it } from 'vitest'
import { buy, defaultSkills } from '../../src/core/skills'
import { boxState, panelFor, treeLayout } from '../../src/ui/treeLayout'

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
    for (const [kind, col] of [['red', 0], ['piercing', 1], ['explosive', 2], ['rook', 3]] as const) {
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
    for (let level = 1; level <= 4; level++) {
      expect(box(`speed:seer:${level}`)).toMatchObject({ node: 'speed:seer', level, col: 4, row: -level })
      expect(box(`sight:seer:${level}`)).toMatchObject({ node: 'sight:seer', level, col: 4, row: level })
      expect(box(`speed:lightning:${level}`)).toMatchObject({ node: 'speed:lightning', level, col: 5, row: -level })
      expect(box(`bolts:lightning:${level}`)).toMatchObject({ node: 'bolts:lightning', level, col: 5, row: level })
    }
    expect(boxes).toHaveLength(2 + 6 + 48)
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
      { from: 'explosive', to: 'rook' },
      { from: 'rook', to: 'seer' },
      { from: 'seer', to: 'lightning' },
    ]
    const second: Record<string, string> = { seer: 'sight', lightning: 'bolts' }
    const tracks = (kind: string) => ['speed', second[kind] ?? 'strength']
    for (const kind of ['red', 'piercing', 'explosive', 'rook', 'seer', 'lightning']) {
      for (const track of tracks(kind)) {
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

describe('panelFor', () => {
  const { boxes } = treeLayout()
  const box = (key: string) => boxes.find((b) => b.key === key)!
  const at = (level: number) => {
    let s = defaultSkills()
    for (let i = 0; i < level; i++) s = buy(s, 'speed:red')
    return s
  }

  it('shows the next level as buyable', () => {
    const p = panelFor(at(0), 100, box('speed:red:1'))
    expect(p).toMatchObject({ title: 'Velocidad 1 · Bolita básica', cost: 5, buyId: 'speed:red', status: '[0/4]' })
  })

  it('shows a future box as its own level, not buyable', () => {
    const p = panelFor(at(0), 1000, box('speed:red:3'))
    expect(p).toMatchObject({
      title: 'Velocidad 3 · Bolita básica',
      status: 'Requiere Velocidad 2',
      cost: 20,
      buyId: null,
    })
    expect(p.description).toBe('Se mueve ×3,25')
  })

  it('titles the rook node and its tracks with the rook ball', () => {
    expect(panelFor(defaultSkills(), 100, box('rook'))).toMatchObject({ title: 'Bolita torre' })
    expect(panelFor(buy(defaultSkills(), 'rook'), 100, box('speed:rook:1'))).toMatchObject({
      title: 'Velocidad 1 · Bolita torre',
      buyId: 'speed:rook',
    })
  })

  it('shows an owned level as Comprada', () => {
    const p = panelFor(at(2), 1000, box('speed:red:1'))
    expect(p).toMatchObject({ title: 'Velocidad 1 · Bolita básica', status: 'Comprada', cost: null, buyId: null })
  })

  it('shows the max level box as Comprada when maxed', () => {
    expect(panelFor(at(4), 1000, box('speed:red:4'))).toMatchObject({ status: 'Comprada', buyId: null })
  })

  it('reports the lock and disables buying while the ball is locked', () => {
    const p = panelFor(defaultSkills(), 1000, box('strength:piercing:1'))
    expect(p.lock).toMatch(/^Bloqueada/)
    expect(p.buyId).toBeNull()
  })

  it('disables buying without enough coins', () => {
    expect(panelFor(at(0), 4, box('speed:red:1')).buyId).toBeNull()
  })
})
