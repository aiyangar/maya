import { describe, expect, it } from 'vitest'
import { edgeIndicator } from '../../src/render/indicator'
import type { Camera } from '../../src/render/camera'

const cam: Camera = { cx: 50, cy: 50, zoom: 10, mode: 'manual' }

describe('edgeIndicator', () => {
  it('returns null when the target is on screen', () => {
    expect(edgeIndicator({ x: 52, y: 48 }, cam, 800, 600, 24)).toBeNull()
  })

  it('clamps to the right edge when the target is far right', () => {
    const r = edgeIndicator({ x: 500, y: 50 }, cam, 800, 600, 24)!
    expect(r.x).toBeCloseTo(800 - 24)
    expect(r.y).toBeCloseTo(300)
    expect(r.angle).toBeCloseTo(0)
  })

  it('clamps to the corner region when the target is far up-left', () => {
    const r = edgeIndicator({ x: -1000, y: -1000 }, cam, 800, 600, 24)!
    expect(r.x).toBeGreaterThanOrEqual(24)
    expect(r.y).toBeGreaterThanOrEqual(24)
    expect(Math.abs(r.angle - (-3 * Math.PI) / 4)).toBeLessThan(0.1)
  })
})
