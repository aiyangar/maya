import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import type { Camera } from '../../src/render/camera'
import {
  cameraOverride,
  createCeremony,
  duckGain,
  isLocked,
  justEnded,
  onGoldenBroken,
  startCeremony,
  stepCeremony,
  timeScale,
  type Ceremony,
} from '../../src/ui/ceremony'

const target = { x: 10, y: 20 }
const cam: Camera = { cx: 5, cy: 6, zoom: 7, mode: 'manual' }

function advance(c: Ceremony, seconds: number, dt = 0.01): Ceremony {
  let cur = c
  const steps = Math.round(seconds / dt)
  for (let i = 0; i < steps; i++) cur = stepCeremony(cur, dt)
  return cur
}

describe('ceremony', () => {
  it('starts idle with neutral outputs', () => {
    const c = createCeremony()
    expect(c.phase).toBe('idle')
    expect(timeScale(c)).toBe(1)
    expect(duckGain(c)).toBe(1)
    expect(isLocked(c)).toBe(false)
    expect(cameraOverride(c, 900, 600)).toBeNull()
  })

  it('runs the full timeline', () => {
    let c = startCeremony(createCeremony(), target, cam)
    expect(c.phase).toBe('approach')
    expect(isLocked(c)).toBe(true)
    expect(timeScale(c)).toBe(1)

    c = advance(c, CONFIG.CEREMONY_EASE_IN_S)
    expect(timeScale(c)).toBeCloseTo(CONFIG.CEREMONY_SLOW_SCALE, 5)
    expect(duckGain(c)).toBeCloseTo(CONFIG.CEREMONY_DUCK_GAIN, 5)
    c = advance(c, 1)
    expect(c.phase).toBe('approach')
    expect(timeScale(c)).toBeCloseTo(CONFIG.CEREMONY_SLOW_SCALE, 5)

    c = onGoldenBroken(c, target, cam)
    expect(c.phase).toBe('impact')
    expect(c.elapsed).toBe(0)
    expect(timeScale(c)).toBe(CONFIG.CEREMONY_SLOW_SCALE)
    expect(duckGain(c)).toBe(CONFIG.CEREMONY_DUCK_GAIN)

    c = advance(c, CONFIG.CEREMONY_HOLD_S - 0.05)
    expect(c.phase).toBe('impact')
    c = advance(c, 0.1)
    expect(c.phase).toBe('return')
    expect(c.savedCamera).toEqual(cam)

    let ends = 0
    let mid = advance(c, CONFIG.CEREMONY_EASE_OUT_S / 2)
    expect(timeScale(mid)).toBeGreaterThan(CONFIG.CEREMONY_SLOW_SCALE)
    expect(timeScale(mid)).toBeLessThan(1)
    expect(cameraOverride(mid, 900, 600)).toBeNull()
    for (let i = 0; i < 200; i++) {
      const next = stepCeremony(c, 0.01)
      if (justEnded(c, next)) ends++
      c = next
    }
    expect(ends).toBe(1)
    expect(c.phase).toBe('idle')
    expect(timeScale(c)).toBe(1)
    expect(duckGain(c)).toBe(1)
    expect(c.savedCamera).toBeNull()
  })

  it('falls back to impact from idle and saves the camera', () => {
    const c = onGoldenBroken(createCeremony(), target, cam)
    expect(c.phase).toBe('impact')
    expect(c.target).toEqual(target)
    expect(c.savedCamera).toEqual(cam)
  })

  it('ignores startCeremony when not idle and duplicate breaks', () => {
    const approach = startCeremony(createCeremony(), target, cam)
    expect(startCeremony(approach, { x: 1, y: 1 }, cam)).toBe(approach)
    const impact = onGoldenBroken(approach, target, cam)
    expect(onGoldenBroken(impact, target, cam)).toBe(impact)
    const ret = advance(impact, CONFIG.CEREMONY_HOLD_S + 0.05)
    expect(ret.phase).toBe('return')
    expect(onGoldenBroken(ret, target, cam)).toBe(ret)
  })

  it('clamps a huge dt to 0.1 s', () => {
    const c = stepCeremony(startCeremony(createCeremony(), target, cam), 5)
    expect(c.elapsed).toBeCloseTo(0.1, 10)
  })

  it('does not mutate its input and copies the camera', () => {
    const mutable: Camera = { ...cam }
    const c = startCeremony(createCeremony(), target, mutable)
    mutable.cx = 99
    expect(c.savedCamera?.cx).toBe(5)
    const before = { ...c }
    stepCeremony(c, 0.05)
    expect(c).toEqual(before)
  })

  it('zooms so 9 cells span the short side, centred on the cell', () => {
    const c = startCeremony(createCeremony(), target, cam)
    expect(cameraOverride(c, 900, 600)).toEqual({ cx: 10.5, cy: 20.5, zoom: 600 / 9 })
    const impact = onGoldenBroken(c, target, cam)
    expect(cameraOverride(impact, 900, 600)?.zoom).toBeCloseTo(600 / 9)
  })

  it('aborts to return when approach times out without a break', () => {
    let c = startCeremony(createCeremony(), target, cam)
    c = advance(c, CONFIG.CEREMONY_APPROACH_TIMEOUT_S - 0.1)
    expect(c.phase).toBe('approach')
    c = advance(c, 0.2)
    expect(c.phase).toBe('return')
    expect(c.savedCamera).toEqual(cam)
    expect(timeScale(c)).toBeCloseTo(CONFIG.CEREMONY_SLOW_SCALE, 1)
    c = advance(c, CONFIG.CEREMONY_EASE_OUT_S + 0.05)
    expect(c.phase).toBe('idle')
  })

  it('stays in approach through a normal 1.95 s approach', () => {
    const c = advance(startCeremony(createCeremony(), target, cam), 1.95, 0.05)
    expect(c.phase).toBe('approach')
  })
})
