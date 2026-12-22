import { inBounds, isOpen } from '../core/board'
import type { GameState } from '../core/game'

export type PointerAction = 'mine' | 'aim' | 'pan'
export type Point = { x: number; y: number }

export function classifyPointerDown(s: GameState, cell: Point): PointerAction {
  const onBoard = inBounds(s.board, cell.x, cell.y)
  if (s.phase === 'placingMine') return onBoard ? 'mine' : 'pan'
  if (s.phase !== 'playing') return 'pan'
  if (onBoard && s.tray > 0 && isOpen(s.board, cell.x, cell.y)) return 'aim'
  return 'pan'
}

export function aimAngle(cell: Point, target: Point): number {
  return Math.atan2(target.y - (cell.y + 0.5), target.x - (cell.x + 0.5))
}
