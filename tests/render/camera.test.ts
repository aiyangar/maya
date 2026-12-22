import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { Cell } from '../../src/core/types'
import { fitBounds, followStep, openBounds, panBy, screenToCell, zoomAt } from '../../src/render/camera'
import type { Camera } from '../../src/render/camera'

const auto = (cx: number, cy: number, zoom: number): Camera => ({ cx, cy, zoom, mode: 'auto' })

function boardWithCrater() {
  const board = createBoard(100)
  board.kind.fill(Cell.Red)
  for (let y = 49; y <= 51; y++) for (let x = 49; x <= 51; x++) board.kind[idx(board, x, y)] = Cell.Empty
  return board
}

describe('openBounds', () => {
  it('is null when no cell is empty', () => {
    const board = createBoard(100)
    board.kind.fill(Cell.Red)
    expect(openBounds(board)).toBeNull()
  })

  it('returns inclusive bounds of the crater', () => {
    expect(openBounds(boardWithCrater())).toEqual({ minX: 49, minY: 49, maxX: 51, maxY: 51 })
  })
})

describe('fitBounds', () => {
  it('frames a 3x3 crater with margin', () => {
    const f = fitBounds({ minX: 49, minY: 49, maxX: 51, maxY: 51 }, 800, 800, 4)
    expect(f.cx).toBeCloseTo(50.5, 9)
    expect(f.cy).toBeCloseTo(50.5, 9)
    expect(f.zoom).toBeCloseTo(800 / 11, 9)
  })

  it('uses the tighter axis for zoom', () => {
    const f = fitBounds({ minX: 40, minY: 49, maxX: 59, maxY: 51 }, 1000, 500, 0)
    expect(f.zoom).toBeCloseTo(50, 9)
  })
})

describe('zoomAt', () => {
  it('keeps the world point under the cursor fixed and goes manual', () => {
    const cam = auto(50.5, 50.5, 20)
    const before = screenToCell(cam, 123, 640, 800, 800)
    const next = zoomAt(cam, 123, 640, 1.7, 800, 800)
    const after = screenToCell(next, 123, 640, 800, 800)
    expect(after.x).toBeCloseTo(before.x, 6)
    expect(after.y).toBeCloseTo(before.y, 6)
    expect(next.mode).toBe('manual')
    expect(next.zoom).toBeCloseTo(34, 9)
  })

  it('clamps zoom to [fit whole board, 60]', () => {
    expect(zoomAt(auto(50, 50, 20), 400, 400, 1000, 800, 600).zoom).toBe(60)
    expect(zoomAt(auto(50, 50, 20), 400, 300, 0.0001, 800, 600).zoom).toBeCloseTo(6, 9)
  })
})

describe('panBy', () => {
  it('moves by screen pixels over zoom and goes manual', () => {
    const next = panBy(auto(50, 50, 10), 30, -20)
    expect(next.cx).toBeCloseTo(47, 9)
    expect(next.cy).toBeCloseTo(52, 9)
    expect(next.mode).toBe('manual')
  })
})

describe('followStep', () => {
  it('converges to the target within 3 seconds', () => {
    let cam = auto(50.5, 50.5, 70)
    const target = { cx: 60, cy: 40, zoom: 8 }
    for (let i = 0; i < 180; i++) cam = followStep(cam, target, 1 / 60)
    expect(cam.cx).toBeCloseTo(60, 1)
    expect(cam.cy).toBeCloseTo(40, 1)
    expect(cam.zoom).toBeCloseTo(8, 1)
    expect(cam.mode).toBe('auto')
  })

  it('is a no-op in manual mode', () => {
    const cam: Camera = { cx: 1, cy: 2, zoom: 3, mode: 'manual' }
    expect(followStep(cam, { cx: 9, cy: 9, zoom: 9 }, 0.5)).toEqual(cam)
  })
})
