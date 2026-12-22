import { describe, expect, it } from 'vitest'
import {
  SKILL_NODES,
  buy,
  canBuy,
  cloneSkills,
  defaultSkills,
  isUnlocked,
  levelMultiplier,
  maxLevel,
  nextCost,
  nodeLevel,
  sameSkills,
  seerSight,
} from '../../src/core/skills'
import type { NodeId, SkillState } from '../../src/core/skills'

const node = (id: NodeId) => SKILL_NODES.find((n) => n.id === id)!

const withLevels = (patch: Partial<SkillState>): SkillState => ({ ...defaultSkills(), ...patch })

describe('skill catalogue', () => {
  it('uses the approved costs', () => {
    expect(node('collect').costs).toEqual([3])
    expect(node('timeBoost').costs).toEqual([8])
    expect(node('piercing').costs).toEqual([10])
    expect(node('explosive').costs).toEqual([15])
    expect(node('speed:red').costs).toEqual([5, 10, 20, 40])
    expect(node('strength:red').costs).toEqual([5, 10, 20, 40])
    expect(node('rook').costs).toEqual([20])
    for (const k of ['piercing', 'explosive', 'rook'] as const) {
      expect(node(`speed:${k}`).costs).toEqual([8, 15, 30, 60])
      expect(node(`strength:${k}`).costs).toEqual([8, 15, 30, 60])
    }
  })

  it('lists every node once with a trunk, Spanish copy and layout', () => {
    expect(SKILL_NODES.map((n) => n.id).sort()).toEqual(
      [
        'collect',
        'timeBoost',
        'piercing',
        'explosive',
        'rook',
        'speed:red',
        'speed:piercing',
        'speed:explosive',
        'speed:rook',
        'strength:red',
        'strength:piercing',
        'strength:explosive',
        'strength:rook',
        'seer',
        'speed:seer',
        'sight:seer',
        'lightning',
        'speed:lightning',
        'bolts:lightning',
      ].sort(),
    )
    for (const n of SKILL_NODES) {
      expect(n.name.length).toBeGreaterThan(0)
      expect(n.describe(1).length).toBeGreaterThan(0)
      expect(Number.isInteger(n.layout.col) && Number.isInteger(n.layout.row)).toBe(true)
    }
    expect(node('collect')).toMatchObject({ trunk: 'general', layout: { col: 0, row: 0 } })
    expect(node('timeBoost')).toMatchObject({ trunk: 'general', layout: { col: 0, row: 1 }, requires: ['collect'] })
    expect(node('piercing')).toMatchObject({ trunk: 'balls', layout: { col: 1, row: 0 }, requires: [] })
    expect(node('explosive')).toMatchObject({ trunk: 'balls', layout: { col: 2, row: 0 }, requires: ['piercing'] })
    expect(node('rook')).toMatchObject({
      trunk: 'balls',
      name: 'Bolita torre',
      layout: { col: 3, row: 0 },
      requires: ['explosive'],
    })
    expect(node('rook').describe(1)).toBe('Solo se mueve en horizontal o vertical. Si se atora, espera a que la recojas.')
    expect(node('speed:explosive')).toMatchObject({ trunk: 'balls', layout: { col: 2, row: -1 } })
    expect(node('speed:rook')).toMatchObject({ trunk: 'balls', layout: { col: 3, row: -1 }, requires: ['rook'] })
    expect(node('strength:rook')).toMatchObject({ trunk: 'balls', layout: { col: 3, row: 1 }, requires: ['rook'] })
    expect(node('strength:red')).toMatchObject({ trunk: 'balls', layout: { col: 0, row: 1 } })
  })

  it('describes the effect at a given level in Spanish', () => {
    expect(node('speed:red').describe(1)).toBe('Se mueve ×1,75')
    expect(node('speed:piercing').describe(4)).toBe('Se mueve ×4')
    expect(node('strength:red').describe(2)).toBe('Baja 2,5 colores por golpe')
    expect(node('strength:explosive').describe(3)).toBe('Cada celda de la explosión baja 3,25 colores')
    expect(node('strength:piercing').describe(1)).toBe('Fuerza 2,75')
    expect(node('strength:rook').describe(2)).toBe('Baja 2,5 colores por golpe')
    expect(node('speed:rook').describe(1)).toBe('Se mueve ×1,75')
  })

  it('multiplies by 1 + 0.75 per level', () => {
    expect([0, 1, 2, 3, 4].map(levelMultiplier)).toEqual([1, 1.75, 2.5, 3.25, 4])
  })
})

