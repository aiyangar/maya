import { describe, expect, it } from 'vitest'
import { numeralThumbPixels } from '../../src/render/numeralThumb'

const lit = (px: Uint8Array) => px.reduce((n, v) => n + (v ? 1 : 0), 0)

describe('numeralThumbPixels', () => {
  it('returns px * px cells', () => {
    expect(numeralThumbPixels(3, 24)).toHaveLength(24 * 24)
    expect(numeralThumbPixels(3, 10)).toHaveLength(100)
  })

  it('draws the level 0 shell', () => {
    expect(lit(numeralThumbPixels(0, 24))).toBeGreaterThan(0)
  })

  it('lights fewer pixels for level 1 than for level 19', () => {
    expect(lit(numeralThumbPixels(1, 24))).toBeLessThan(lit(numeralThumbPixels(19, 24)))
  })

  it('keeps thin glyph parts when downsampling', () => {
    for (let level = 0; level <= 20; level++) {
      expect(lit(numeralThumbPixels(level, 8))).toBeGreaterThan(0)
    }
  })

  it('is deterministic', () => {
    expect(numeralThumbPixels(13, 24)).toEqual(numeralThumbPixels(13, 24))
  })
})
