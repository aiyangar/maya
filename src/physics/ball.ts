import { CONFIG } from '../core/config'
import type { Board, HitResult } from '../core/types'

export type BallKind = 'standard'

export type Ball = {
  id: number
  kind: BallKind
  x: number
  y: number
  vx: number
  vy: number
  idleBounces: number
  damage: number
}

export type Collision = { ballId: number; cx: number; cy: number; result: HitResult }

export type BallBehavior = {
  damage(ball: Ball): number
  onCollision?(ball: Ball, c: Collision, board: Board): void
}

export const BEHAVIORS: Record<BallKind, BallBehavior> = {
  standard: { damage: (ball) => ball.damage },
}

export function makeBall(
  id: number,
  cellX: number,
  cellY: number,
  angleRad: number,
  speed: number,
  damage: number = CONFIG.BALL_DAMAGE,
): Ball {
  return {
    id,
    kind: 'standard',
    x: cellX + 0.5,
    y: cellY + 0.5,
    vx: Math.cos(angleRad) * speed,
    vy: Math.sin(angleRad) * speed,
    idleBounces: 0,
    damage,
  }
}
