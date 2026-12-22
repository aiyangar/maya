import { describe, expect, it } from 'vitest'
import {
  applyHit,
  createBoard,
  destroyCell,
  idx,
  inBounds,
  isOpen,
  revealRadius,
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
  it('a violet cell takes 8 hits: reveal, 6 drops one colour each, then a break', () => {
    const board = boardWith(Cell.Violet)
    const outcomes: string[] = []
    const colours: number[] = []
    while (board.kind[idx(board, 5, 5)] !== Cell.Empty) {
      const r = applyHit(board, 5, 5, 4)
      outcomes.push(r.outcome)
      colours.push(r.colourBefore)
    }
    expect(outcomes).toEqual(['hit', 'drop', 'drop', 'drop', 'drop', 'drop', 'drop', 'break'])
    expect(colours).toEqual([7, 7, 6, 5, 4, 3, 2, 1])
  })

  it('a red cell breaks on the second hit, the first one revealing it', () => {
    const board = boardWith(Cell.Red)
    const first = applyHit(board, 5, 5, 4)
    expect(first.outcome).toBe('hit')
    expect(first.firstReveal).toBe(true)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Red)
    expect(applyHit(board, 5, 5, 4).outcome).toBe('break')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('a green cell: reveal, then yellow, orange, red, break — 5 hits', () => {
    const board = boardWith(Cell.Green)
    const i = idx(board, 5, 5)
    expect(applyHit(board, 5, 5, 4).outcome).toBe('hit')
    expect(board.kind[i]).toBe(Cell.Green)
    const after: number[] = []
    for (let k = 0; k < 3; k++) {
      expect(applyHit(board, 5, 5, 4).outcome).toBe('drop')
      after.push(board.kind[i])
    }
    expect(after).toEqual([Cell.Yellow, Cell.Orange, Cell.Red])
    expect(applyHit(board, 5, 5, 4).outcome).toBe('break')
    expect(board.kind[i]).toBe(Cell.Empty)
  })

  it('first hit reveals the cell, later hits do not', () => {
    const board = boardWith(Cell.Blue)
    expect(board.revealed[idx(board, 5, 5)]).toBe(0)
    const first = applyHit(board, 5, 5, 4)
    expect(first.firstReveal).toBe(true)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    expect(applyHit(board, 5, 5, 4).firstReveal).toBe(false)
  })

  it('white never changes and is revealed', () => {
    const board = boardWith(Cell.White)
    for (let i = 0; i < 1000; i++) {
      const r = applyHit(board, 5, 5, 4)
      expect(r.outcome).toBe('white')
      expect(r.colourBefore).toBe(Cell.White)
    }
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.White)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
  })

  it('hidden silver is revealed by the first hit and destroyed by the second', () => {
    const board = boardWith(Cell.Silver)
    const first = applyHit(board, 5, 5, 4)
    expect(first.outcome).toBe('silverRevealed')
    expect(first.firstReveal).toBe(true)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Silver)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    const second = applyHit(board, 5, 5, 4)
    expect(second.outcome).toBe('silver')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('already revealed silver is destroyed in one hit', () => {
    const board = boardWith(Cell.Silver)
    board.revealed[idx(board, 5, 5)] = 1
    const r = applyHit(board, 5, 5, 4)
    expect(r.outcome).toBe('silver')
    expect(r.colourBefore).toBe(Cell.Silver)
    expect(r.firstReveal).toBe(false)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
  })

  it('golden takes a reveal hit, then breaks on the second', () => {
    const board = boardWith(Cell.Golden)
    const first = applyHit(board, 5, 5, 4)
    expect(first.outcome).toBe('goldenRevealed')
    expect(first.firstReveal).toBe(true)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Golden)
    expect(board.revealed[idx(board, 5, 5)]).toBe(1)
    const second = applyHit(board, 5, 5, 4)
    expect(second.outcome).toBe('golden')
    expect(second.colourBefore).toBe(Cell.Golden)
    expect(second.firstReveal).toBe(false)
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('the reveal hit only reveals, whatever the damage', () => {
    const board = boardWith(Cell.Orange)
    const r = applyHit(board, 5, 5, 12)
    expect(r.outcome).toBe('hit')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Orange)
  })

  it('8 quarters on a revealed violet drops two colours', () => {
    const board = boardWith(Cell.Violet)
    board.revealed[idx(board, 5, 5)] = 1
    expect(applyHit(board, 5, 5, 8).outcome).toBe('drop')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Blue)
  })

  it('quarters covering every stage break a revealed cell', () => {
    const board = boardWith(Cell.Yellow)
    board.revealed[idx(board, 5, 5)] = 1
    expect(applyHit(board, 5, 5, 12).outcome).toBe('break')
    expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Empty)
  })

  it('reports the colour after a multi-colour drop', () => {
    const board = boardWith(Cell.Violet)
    board.revealed[idx(board, 5, 5)] = 1
    const r = applyHit(board, 5, 5, 12)
    expect(r.outcome).toBe('drop')
    expect(r.colourAfter).toBe(Cell.Green)
  })

  it('reports colourAfter Empty on break and unchanged on reveal', () => {
    const broken = boardWith(Cell.Yellow)
    broken.revealed[idx(broken, 5, 5)] = 1
    expect(applyHit(broken, 5, 5, 12).colourAfter).toBe(Cell.Empty)
    const revealed = boardWith(Cell.Orange)
    expect(applyHit(revealed, 5, 5, 12).colourAfter).toBe(Cell.Orange)
  })

  it('throws when hitting an empty cell', () => {
    const board = createBoard(10)
    expect(() => applyHit(board, 1, 1, 1)).toThrow()
  })
})

