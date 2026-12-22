import { describe, expect, it } from 'vitest'
import type { Camera } from '../../src/render/camera'
import { CONFIG } from '../../src/core/config'
import { createCeremony, onGoldenBroken, startCeremony, stepCeremony } from '../../src/ui/ceremony'
import type { Ceremony } from '../../src/ui/ceremony'
import { BLAST_DURATION_S, BURST_DURATION_S, SIGHT_DURATION_S } from '../../src/render/renderer'
import { MAX_BLASTS, MAX_SIGHTS, addBlast, addSight, ageBlasts, ageSights, ageBurst, ageFlash, ceremonyCameraTarget, flashFromEvent, restoredCamera } from '../../src/ui/useCeremony'

const manualCam: Camera = { cx: 5, cy: 6, zoom: 7, mode: 'manual' }
const autoCam: Camera = { cx: 30, cy: 40, zoom: 3, mode: 'auto' }
const target = { x: 10, y: 20 }

function toReturn(c: Ceremony): Ceremony {
  let next = c
  while (next.phase !== 'return') next = stepCeremony(next, 0.05)
  return next
}

describe('ceremonyCameraTarget', () => {
  it('returns null while idle', () => {
    expect(ceremonyCameraTarget(createCeremony(), 900, 600)).toBeNull()
  })

  it('targets the golden cell during approach and impact', () => {
    const approach = startCeremony(createCeremony(), target, autoCam)
    expect(ceremonyCameraTarget(approach, 900, 600)).toMatchObject({ cx: 10.5, cy: 20.5 })
    const impact = onGoldenBroken(approach, target, autoCam)
    expect(ceremonyCameraTarget(impact, 900, 600)).toMatchObject({ cx: 10.5, cy: 20.5 })
  })

  it('eases back to the saved view on return when the camera was manual', () => {
    const ret = toReturn(onGoldenBroken(createCeremony(), target, manualCam))
    expect(ceremonyCameraTarget(ret, 900, 600)).toEqual({ cx: 5, cy: 6, zoom: 7 })
  })

  it('hands control back to auto-follow on return when the camera was auto', () => {
    const ret = toReturn(onGoldenBroken(createCeremony(), target, autoCam))
    expect(ceremonyCameraTarget(ret, 900, 600)).toBeNull()
  })
})

describe('restoredCamera', () => {
  it('snaps back to the saved manual view and keeps manual mode', () => {
    const current: Camera = { cx: 50, cy: 50, zoom: 2, mode: 'auto' }
    expect(restoredCamera(manualCam, current)).toEqual(manualCam)
  })

  it('keeps the current position in auto mode when the camera was auto', () => {
    const current: Camera = { cx: 50, cy: 50, zoom: 2, mode: 'auto' }
    expect(restoredCamera(autoCam, current)).toEqual(current)
  })
})

describe('ageBurst', () => {
  it('advances age by the given real dt', () => {
    expect(ageBurst({ x: 1, y: 2, age: 0.5 }, 0.25)).toEqual({ x: 1, y: 2, age: 0.75 })
  })

  it('clears the burst once its lifetime has passed', () => {
    expect(ageBurst({ x: 1, y: 2, age: BURST_DURATION_S - 0.01 }, 0.02)).toBeNull()
  })

  it('passes null through', () => {
    expect(ageBurst(null, 0.1)).toBeNull()
  })
})

describe('ageFlash', () => {
  it('advances age by the given real dt', () => {
    expect(ageFlash({ x: 1, y: 2, age: 0.1 }, 0.1)).toEqual({ x: 1, y: 2, age: 0.2 })
  })

  it('clears the flash at or after its duration', () => {
    expect(ageFlash({ x: 1, y: 2, age: 0.3 }, CONFIG.REVEAL_FLASH_S - 0.3)).toBeNull()
    expect(ageFlash({ x: 1, y: 2, age: 0.3 }, 0.5)).toBeNull()
  })

  it('passes null through', () => {
    expect(ageFlash(null, 0.1)).toBeNull()
  })
})

describe('flashFromEvent', () => {
  it('starts a fresh flash on goldenRevealed', () => {
    expect(flashFromEvent({ type: 'goldenRevealed', x: 3, y: 4 })).toEqual({ x: 3, y: 4, age: 0 })
  })

  it('ignores other events', () => {
    expect(flashFromEvent({ type: 'golden', x: 3, y: 4 })).toBeNull()
  })
})

describe('blasts', () => {
  it('lasts 0.35 s', () => {
    expect(BLAST_DURATION_S).toBe(0.35)
  })

  it('ages every blast and drops the expired ones', () => {
    const blasts = [
      { x: 1, y: 2, age: 0 },
      { x: 3, y: 4, age: BLAST_DURATION_S - 0.01 },
    ]
    expect(ageBlasts(blasts, 0.1)).toEqual([{ x: 1, y: 2, age: 0.1 }])
  })

  it('adds a fresh blast and keeps only the newest MAX_BLASTS', () => {
    let blasts = addBlast([], { type: 'blast', x: 5, y: 6 })
    expect(blasts).toEqual([{ x: 5, y: 6, age: 0 }])
    for (let i = 0; i < MAX_BLASTS + 3; i++) blasts = addBlast(blasts, { type: 'blast', x: i, y: 0 })
    expect(blasts).toHaveLength(MAX_BLASTS)
    expect(blasts[blasts.length - 1].x).toBe(MAX_BLASTS + 2)
  })

  it('ignores other events', () => {
    const blasts = [{ x: 1, y: 1, age: 0 }]
    expect(addBlast(blasts, { type: 'golden', x: 3, y: 4 })).toBe(blasts)
  })
})

describe('sight rings', () => {
  it('lasts 0.4 s', () => {
    expect(SIGHT_DURATION_S).toBe(0.4)
  })

  it('ages every ring and drops the expired ones', () => {
    const rings = [
      { x: 1, y: 2, radius: 5, age: 0 },
      { x: 3, y: 4, radius: 5, age: SIGHT_DURATION_S - 0.01 },
    ]
    expect(ageSights(rings, 0.1)).toEqual([{ x: 1, y: 2, radius: 5, age: 0.1 }])
  })

  it('adds a ring carrying the event radius and keeps only the newest MAX_SIGHTS', () => {
    let rings = addSight([], { type: 'sight', x: 5, y: 6, radius: 7.5 })
    expect(rings).toEqual([{ x: 5, y: 6, radius: 7.5, age: 0 }])
    for (let i = 0; i < MAX_SIGHTS + 3; i++) rings = addSight(rings, { type: 'sight', x: i, y: 0, radius: 5 })
    expect(rings).toHaveLength(MAX_SIGHTS)
    expect(rings[rings.length - 1].x).toBe(MAX_SIGHTS + 2)
  })

  it('ignores other events', () => {
    const rings = [{ x: 1, y: 1, radius: 5, age: 0 }]
    expect(addSight(rings, { type: 'blast', x: 3, y: 4 })).toBe(rings)
  })
})
