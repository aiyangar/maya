import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { revealCompletedGlyph, revealCompletedGlyphs } from '../../src/core/glyph'
import { numeralMask } from '../../src/core/numerals'
import { Cell } from '../../src/core/types'
import type { Board } from '../../src/core/types'

function paint(board: Board, x0: number, y0: number, w: number, h: number, kind: number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) board.kind[idx(board, x, y)] = kind
}

function isPerimeter(board: Board, x: number, y: number): boolean {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx
    const ny = y + dy
    if (nx < 0 || ny < 0 || nx >= board.size || ny >= board.size) return true
    if (board.kind[idx(board, nx, ny)] !== Cell.White) return true
  }
  return false
}

function revealPerimeter(board: Board, x0: number, y0: number, w: number, h: number, skip?: number) {
  const interior: number[] = []
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = idx(board, x, y)
      if (!isPerimeter(board, x, y)) interior.push(i)
      else if (i !== skip) board.revealed[i] = 1
    }
  }
  return interior
}

describe('revealCompletedGlyph', () => {
  it('reveals nothing while one perimeter cell is missing, then the whole bar on the last', () => {
    const b = createBoard(20)
    paint(b, 3, 3, 4, 3, Cell.Red)
    paint(b, 4, 4, 4, 3, Cell.White)
    const last = idx(b, 7, 6)
    const interior = revealPerimeter(b, 4, 4, 4, 3, last)
    expect(interior.length).toBe(2)
    expect(revealCompletedGlyph(b, 4, 4)).toEqual([])
    expect(interior.some((i) => b.revealed[i] === 1)).toBe(false)
    b.revealed[last] = 1
    expect(revealCompletedGlyph(b, 7, 6).sort((a, c) => a - c)).toEqual([...interior].sort((a, c) => a - c))
    for (let y = 4; y < 7; y++) for (let x = 4; x < 8; x++) expect(b.revealed[idx(b, x, y)]).toBe(1)
  })

  it('treats the 3x3 centre as the only interior cell', () => {
    const b = createBoard(20)
    paint(b, 5, 5, 3, 3, Cell.White)
    const centre = idx(b, 6, 6)
    const interior = revealPerimeter(b, 5, 5, 3, 3, idx(b, 5, 5))
    expect(interior).toEqual([centre])
    expect(revealCompletedGlyph(b, 6, 6)).toEqual([])
    b.revealed[idx(b, 5, 5)] = 1
    expect(revealCompletedGlyph(b, 5, 5)).toEqual([centre])
    expect(b.revealed[centre]).toBe(1)
  })

  it('counts off-board neighbours as non-white so edge cells are perimeter', () => {
    const b = createBoard(10)
    paint(b, 0, 0, 3, 3, Cell.White)
    const centre = idx(b, 1, 1)
    const interior = revealPerimeter(b, 0, 0, 3, 3)
    expect(interior).toEqual([centre])
    expect(revealCompletedGlyph(b, 0, 0)).toEqual([centre])
  })

  it('does not reveal a separate piece', () => {
    const b = createBoard(20)
    paint(b, 2, 2, 3, 3, Cell.White)
    paint(b, 10, 10, 3, 3, Cell.White)
    revealPerimeter(b, 2, 2, 3, 3)
    revealCompletedGlyph(b, 2, 2)
    expect(b.revealed[idx(b, 11, 11)]).toBe(0)
    expect(revealCompletedGlyph(b, 10, 10)).toEqual([])
  })

  it('returns an empty array on an already fully revealed piece and on non-white cells', () => {
    const b = createBoard(20)
    paint(b, 2, 2, 3, 3, Cell.White)
    revealPerimeter(b, 2, 2, 3, 3)
    expect(revealCompletedGlyph(b, 2, 2)).toHaveLength(1)
    expect(revealCompletedGlyph(b, 2, 2)).toEqual([])
    expect(revealCompletedGlyph(b, 15, 15)).toEqual([])
  })

  it('finds interior cells in a real numeral bar', () => {
    const size = 100
    const b = createBoard(size)
    const mask = numeralMask(5, size)
    for (let i = 0; i < mask.length; i++) if (mask[i]) b.kind[i] = Cell.White
    let interior = 0
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (b.kind[idx(b, x, y)] === Cell.White && !isPerimeter(b, x, y)) interior++
      }
    }
    expect(interior).toBeGreaterThan(0)
  })
})

describe('revealCompletedGlyphs', () => {
  it('reports a piece whose cells were all just revealed together, once', () => {
    const b = createBoard(20)
    paint(b, 5, 5, 3, 3, Cell.White)
    const piece: number[] = []
    for (let y = 5; y < 8; y++) for (let x = 5; x < 8; x++) piece.push(idx(b, x, y))
    for (const i of piece) b.revealed[i] = 1
    const groups = revealCompletedGlyphs(b, piece)
    expect(groups).toHaveLength(1)
    expect([...groups[0]].sort((a, c) => a - c)).toEqual(piece)
  })

  it('completes a piece whose last perimeter cell was just revealed, revealing its interior', () => {
    const b = createBoard(20)
    paint(b, 5, 5, 3, 3, Cell.White)
    const last = idx(b, 5, 5)
    revealPerimeter(b, 5, 5, 3, 3, last)
    b.revealed[last] = 1
    const groups = revealCompletedGlyphs(b, [last])
    expect(groups).toHaveLength(1)
    expect([...groups[0]].sort((a, c) => a - c)).toEqual([last, idx(b, 6, 6)])
    expect(b.revealed[idx(b, 6, 6)]).toBe(1)
  })

  it('ignores incomplete pieces and non-white cells', () => {
    const b = createBoard(20)
    paint(b, 5, 5, 3, 3, Cell.White)
    b.kind[idx(b, 1, 1)] = Cell.Red
    b.revealed[idx(b, 5, 5)] = 1
    b.revealed[idx(b, 1, 1)] = 1
    expect(revealCompletedGlyphs(b, [idx(b, 5, 5), idx(b, 1, 1)])).toEqual([])
    expect(b.revealed[idx(b, 6, 6)]).toBe(0)
  })
})
