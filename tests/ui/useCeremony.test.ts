import { describe, expect, it } from 'vitest'
import type { Camera } from '../../src/render/camera'
import { createCeremony, onGoldenBroken, startCeremony, stepCeremony } from '../../src/ui/ceremony'
import type { Ceremony } from '../../src/ui/ceremony'
import { BURST_LIFETIME_S, ageBurst, ceremonyCameraTarget, restoredCamera } from '../../src/ui/useCeremony'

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
    expect(ageBurst({ x: 1, y: 2, age: BURST_LIFETIME_S - 0.01 }, 0.02)).toBeNull()
  })

  it('passes null through', () => {
    expect(ageBurst(null, 0.1)).toBeNull()
  })
})
