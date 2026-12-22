import { describe, expect, it } from 'vitest'
import {
  applyHit,
  createBoard,
  destroyCell,
  hitsToDrop,
  idx,
  inBounds,
  isOpen,
  revealSilverNear,
} from '../../src/core/board'
import { Cell } from '../../src/core/types'

function boardWith(kind: number, x = 5, y = 5) {
  const board = createBoard(30)
  board.kind[idx(board, x, y)] = kind
  return board
}

describe('board basics', () => {
  it('creates an empty board and checks bounds and openness', () => {
    const board = createBoard(10)
    expect(board.kind.length).toBe(100)
    expect(idx(board, 3, 2)).toBe(23)
    expect(inBounds(board, 0, 0)).toBe(true)
    expect(inBounds(board, 9, 9)).toBe(true)
    expect(inBounds(board, -1, 0)).toBe(false)
    expect(inBounds(board, 0, 10)).toBe(false)
    expect(isOpen(board, 3, 3)).toBe(true)
    board.kind[idx(board, 3, 3)] = Cell.Red
    expect(isOpen(board, 3, 3)).toBe(false)
  })

  it('destroyCell empties the cell and clears hits', () => {
    const board = boardWith(Cell.Blue)
    board.hits[idx(board, 5, 5)] = 4
    destroyCell(board, 5, 5)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
    expect(board.hits[idx(board, 5, 5)]).toBe(0)
  })
})

describe('hit rules', () => {
  it('hitsToDrop is n+1', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(hitsToDrop)).toEqual([2, 3, 4, 5, 6, 7, 8])
  })

  it('a violet cell takes 35 hits: 6 drops then a break', () => {
    const board = boardWith(Cell.Violet)
    const outcomes: string[] = []
    let calls = 0
    while (board.kind[idx(board, 5, 5)] !== Cell.Empty) {
      outcomes.push(applyHit(board, 5, 5, 1).outcome)
      calls++
    }
    expect(calls).toBe(35)
    expect(outcomes[outcomes.length - 1]).toBe('break')
    expect(outcomes.filter((o) => o === 'drop')).toHaveLength(6)
  })

  it('a red cell breaks on the second hit, the first one revealing it', () => {
    const board = boardWith(Cell.Red)
    const first = applyHit(board, 5, 5, 1)
    expect(first.outcome).toBe('hit')
    expect(first.firstReveal).toBe(true)
    expect(applyHit(board, 5, 5, 1).outcome).toBe('break')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('a green cell drops to yellow after 5 hits and resets hits', () => {
    const board = boardWith(Cell.Green)
    for (let i = 0; i < 4; i++) {
      expect(applyHit(board, 5, 5, 1).outcome).toBe('hit')
    }
    expect(board.hits[idx(board, 5, 5)]).toBe(4)
    const last = applyHit(board, 5, 5, 1)
    expect(last.outcome).toBe('drop')
    expect(last.colourBefore).toBe(Cell.Green)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Yellow)
    expect(board.hits[idx(board, 5, 5)]).toBe(0)
  })

  it('first hit reveals the cell, later hits do not', () => {
    const board = boardWith(Cell.Blue)
    expect(board.revealed[idx(board, 5, 5)]).toBe(0)
    const first = applyHit(board, 5, 5, 1)
    expect(first.firstReveal).toBe(true)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    expect(applyHit(board, 5, 5, 1).firstReveal).toBe(false)
  })

  it('white never changes and is revealed', () => {
    const board = boardWith(Cell.White)
    for (let i = 0; i < 1000; i++) {
      const r = applyHit(board, 5, 5, 1)
      expect(r.outcome).toBe('white')
      expect(r.colourBefore).toBe(Cell.White)
    }
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.White)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
  })

  it('hidden silver is revealed by the first hit and destroyed by the second', () => {
    const board = boardWith(Cell.Silver)
    const first = applyHit(board, 5, 5, 1)
    expect(first.outcome).toBe('silverRevealed')
    expect(first.firstReveal).toBe(true)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Silver)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    const second = applyHit(board, 5, 5, 1)
    expect(second.outcome).toBe('silver')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('already revealed silver is destroyed in one hit', () => {
    const board = boardWith(Cell.Silver)
    board.revealed[idx(board, 5, 5)] = 1
    const r = applyHit(board, 5, 5, 1)
    expect(r.outcome).toBe('silver')
    expect(r.colourBefore).toBe(Cell.Silver)
    expect(r.firstReveal).toBe(false)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
  })

  it('golden takes a reveal hit, then breaks on the second', () => {
    const board = boardWith(Cell.Golden)
    const first = applyHit(board, 5, 5, 1)
    expect(first.outcome).toBe('goldenRevealed')
    expect(first.firstReveal).toBe(true)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Golden)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    const second = applyHit(board, 5, 5, 1)
    expect(second.outcome).toBe('golden')
    expect(second.colourBefore).toBe(Cell.Golden)
    expect(second.firstReveal).toBe(false)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('damage 3 drops an orange cell to red in one call', () => {
    const board = boardWith(Cell.Orange)
    const r = applyHit(board, 5, 5, 3)
    expect(r.outcome).toBe('drop')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Red)
    expect(board.hits[idx(board, 5, 5)]).toBe(0)
  })

  it('excess damage does not carry over to the next colour', () => {
    const board = boardWith(Cell.Yellow)
    applyHit(board, 5, 5, 100)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Orange)
    expect(board.hits[idx(board, 5, 5)]).toBe(0)
  })

  it('a red cell breaks when the damage covers both hits', () => {
    const board = boardWith(Cell.Red)
    expect(applyHit(board, 5, 5, 2).outcome).toBe('break')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('throws when hitting an empty cell', () => {
    const board = createBoard(10)
    expect(() => applyHit(board, 1, 1, 1)).toThrow()
  })
})

describe('revealSilverNear', () => {
  it('reveals silver within the radius only, and only once', () => {
    const board = createBoard(40)
    const near = idx(board, 30, 20)
    const far = idx(board, 30, 21)
    board.kind[near] = Cell.Silver
    board.kind[far] = Cell.Silver
    board.kind[idx(board, 21, 20)] = Cell.Red
    const first = revealSilverNear(board, 20, 20, 10)
    expect(first).toEqual([near])
    expect(board.revealed[near]).toBe(1)
    expect(board.revealed[far]).toBe(0)
    expect(revealSilverNear(board, 20, 20, 10)).toEqual([])
  })

  it('handles radii that cross board edges', () => {
    const board = createBoard(20)
    board.kind[idx(board, 0, 0)] = Cell.Silver
    expect(revealSilverNear(board, 2, 2, 10)).toEqual([0])
  })
})
