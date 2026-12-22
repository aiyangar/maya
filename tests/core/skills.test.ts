import { describe, expect, it } from 'vitest'
import { SKILLS, buy, canBuy, defaultSkills, deliveredSkills, nextCost, sameSkills, skillLevel } from '../../src/core/skills'

const costsOf = (id: string) => SKILLS.find((s) => s.id === id)?.costs

describe('skill catalogue', () => {
  it('uses the approved costs', () => {
    expect(costsOf('collect')).toEqual([3])
    expect(costsOf('timeBoost')).toEqual([8])
    expect(costsOf('redStrength')).toEqual([5, 10, 20])
    expect(costsOf('redSpeed')).toEqual([5, 10, 20])
    expect(costsOf('piercing')).toEqual([10])
    expect(costsOf('explosive')).toEqual([15])
  })

  it('has unique ids and Spanish copy', () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length)
    for (const s of SKILLS) {
      expect(s.name.length).toBeGreaterThan(0)
      expect(s.description.length).toBeGreaterThan(0)
    }
  })

  it('delivers collect, timeBoost, the red upgrades, the piercing and the explosive ball', () => {
    expect([...deliveredSkills]).toEqual(['collect', 'timeBoost', 'redStrength', 'redSpeed', 'piercing', 'explosive'])
  })
})

describe('defaultSkills / skillLevel', () => {
  it('starts with nothing bought and multipliers at 1', () => {
    expect(defaultSkills()).toEqual({
      collect: false,
      timeBoost: false,
      redStrength: 1,
      redSpeed: 1,
      piercing: false,
      explosive: false,
    })
  })

  it('reports booleans as 0/1 and multipliers as their level', () => {
    const s = { ...defaultSkills(), collect: true, redSpeed: 3 }
    expect(skillLevel(s, 'collect')).toBe(1)
    expect(skillLevel(s, 'timeBoost')).toBe(0)
    expect(skillLevel(s, 'redSpeed')).toBe(3)
    expect(skillLevel(s, 'redStrength')).toBe(1)
  })
})

describe('nextCost', () => {
  it('walks the multiplier costs and ends at null', () => {
    const at = (n: number) => nextCost({ ...defaultSkills(), redStrength: n }, 'redStrength')
    expect([at(1), at(2), at(3), at(4)]).toEqual([5, 10, 20, null])
  })

  it('returns the cost for unbought booleans and null once bought', () => {
    expect(nextCost(defaultSkills(), 'piercing')).toBe(10)
    expect(nextCost({ ...defaultSkills(), piercing: true }, 'piercing')).toBeNull()
  })
})

describe('canBuy', () => {
  it('requires enough coins', () => {
    expect(canBuy(defaultSkills(), 'collect', 2)).toBe(false)
    expect(canBuy(defaultSkills(), 'collect', 3)).toBe(true)
  })

  it('is false when maxed or owned', () => {
    expect(canBuy({ ...defaultSkills(), redSpeed: 4 }, 'redSpeed', 999)).toBe(false)
    expect(canBuy({ ...defaultSkills(), collect: true }, 'collect', 999)).toBe(false)
  })
})

describe('buy', () => {
  it('sets booleans and increments multipliers without mutating', () => {
    const base = defaultSkills()
    const a = buy(base, 'explosive')
    const b = buy(base, 'redStrength')
    expect(a.explosive).toBe(true)
    expect(b.redStrength).toBe(2)
    expect(base).toEqual(defaultSkills())
    expect(buy(b, 'redStrength').redStrength).toBe(3)
  })
})

describe('sameSkills', () => {
  it('is true for equal states and false when any field differs', () => {
    expect(sameSkills(defaultSkills(), defaultSkills())).toBe(true)
    expect(sameSkills(defaultSkills(), { ...defaultSkills(), redSpeed: 2 })).toBe(false)
    expect(sameSkills(defaultSkills(), { ...defaultSkills(), explosive: true })).toBe(false)
  })
})
