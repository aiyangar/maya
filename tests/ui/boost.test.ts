import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import {
  activateBoost,
  boostScale,
  cancelBoost,
  createBoost,
  frameGameDt,
  isBoostActive,
} from '../../src/ui/boost'

describe('boost', () => {
  it('starts ready and inactive', () => {
    const b = createBoost()
    expect(b).toEqual({ activeUntil: 0, readyAt: 0 })
    expect(isBoostActive(b, 100)).toBe(false)
    expect(boostScale(b, 100)).toBe(1)
  })

  it('activates for 6 s with a 60 s cooldown from activation', () => {
    const b = activateBoost(createBoost(), 100)!
    expect(b).toEqual({ activeUntil: 106, readyAt: 160 })
    expect(boostScale(b, 100)).toBe(10)
    expect(boostScale(b, 105.9)).toBe(10)
    expect(isBoostActive(b, 105.9)).toBe(true)
    expect(boostScale(b, 106)).toBe(1)
    expect(isBoostActive(b, 106)).toBe(false)
  })

  it('activates only when ready', () => {
    const b = activateBoost(createBoost(), 100)!
    expect(activateBoost(b, 103)).toBeNull()
    expect(activateBoost(b, 159.9)).toBeNull()
    expect(activateBoost(b, 160)).toEqual({ activeUntil: 166, readyAt: 220 })
  })

  it('cancel ends the boost now and keeps the cooldown', () => {
    const b = activateBoost(createBoost(), 100)!
    const c = cancelBoost(b, 102)
    expect(c).toEqual({ activeUntil: 102, readyAt: 160 })
    expect(boostScale(c, 102)).toBe(1)
    expect(activateBoost(c, 150)).toBeNull()
  })

  it('cancel after expiry leaves the boost unchanged', () => {
    const b = activateBoost(createBoost(), 100)!
    expect(cancelBoost(b, 120)).toEqual(b)
  })
})

describe('frameGameDt', () => {
  it('scales the clamped real dt', () => {
    expect(frameGameDt(0.1, 10, false)).toBeCloseTo(1.0, 9)
    expect(frameGameDt(0.5, 1, false)).toBeCloseTo(0.25, 9)
    expect(frameGameDt(0.5, 10, false)).toBeCloseTo(2.5, 9)
    expect(frameGameDt(-1, 10, false)).toBe(0)
  })

  it('caps game time per frame while a golden is revealed', () => {
    expect(frameGameDt(0.1, 10, true)).toBeCloseTo(0.25, 9)
    expect(frameGameDt(0.01, 10, true)).toBeCloseTo(0.1, 9)
  })

  it('golden cap stays below the ceremony prediction lookahead', () => {
    const lookahead = CONFIG.CEREMONY_LOOKAHEAD_STEPS * CONFIG.PHYSICS_DT
    expect(frameGameDt(CONFIG.MAX_FRAME_DT, CONFIG.BOOST_SCALE, true)).toBeLessThan(lookahead)
  })
})
