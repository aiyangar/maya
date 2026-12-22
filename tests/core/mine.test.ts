import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { generateLevel } from '../../src/core/level'
import { detonateMine, placeGolden } from '../../src/core/mine'
import { createRng } from '../../src/core/rng'
import { Cell } from '../../src/core/types'
import type { Board } from '../../src/core/types'

const N: number = CONFIG.BOARD_SIZE

function filledBoard(kind: number = Cell.Red): Board {
  const board = createBoard(N)
  board.kind.fill(kind)
  return board
}

function isBreakable(kind: number): boolean {
  return (kind >= Cell.Red && kind <= Cell.Violet) || kind === Cell.Silver
}

function cheb(board: Board, i: number, x: number, y: number): number {
  return Math.max(Math.abs((i % board.size) - x), Math.abs(Math.floor(i / board.size) - y))
}

describe('detonateMine', () => {
  it('destroys exactly the 3x3 on a plain area', () => {
    const board = filledBoard()
    const result = detonateMine(board, 40, 40, createRng(1))
    const expected: number[] = []
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) expected.push(idx(board, 40 + dx, 40 + dy))
    expect([...result.destroyed].sort((a, b) => a - b)).toEqual(expected.sort((a, b) => a - b))
    for (const i of result.destroyed) expect(board.kind[i]).toBe(Cell.Empty)
    expect(result.revealedWhite).toEqual([])
    expect(result.silverDestroyed).toBe(0)
  })

  it.each([
    [0, 0],
    [50, 0],
    [N - 1, N - 1],
  ])('destroys exactly 9 distinct non-white cells when centred on (%i, %i)', (x, y) => {
    const board = generateLevel(3, createRng(7))
    const result = detonateMine(board, x, y, createRng(2))
    expect(result.destroyed).toHaveLength(9)
    expect(new Set(result.destroyed).size).toBe(9)
    for (const i of result.destroyed) expect(board.kind[i]).toBe(Cell.Empty)
    let empties = 0
    for (let i = 0; i < board.kind.length; i++) if (board.kind[i] === Cell.Empty) empties++
    expect(empties).toBe(9)
  })

  it('reveals white cells in the area and replaces them with the nearest breakable cells', () => {
    const board = filledBoard()
    const whites = [idx(board, 49, 49), idx(board, 51, 50), idx(board, 50, 51)]
    for (const i of whites) board.kind[i] = Cell.White
    const result = detonateMine(board, 50, 50, createRng(3))

    expect([...result.revealedWhite].sort((a, b) => a - b)).toEqual([...whites].sort((a, b) => a - b))
    for (const i of whites) {
      expect(board.kind[i]).toBe(Cell.White)
      expect(board.revealed[i]).toBe(1)
    }
    expect(result.destroyed).toHaveLength(9)
    expect(new Set(result.destroyed).size).toBe(9)
    for (const i of result.destroyed) expect(whites).not.toContain(i)

    const replacements = result.destroyed.filter((i) => cheb(board, i, 50, 50) > 1)
    expect(replacements).toHaveLength(3)
    const chosen = new Set(result.destroyed)
    const maxChosen = Math.max(...replacements.map((i) => cheb(board, i, 50, 50)))
    for (let i = 0; i < board.kind.length; i++) {
      if (chosen.has(i) || !isBreakable(board.kind[i])) continue
      expect(cheb(board, i, 50, 50)).toBeGreaterThanOrEqual(maxChosen)
    }
  })

  it('counts destroyed silver cells', () => {
    const board = filledBoard()
    board.kind[idx(board, 40, 40)] = Cell.Silver
    board.kind[idx(board, 41, 41)] = Cell.Silver
    const result = detonateMine(board, 40, 40, createRng(4))
    expect(result.silverDestroyed).toBe(2)
    expect(result.destroyedKinds).toHaveLength(result.destroyed.length)
    expect(result.destroyedKinds.filter((k) => k === Cell.Silver)).toHaveLength(2)
  })

  it('throws when centred out of bounds', () => {
    const board = filledBoard()
    expect(() => detonateMine(board, -1, 5, createRng(1))).toThrow()
    expect(() => detonateMine(board, 5, N, createRng(1))).toThrow()
  })
})

describe('placeGolden', () => {
  it('places exactly one golden on a breakable colour cell outside the crater', () => {
    const board = generateLevel(5, createRng(11))
    const rng = createRng(12)
    const result = detonateMine(board, 30, 30, rng)
    const before = board.kind.slice()
    const i = placeGolden(board, rng, new Set(result.destroyed))

    let goldens = 0
    for (let k = 0; k < board.kind.length; k++) if (board.kind[k] === Cell.Golden) goldens++
    expect(goldens).toBe(1)
    expect(board.kind[i]).toBe(Cell.Golden)
    expect(board.hits[i]).toBe(0)
    expect(board.revealed[i]).toBe(0)
    expect(before[i]).toBeGreaterThanOrEqual(Cell.Red)
    expect(before[i]).toBeLessThanOrEqual(Cell.Violet)
    expect(result.destroyed).not.toContain(i)
  })

  it('throws when no candidate exists', () => {
    const board = filledBoard(Cell.White)
    expect(() => placeGolden(board, createRng(1), new Set())).toThrow()
  })
})
