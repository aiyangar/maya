import { idx, inBounds } from './board'
import { Cell } from './types'
import type { Board } from './types'

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

function whitePiece(board: Board, start: number): { cells: number[]; complete: boolean } {
  const seen = new Set<number>([start])
  const stack = [start]
  let complete = true
  while (stack.length > 0) {
    const i = stack.pop() as number
    const cx = i % board.size
    const cy = Math.floor(i / board.size)
    let perimeter = false
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = cx + dx
      const ny = cy + dy
      if (!inBounds(board, nx, ny) || board.kind[idx(board, nx, ny)] !== Cell.White) {
        perimeter = true
        continue
      }
      const n = idx(board, nx, ny)
      if (!seen.has(n)) {
        seen.add(n)
        stack.push(n)
      }
    }
    if (perimeter && board.revealed[i] === 0) complete = false
  }
  return { cells: [...seen], complete }
}

function revealAll(board: Board, cells: number[]): number[] {
  const revealedNow: number[] = []
  for (const i of cells) {
    if (board.revealed[i] === 0) {
      board.revealed[i] = 1
      revealedNow.push(i)
    }
  }
  return revealedNow
}

export function revealCompletedGlyph(board: Board, x: number, y: number): number[] {
  if (!inBounds(board, x, y) || board.kind[idx(board, x, y)] !== Cell.White) return []
  const piece = whitePiece(board, idx(board, x, y))
  return piece.complete ? revealAll(board, piece.cells) : []
}

// Cells in `fresh` were revealed just now, so a piece they complete counts them as part of its reveal.
export function revealCompletedGlyphs(board: Board, fresh: readonly number[]): number[][] {
  const freshSet = new Set(fresh)
  const visited = new Set<number>()
  const completed: number[][] = []
  for (const start of fresh) {
    if (board.kind[start] !== Cell.White || visited.has(start)) continue
    const piece = whitePiece(board, start)
    for (const i of piece.cells) visited.add(i)
    if (!piece.complete) continue
    const cells = piece.cells.filter((i) => freshSet.has(i))
    completed.push([...cells, ...revealAll(board, piece.cells)])
  }
  return completed
}
