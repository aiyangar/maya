import { idx, inBounds } from './board'
import { Cell } from './types'
import type { Board } from './types'

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export function revealCompletedGlyph(board: Board, x: number, y: number): number[] {
  if (!inBounds(board, x, y) || board.kind[idx(board, x, y)] !== Cell.White) return []

  const start = idx(board, x, y)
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
  if (!complete) return []

  const revealedNow: number[] = []
  for (const i of seen) {
    if (board.revealed[i] === 0) {
      board.revealed[i] = 1
      revealedNow.push(i)
    }
  }
  return revealedNow
}