describe('defaultSkills / nodeLevel / maxLevel', () => {
  it('starts with nothing bought and every track at 0', () => {
    expect(defaultSkills()).toEqual({
      collect: false,
      timeBoost: false,
      piercing: false,
      explosive: false,
      rook: false,
      seer: false,
      lightning: false,
      speed: { red: 0, piercing: 0, explosive: 0, rook: 0, seer: 0, lightning: 0 },
      strength: { red: 0, piercing: 0, explosive: 0, rook: 0 },
      sight: { seer: 0 },
      bolts: { lightning: 0 },
    })
  })

  it('reports booleans as 0/1 and tracks as their level', () => {
    const s = withLevels({ collect: true, speed: { red: 3, piercing: 0, explosive: 1, rook: 0, seer: 0, lightning: 0 } })
    expect(nodeLevel(s, 'collect')).toBe(1)
    expect(nodeLevel(s, 'timeBoost')).toBe(0)
    expect(nodeLevel(s, 'speed:red')).toBe(3)
    expect(nodeLevel(s, 'speed:explosive')).toBe(1)
    expect(nodeLevel(s, 'strength:red')).toBe(0)
  })

  it('caps booleans at 1 and tracks at 4', () => {
    expect(maxLevel('collect')).toBe(1)
    expect(maxLevel('explosive')).toBe(1)
    expect(maxLevel('speed:red')).toBe(4)
    expect(maxLevel('strength:piercing')).toBe(4)
  })
})

describe('isUnlocked', () => {
  it('keeps Acelerar locked until Recoger is owned', () => {
    expect(isUnlocked(defaultSkills(), 'timeBoost')).toBe(false)
    expect(isUnlocked(withLevels({ collect: true }), 'timeBoost')).toBe(true)
  })

  it('keeps Explosiva locked until Penetrante is owned', () => {
    expect(isUnlocked(defaultSkills(), 'explosive')).toBe(false)
    expect(isUnlocked(withLevels({ piercing: true }), 'explosive')).toBe(true)
  })

  it('keeps a ball track locked until its ball is owned; red is always owned', () => {
    expect(isUnlocked(defaultSkills(), 'speed:red')).toBe(true)
    expect(isUnlocked(defaultSkills(), 'strength:red')).toBe(true)
    expect(isUnlocked(defaultSkills(), 'speed:piercing')).toBe(false)
    expect(isUnlocked(withLevels({ piercing: true }), 'speed:piercing')).toBe(true)
    expect(isUnlocked(withLevels({ piercing: true }), 'strength:explosive')).toBe(false)
  })

  it('keeps Torre and its tracks locked until Explosiva and Torre are owned', () => {
    expect(isUnlocked(withLevels({ piercing: true }), 'rook')).toBe(false)
    expect(isUnlocked(withLevels({ piercing: true, explosive: true }), 'rook')).toBe(true)
    expect(isUnlocked(withLevels({ explosive: true }), 'speed:rook')).toBe(false)
    expect(isUnlocked(withLevels({ rook: true }), 'speed:rook')).toBe(true)
    expect(isUnlocked(withLevels({ rook: true }), 'strength:rook')).toBe(true)
  })

  it('leaves root nodes unlocked', () => {
    expect(isUnlocked(defaultSkills(), 'collect')).toBe(true)
    expect(isUnlocked(defaultSkills(), 'piercing')).toBe(true)
  })
})

describe('nextCost', () => {
  it('walks a track 8/15/30/60 then null', () => {
    let s = withLevels({ piercing: true })
    const seen: (number | null)[] = []
    for (let i = 0; i < 5; i++) {
      seen.push(nextCost(s, 'strength:piercing'))
      if (nextCost(s, 'strength:piercing') !== null) s = buy(s, 'strength:piercing')
    }
    expect(seen).toEqual([8, 15, 30, 60, null])
  })

  it('returns the cost for unbought booleans and null once bought', () => {
    expect(nextCost(defaultSkills(), 'piercing')).toBe(10)
    expect(nextCost(withLevels({ piercing: true }), 'piercing')).toBeNull()
  })
})

