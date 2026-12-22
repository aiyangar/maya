import { inBounds, isOpen } from '../core/board'
import type { GameState } from '../core/game'
import type { Ball } from '../physics/ball'

export type PointerAction = 'mine' | 'aim' | 'collect' | 'pan'
export type Point = { x: number; y: number }

export function classifyPointerDown(
  s: GameState,
  cell: Point,
  armedCollect: boolean,
  ballAt: number | null,
): PointerAction {
  const onBoard = inBounds(s.board, cell.x, cell.y)
  if (s.phase === 'placingMine') return onBoard ? 'mine' : 'pan'
  if (s.phase !== 'playing') return 'pan'
  if (armedCollect && ballAt !== null) return 'collect'
  if (onBoard && s.tray > 0 && isOpen(s.board, cell.x, cell.y)) return 'aim'
  return 'pan'
}

export function nearestBall(balls: readonly Ball[], x: number, y: number, reach: number): number | null {
  let best: number | null = null
  let bestD2 = reach * reach
  for (const b of balls) {
    const d2 = (b.x - x) ** 2 + (b.y - y) ** 2
    if (d2 <= bestD2) {
      best = b.id
      bestD2 = d2
    }
  }
  return best
}

export function aimAngle(cell: Point, target: Point): number {
  return Math.atan2(target.y - (cell.y + 0.5), target.x - (cell.x + 0.5))
}
