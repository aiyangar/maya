import { applyHit, idx } from '../core/board'
import { CONFIG } from '../core/config'
import { Cell } from '../core/types'
import type { Board, HitResult } from '../core/types'

export type BallKind = 'red' | 'piercing' | 'explosive'

export type Ball = {
  id: number
  kind: BallKind
  x: number
  y: number
  vx: number
  vy: number
  idleBounces: number
  damage: number
  strength: number
}

export type Collision = { ballId: number; cx: number; cy: number; result: HitResult }

export type Contact = { result: HitResult; pass: boolean }

export type BallBehavior = {
  onContact(ball: Ball, board: Board, x: number, y: number): Contact
}

const bounceWithDamage: BallBehavior = {
  onContact: (ball, board, x, y) => ({ result: applyHit(board, x, y, ball.damage), pass: false }),
}

const piercing: BallBehavior = {
  onContact(ball, board, x, y) {
    const i = idx(board, x, y)
    const kind = board.kind[i]
    if (board.revealed[i] === 0 || kind === Cell.White) {
      return { result: applyHit(board, x, y, 1), pass: false }
    }
    const cost = kind === Cell.Silver || kind === Cell.Golden ? 1 : Math.min(ball.strength, kind)
    const result = applyHit(board, x, y, cost)
    ball.strength -= cost
    return { result, pass: board.kind[i] === Cell.Empty && ball.strength > 0 }
  },
}

export const BEHAVIORS: Record<BallKind, BallBehavior> = {
  red: bounceWithDamage,
  piercing,
  explosive: bounceWithDamage,
}

export function makeBall(
  id: number,
  cellX: number,
  cellY: number,
  angleRad: number,
  speed: number,
  damage: number = CONFIG.BALL_DAMAGE,
  kind: BallKind = 'red',
): Ball {
  return {
    id,
    kind,
    x: cellX + 0.5,
    y: cellY + 0.5,
    vx: Math.cos(angleRad) * speed,
    vy: Math.sin(angleRad) * speed,
    idleBounces: 0,
    damage,
    strength: damage,
  }
}