describe('quarter damage', () => {
  it('7-quarter hits on a revealed violet drop 1, 2, 2 colours then break, carrying leftover quarters', () => {
    const board = boardWith(Cell.Violet)
    const i = idx(board, 5, 5)
    board.revealed[i] = 1
    const steps: [string, number, number][] = []
    while (board.kind[i] !== Cell.Empty) {
      const r = applyHit(board, 5, 5, 7)
      steps.push([r.outcome, r.colourAfter, board.hits[i]])
    }
    expect(steps).toEqual([
      ['drop', Cell.Indigo, 3],
      ['drop', Cell.Green, 2],
      ['drop', Cell.Orange, 1],
      ['break', Cell.Empty, 0],
    ])
  })

  it('a partial hit peels no colour and stores its quarters', () => {
    const board = boardWith(Cell.Red)
    const i = idx(board, 5, 5)
    board.revealed[i] = 1
    const r = applyHit(board, 5, 5, 3)
    expect(r).toEqual({ outcome: 'hit', colourBefore: Cell.Red, colourAfter: Cell.Red, firstReveal: false })
    expect(board.kind[i]).toBe(Cell.Red)
    expect(board.hits[i]).toBe(3)
    expect(applyHit(board, 5, 5, 1).outcome).toBe('break')
    expect(board.hits[i]).toBe(0)
  })

  it('the reveal hit deals no damage whatever the quarters', () => {
    for (const q of [1, 3, 4, 7, 16]) {
      const board = boardWith(Cell.Yellow)
      const r = applyHit(board, 5, 5, q)
      expect(r).toEqual({ outcome: 'hit', colourBefore: Cell.Yellow, colourAfter: Cell.Yellow, firstReveal: true })
      expect(board.kind[idx(board, 5, 5)]).toBe(Cell.Yellow)
      expect(board.hits[idx(board, 5, 5)]).toBe(0)
    }
  })

  it('a revealed silver or golden breaks on a single quarter', () => {
    for (const kind of [Cell.Silver, Cell.Golden]) {
      const board = boardWith(kind)
      board.revealed[idx(board, 5, 5)] = 1
      expect(applyHit(board, 5, 5, 1).colourAfter).toBe(Cell.Empty)
    }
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

describe('revealRadius', () => {
  it('reveals every hidden non-empty cell up to exactly the radius and nothing beyond', () => {
    const board = createBoard(40)
    const kinds = [Cell.Red, Cell.White, Cell.Silver, Cell.Golden, Cell.Violet]
    const onEdge = idx(board, 23, 24)
    const beyond = idx(board, 25, 21)
    const inside = [idx(board, 20, 20), idx(board, 21, 21), onEdge, idx(board, 15, 20), idx(board, 20, 25)]
    inside.forEach((i, k) => (board.kind[i] = kinds[k]))
    board.kind[beyond] = Cell.Blue
    const revealed = revealRadius(board, 20, 20, 5)
    expect([...revealed].sort((a, b) => a - b)).toEqual([...inside].sort((a, b) => a - b))
    for (const i of inside) expect(board.revealed[i]).toBe(1)
    expect(board.revealed[beyond]).toBe(0)
    expect(board.revealed[idx(board, 22, 22)]).toBe(0)
    expect(board.kind[onEdge]).toBe(Cell.Silver)
  })

  it('honours fractional radii and returns only newly revealed cells', () => {
    const board = createBoard(40)
    const near = idx(board, 26, 21)
    const far = idx(board, 26, 22)
    board.kind[near] = Cell.Red
    board.kind[far] = Cell.Red
    expect(revealRadius(board, 20, 20, 6.25)).toEqual([near])
    expect(board.revealed[far]).toBe(0)
    expect(revealRadius(board, 20, 20, 6.25)).toEqual([])
  })

  it('handles radii that cross board edges', () => {
    const board = createBoard(20)
    board.kind[idx(board, 0, 0)] = Cell.Orange
    board.kind[idx(board, 19, 19)] = Cell.Orange
    expect(revealRadius(board, 1, 1, 10)).toEqual([0])
  })
})
