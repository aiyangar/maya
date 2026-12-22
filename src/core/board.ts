import { CONFIG } from './config'
import { Cell } from './types'
import type { Board, HitResult } from './types'

export function createBoard(size: number): Board {
  const n = size * size
  return {
    size,
    kind: new Uint8Array(n),
    hits: new Uint8Array(n),
    revealed: new Uint8Array(n),
  }
}

export function idx(board: Board, x: number, y: number): number {
  return y * board.size + x
}

export function inBounds(board: Board, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < board.size && y < board.size
}

export function isOpen(board: Board, x: number, y: number): boolean {
  return board.kind[idx(board, x, y)] === Cell.Empty
}

export function applyHit(board: Board, x: number, y: number, quarters: number): HitResult {
  const i = idx(board, x, y)
  const colourBefore = board.kind[i]
  if (colourBefore === Cell.Empty) throw new Error(`applyHit on empty cell (${x}, ${y})`)

  const firstReveal = board.revealed[i] === 0
  board.revealed[i] = 1

  if (colourBefore === Cell.White) {
    return { outcome: 'white', colourBefore, colourAfter: colourBefore, firstReveal }
  }
  if (colourBefore === Cell.Golden && firstReveal) {
    return { outcome: 'goldenRevealed', colourBefore, colourAfter: colourBefore, firstReveal }
  }
  if (colourBefore === Cell.Silver && firstReveal) {
    return { outcome: 'silverRevealed', colourBefore, colourAfter: colourBefore, firstReveal }
  }
  if (quarters === 0) return { outcome: 'hit', colourBefore, colourAfter: colourBefore, firstReveal }
  if (colourBefore === Cell.Silver || colourBefore === Cell.Golden) {
    board.kind[i] = Cell.Empty
    board.hits[i] = 0
    return {
      outcome: colourBefore === Cell.Golden ? 'golden' : 'silver',
      colourBefore,
      colourAfter: Cell.Empty,
      firstReveal,
    }
  }

  if (firstReveal) return { outcome: 'hit', colourBefore, colourAfter: colourBefore, firstReveal }

  const total = board.hits[i] + quarters
  const colourAfter = colourBefore - Math.floor(total / CONFIG.QUARTERS_PER_STAGE)
  if (colourAfter < Cell.Red) {
    board.kind[i] = Cell.Empty
    board.hits[i] = 0
    return { outcome: 'break', colourBefore, colourAfter: Cell.Empty, firstReveal }
  }
  board.hits[i] = total % CONFIG.QUARTERS_PER_STAGE
  if (colourAfter === colourBefore) return { outcome: 'hit', colourBefore, colourAfter, firstReveal }
  board.kind[i] = colourAfter
  return { outcome: 'drop', colourBefore, colourAfter, firstReveal }
}

export function quartersToBreak(board: Board, i: number): number {
  return board.kind[i] * CONFIG.QUARTERS_PER_STAGE - board.hits[i]
}

export function destroyCell(board: Board, x: number, y: number): void {
  const i = idx(board, x, y)
  board.kind[i] = Cell.Empty
  board.hits[i] = 0
}

function revealWithin(board: Board, x: number, y: number, radius: number, kind?: number): number[] {
  const revealedNow: number[] = []
  const r2 = radius * radius
  const reach = Math.floor(radius)
  const x0 = Math.max(0, x - reach)
  const x1 = Math.min(board.size - 1, x + reach)
  const y0 = Math.max(0, y - reach)
  const y1 = Math.min(board.size - 1, y + reach)
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const dx = cx - x
      const dy = cy - y
      if (dx * dx + dy * dy > r2) continue
      const i = idx(board, cx, cy)
      const k = board.kind[i]
      if (k === Cell.Empty || board.revealed[i] === 1 || (kind !== undefined && k !== kind)) continue
      board.revealed[i] = 1
      revealedNow.push(i)
    }
  }
  return revealedNow
}

export function revealSilverNear(board: Board, x: number, y: number, radius: number): number[] {
  return revealWithin(board, x, y, radius, Cell.Silver)
}

export function revealRadius(board: Board, x: number, y: number, radius: number): number[] {
  return revealWithin(board, x, y, radius)
}
