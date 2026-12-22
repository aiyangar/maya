import { destroyCell, idx, inBounds } from './board'
import { nextInt } from './rng'
import type { Rng } from './rng'
import { Cell } from './types'
import type { Board } from './types'

export type MineResult = {
  destroyed: number[]
  destroyedKinds: number[]
  revealedWhite: number[]
  silverDestroyed: number
}

const MINE_CELLS = 9

function isBreakable(kind: number): boolean {
  return (kind >= Cell.Red && kind <= Cell.Violet) || kind === Cell.Silver
}

function shuffle<T>(items: T[], rng: Rng): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = nextInt(rng, i + 1)
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
}

export function detonateMine(board: Board, x: number, y: number, rng: Rng): MineResult {
  if (!inBounds(board, x, y)) throw new Error(`detonateMine out of bounds (${x}, ${y})`)

  const destroyed: number[] = []
  const revealedWhite: number[] = []
  const chosen = new Set<number>()
  let slotsToRefill = 0

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = x + dx
      const cy = y + dy
      if (!inBounds(board, cx, cy)) {
        slotsToRefill++
        continue
      }
      const i = idx(board, cx, cy)
      if (isBreakable(board.kind[i])) {
        destroyed.push(i)
        chosen.add(i)
        continue
      }
      slotsToRefill++
      if (board.kind[i] === Cell.White) {
        board.revealed[i] = 1
        revealedWhite.push(i)
      }
    }
  }

  if (slotsToRefill > 0) {
    const candidates: { i: number; dist: number }[] = []
    for (let i = 0; i < board.kind.length; i++) {
      if (chosen.has(i) || !isBreakable(board.kind[i])) continue
      const dist = Math.max(Math.abs((i % board.size) - x), Math.abs(Math.floor(i / board.size) - y))
      candidates.push({ i, dist })
    }
    // Shuffle first so the stable sort leaves ties in random order.
    shuffle(candidates, rng)
    candidates.sort((a, b) => a.dist - b.dist)
    for (const c of candidates.slice(0, Math.min(slotsToRefill, MINE_CELLS))) destroyed.push(c.i)
  }

  const destroyedKinds = destroyed.map((i) => board.kind[i])
  let silverDestroyed = 0
  for (const i of destroyed) {
    if (board.kind[i] === Cell.Silver) silverDestroyed++
    destroyCell(board, i % board.size, Math.floor(i / board.size))
    board.revealed[i] = 1
  }
  return { destroyed, destroyedKinds, revealedWhite, silverDestroyed }
}

export function placeGolden(board: Board, rng: Rng, exclude: ReadonlySet<number>): number {
  const candidates: number[] = []
  for (let i = 0; i < board.kind.length; i++) {
    if (board.kind[i] >= Cell.Red && board.kind[i] <= Cell.Violet && !exclude.has(i)) candidates.push(i)
  }
  if (candidates.length === 0) throw new Error('placeGolden: no candidate cells')
  const i = candidates[nextInt(rng, candidates.length)]
  board.kind[i] = Cell.Golden
  board.hits[i] = 0
  return i
}
