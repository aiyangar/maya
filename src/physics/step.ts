import { applyHit, idx } from '../core/board'
import { CONFIG } from '../core/config'
import { nextFloat } from '../core/rng'
import type { Rng } from '../core/rng'
import { Cell } from '../core/types'
import type { Board } from '../core/types'
import { BEHAVIORS } from './ball'
import type { Ball, Collision } from './ball'

const INSET = 1e-6
const CORNER_TOLERANCE = 1e-9
const ANTILOCK_MIN_RAD = 0.03

type Crossing = 'x' | 'y' | 'corner'

function cellOf(p: number, size: number): number {
  return Math.min(size - 1, Math.max(0, Math.floor(p)))
}

function timeToBoundary(p: number, v: number, cell: number): number {
  if (v > 0) return (cell + 1 - p) / v
  if (v < 0) return (cell - p) / v
  return Infinity
}

function isSolid(board: Board, x: number, y: number): boolean {
  return board.kind[idx(board, x, y)] !== Cell.Empty
}

function outOfBounds(board: Board, c: number): boolean {
  return c < 0 || c >= board.size
}

function rotate(ball: Ball, angle: number): void {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const vx = ball.vx * cos - ball.vy * sin
  ball.vy = ball.vx * sin + ball.vy * cos
  ball.vx = vx
}

function countIdleBounce(ball: Ball, rng: Rng): void {
  ball.idleBounces++
  if (ball.idleBounces < CONFIG.ANTILOCK_BOUNCES) return
  const magnitude = ANTILOCK_MIN_RAD + nextFloat(rng) * (CONFIG.ANTILOCK_MAX_RAD - ANTILOCK_MIN_RAD)
  const sign = nextFloat(rng) < 0.5 ? -1 : 1
  rotate(ball, sign * magnitude)
  ball.idleBounces = 0
}

function resolveCorner(board: Board, cx: number, cy: number, sx: number, sy: number): Crossing | null {
  if (isSolid(board, cx + sx, cy)) return 'x'
  if (isSolid(board, cx, cy + sy)) return 'y'
  if (isSolid(board, cx + sx, cy + sy)) return 'corner'
  return null
}

function stepBall(ball: Ball, board: Board, rng: Rng, dt: number, collisions: Collision[]): number {
  let edgeBounces = 0
  let timeLeft = dt
  let cx = cellOf(ball.x, board.size)
  let cy = cellOf(ball.y, board.size)
  while (timeLeft > 0 && (ball.vx !== 0 || ball.vy !== 0)) {
    const tx = timeToBoundary(ball.x, ball.vx, cx)
    const ty = timeToBoundary(ball.y, ball.vy, cy)
    const t = Math.max(0, Math.min(tx, ty))
    if (t > timeLeft) {
      ball.x += ball.vx * timeLeft
      ball.y += ball.vy * timeLeft
      return edgeBounces
    }

    const sx = Math.sign(ball.vx)
    const sy = Math.sign(ball.vy)
    const isCorner = Math.abs(tx - ty) <= CORNER_TOLERANCE
    const crossesX = isCorner || tx < ty
    const crossesY = isCorner || ty < tx
    const bx = sx > 0 ? cx + 1 : cx
    const by = sy > 0 ? cy + 1 : cy
    ball.x = crossesX ? bx : ball.x + ball.vx * t
    ball.y = crossesY ? by : ball.y + ball.vy * t
    timeLeft -= t

    const xEdge = crossesX && outOfBounds(board, cx + sx)
    const yEdge = crossesY && outOfBounds(board, cy + sy)
    if (xEdge || yEdge) {
      if (xEdge) {
        ball.vx = -ball.vx
        if (sx > 0) ball.x = board.size - INSET
      }
      if (yEdge) {
        ball.vy = -ball.vy
        if (sy > 0) ball.y = board.size - INSET
      }
      edgeBounces++
      countIdleBounce(ball, rng)
      continue
    }

    const hit: Crossing | null = isCorner
      ? resolveCorner(board, cx, cy, sx, sy)
      : crossesX
        ? isSolid(board, cx + sx, cy) ? 'x' : null
        : isSolid(board, cx, cy + sy) ? 'y' : null
    if (hit === null) {
      if (crossesX) cx += sx
      if (crossesY) cy += sy
      continue
    }

    const hx = hit === 'y' ? cx : cx + sx
    const hy = hit === 'x' ? cy : cy + sy
    if (hit !== 'y') {
      ball.vx = -ball.vx
      ball.x = bx - sx * INSET
    }
    if (hit !== 'x') {
      ball.vy = -ball.vy
      ball.y = by - sy * INSET
    }
    const behavior = BEHAVIORS[ball.kind]
    const result = applyHit(board, hx, hy, behavior.damage(ball))
    const collision: Collision = { ballId: ball.id, cx: hx, cy: hy, result }
    collisions.push(collision)
    behavior.onCollision?.(ball, collision, board)
    if (result.outcome === 'white') countIdleBounce(ball, rng)
    else ball.idleBounces = 0
    return edgeBounces
  }
  return edgeBounces
}

export function stepBalls(
  balls: Ball[],
  board: Board,
  rng: Rng,
  dt: number,
): { collisions: Collision[]; edgeBounces: number } {
  const collisions: Collision[] = []
  let edgeBounces = 0
  for (const ball of balls) edgeBounces += stepBall(ball, board, rng, dt, collisions)
  return { collisions, edgeBounces }
}
