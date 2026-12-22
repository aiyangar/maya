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

type Hit = { hx: number; hy: number; flipX: boolean; flipY: boolean }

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
  if (ball.idleBounces < CONFIG.ANTILOCK_BOUNCES || !BEHAVIORS[ball.kind].antiLock) return
  const magnitude = ANTILOCK_MIN_RAD + nextFloat(rng) * (CONFIG.ANTILOCK_MAX_RAD - ANTILOCK_MIN_RAD)
  const sign = nextFloat(rng) < 0.5 ? -1 : 1
  rotate(ball, sign * magnitude)
  ball.idleBounces = 0
}

// Any bounce leaves the ball strictly inside (cx, cy), so floor() never maps it into a solid cell.
function insetInside(
  ball: Ball,
  crossesX: boolean,
  crossesY: boolean,
  bx: number,
  by: number,
  sx: number,
  sy: number,
): void {
  if (crossesX) ball.x = bx - sx * INSET
  if (crossesY) ball.y = by - sy * INSET
}

function findHit(
  board: Board,
  cx: number,
  cy: number,
  sx: number,
  sy: number,
  crossesX: boolean,
  crossesY: boolean,
): Hit | null {
  const xSide = crossesX && isSolid(board, cx + sx, cy)
  const ySide = crossesY && isSolid(board, cx, cy + sy)
  if (xSide) return { hx: cx + sx, hy: cy, flipX: true, flipY: ySide }
  if (ySide) return { hx: cx, hy: cy + sy, flipX: false, flipY: true }
  if (crossesX && crossesY && isSolid(board, cx + sx, cy + sy)) {
    return { hx: cx + sx, hy: cy + sy, flipX: true, flipY: true }
  }
  return null
}

export type Blast = { x: number; y: number }

function stepBall(ball: Ball, board: Board, rng: Rng, dt: number, collisions: Collision[], blasts: Blast[]): number {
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
      insetInside(ball, crossesX, crossesY, bx, by, sx, sy)
      if (xEdge) ball.vx = -ball.vx
      if (yEdge) ball.vy = -ball.vy
      ball.strength = ball.damage
      edgeBounces++
      countIdleBounce(ball, rng)
      continue
    }

    // A pass-through empties the hit cell, so the same crossing is re-checked against the updated board.
    const behavior = BEHAVIORS[ball.kind]
    let hit = findHit(board, cx, cy, sx, sy, crossesX, crossesY)
    while (hit !== null) {
      const { hits, pass } = behavior.onContact(ball, board, hit.hx, hit.hy)
      if (behavior.blasts && !hits.every((h) => h.result.outcome === 'white')) blasts.push({ x: hit.hx, y: hit.hy })
      const quiet = ball.idleBounces >= CONFIG.ANTILOCK_BOUNCES
      for (const h of hits) collisions.push({ ballId: ball.id, quiet, ...h })
      if (!pass) {
        insetInside(ball, crossesX, crossesY, bx, by, sx, sy)
        if (hit.flipX) ball.vx = -ball.vx
        if (hit.flipY) ball.vy = -ball.vy
        ball.strength = ball.damage
        if (hits.every((h) => h.result.outcome === 'white')) countIdleBounce(ball, rng)
        else ball.idleBounces = 0
        return edgeBounces
      }
      ball.idleBounces = 0
      hit = findHit(board, cx, cy, sx, sy, crossesX, crossesY)
    }
    if (crossesX) cx += sx
    if (crossesY) cy += sy
  }
  return edgeBounces
}

// Cells sorted nearest first by distance from (x, y) to their centres; ties keep row-major order.
function boltTargets(board: Board, x: number, y: number, radius: number): number[] {
  const found: { i: number; d2: number }[] = []
  const r2 = radius * radius
  const x0 = Math.max(0, Math.floor(x - 0.5 - radius))
  const x1 = Math.min(board.size - 1, Math.ceil(x - 0.5 + radius))
  const y0 = Math.max(0, Math.floor(y - 0.5 - radius))
  const y1 = Math.min(board.size - 1, Math.ceil(y - 0.5 + radius))
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const i = idx(board, cx, cy)
      const kind = board.kind[i]
      if (kind === Cell.Empty || kind === Cell.White) continue
      const d2 = (cx + 0.5 - x) ** 2 + (cy + 0.5 - y) ** 2
      if (d2 <= r2) found.push({ i, d2 })
    }
  }
  return found.sort((a, b) => a.d2 - b.d2).map((f) => f.i)
}

function fireBolts(ball: Ball, board: Board, rng: Rng, dt: number, collisions: Collision[]): void {
  ball.boltTimer += dt
  while (ball.boltTimer >= CONFIG.LIGHTNING_ROLL_S) {
    ball.boltTimer -= CONFIG.LIGHTNING_ROLL_S
    if (boltTargets(board, ball.x, ball.y, CONFIG.LIGHTNING_FRONTIER).length === 0) continue
    if (nextFloat(rng) >= CONFIG.LIGHTNING_CHANCE) continue
    const bolt = { fromX: ball.x, fromY: ball.y }
    // A bolt may reveal the golden but never breaks it.
    const targets = boltTargets(board, ball.x, ball.y, CONFIG.LIGHTNING_RANGE).filter(
      (i) => board.kind[i] !== Cell.Golden || board.revealed[i] === 0,
    )
    for (const i of targets.slice(0, ball.boltCount)) {
      const cx = i % board.size
      const cy = Math.floor(i / board.size)
      collisions.push({ ballId: ball.id, quiet: false, cx, cy, result: applyHit(board, cx, cy, ball.boltDamage), bolt })
    }
  }
}

export function stepBalls(
  balls: Ball[],
  board: Board,
  rng: Rng,
  dt: number,
): { collisions: Collision[]; edgeBounces: number; blasts: Blast[] } {
  const collisions: Collision[] = []
  const blasts: Blast[] = []
  let edgeBounces = 0
  for (const ball of balls) {
    edgeBounces += stepBall(ball, board, rng, dt, collisions, blasts)
    if (ball.kind === 'lightning') fireBolts(ball, board, rng, dt, collisions)
  }
  return { collisions, edgeBounces, blasts }
}