describe('canBuy', () => {
  it('requires enough coins', () => {
    expect(canBuy(defaultSkills(), 'collect', 2)).toBe(false)
    expect(canBuy(defaultSkills(), 'collect', 3)).toBe(true)
  })

  it('is false when maxed or owned', () => {
    expect(canBuy(withLevels({ speed: { red: 4, piercing: 0, explosive: 0, rook: 0, seer: 0, lightning: 0 } }), 'speed:red', 999)).toBe(false)
    expect(canBuy(withLevels({ collect: true }), 'collect', 999)).toBe(false)
  })

  it('is false for a locked node even with plenty of coins', () => {
    expect(canBuy(defaultSkills(), 'explosive', 999)).toBe(false)
    expect(canBuy(defaultSkills(), 'timeBoost', 999)).toBe(false)
    expect(canBuy(defaultSkills(), 'speed:piercing', 999)).toBe(false)
  })
})

describe('buy', () => {
  it('sets booleans and increments track levels without mutating', () => {
    const base = defaultSkills()
    const a = buy(base, 'piercing')
    const b = buy(base, 'strength:red')
    expect(a.piercing).toBe(true)
    expect(b.strength.red).toBe(1)
    expect(base).toEqual(defaultSkills())
    expect(buy(b, 'strength:red').strength.red).toBe(2)
    expect(b.strength.red).toBe(1)
  })
})

describe('sameSkills / cloneSkills', () => {
  it('is true for equal states and false when any field differs', () => {
    expect(sameSkills(defaultSkills(), defaultSkills())).toBe(true)
    expect(sameSkills(defaultSkills(), buy(defaultSkills(), 'speed:red'))).toBe(false)
    expect(sameSkills(defaultSkills(), withLevels({ explosive: true }))).toBe(false)
  })

  it('clones deeply', () => {
    const a = defaultSkills()
    const b = cloneSkills(a)
    b.speed.red = 2
    expect(a.speed.red).toBe(0)
  })
})

describe('seer ball catalogue', () => {
  it('adds the seer after Torre for 25 with Velocidad and Videncia but no Fuerza', () => {
    expect(node('seer')).toMatchObject({
      trunk: 'balls',
      name: 'Bolita vidente',
      costs: [25],
      requires: ['rook'],
      layout: { col: 4, row: 0 },
    })
    expect(node('seer').describe(1)).toBe('Revela todo lo oculto alrededor de donde golpea. Fuerza 0,5.')
    expect(node('speed:seer')).toMatchObject({ costs: [8, 15, 30, 60], requires: ['seer'], layout: { col: 4, row: -1 } })
    expect(node('sight:seer')).toMatchObject({
      name: 'Videncia (vidente)',
      costs: [8, 15, 30, 60],
      requires: ['seer'],
      layout: { col: 4, row: 1 },
    })
    expect(SKILL_NODES.some((n) => (n.id as string) === 'strength:seer')).toBe(false)
  })

  it('describes Videncia as a radius of 5 + 1.25 cells per level', () => {
    expect([1, 2, 3, 4].map((l) => node('sight:seer').describe(l))).toEqual([
      'Revela en un radio de 6,25 celdas',
      'Revela en un radio de 7,5 celdas',
      'Revela en un radio de 8,75 celdas',
      'Revela en un radio de 10 celdas',
    ])
    expect([0, 1, 2, 3, 4].map(seerSight)).toEqual([5, 6.25, 7.5, 8.75, 10])
    expect(node('speed:seer').describe(1)).toBe('Se mueve ×1,75')
  })

  it('locks the seer behind Torre and its tracks behind the seer', () => {
    expect(isUnlocked(withLevels({ explosive: true }), 'seer')).toBe(false)
    expect(isUnlocked(withLevels({ rook: true }), 'seer')).toBe(true)
    expect(isUnlocked(withLevels({ rook: true }), 'sight:seer')).toBe(false)
    expect(isUnlocked(withLevels({ seer: true }), 'sight:seer')).toBe(true)
    expect(isUnlocked(withLevels({ seer: true }), 'speed:seer')).toBe(true)
  })

  it('buys and levels Videncia without touching other tracks', () => {
    const base = withLevels({ seer: true })
    const once = buy(base, 'sight:seer')
    expect(once.sight.seer).toBe(1)
    expect(base.sight.seer).toBe(0)
    expect(nodeLevel(once, 'sight:seer')).toBe(1)
    expect(nextCost(once, 'sight:seer')).toBe(15)
    expect(maxLevel('sight:seer')).toBe(4)
    expect(sameSkills(once, base)).toBe(false)
    expect(sameSkills(cloneSkills(once), once)).toBe(true)
    expect(nodeLevel(buy(base, 'speed:seer'), 'speed:seer')).toBe(1)
  })
})
