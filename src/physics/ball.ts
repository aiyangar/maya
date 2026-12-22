import { applyHit, idx, inBounds, quartersToBreak } from '../core/board'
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

export type CellHit = { cx: number; cy: number; result: HitResult }

export type Collision = CellHit & { ballId: number }

export type Contact = { hits: CellHit[]; pass: boolean }

export type BallBehavior = {
  blasts: boolean
  onContact(ball: Ball, board: Board, x: number, y: number): Contact
}

function hitCell(board: Board, x: number, y: number, damage: number): CellHit {
  return { cx: x, cy: y, result: applyHit(board, x, y, damage) }
}

const bounceWithDamage: BallBehavior = {
  blasts: false,
  onContact: (ball, board, x, y) => ({ hits: [hitCell(board, x, y, ball.damage)], pass: false }),
}

const piercing: BallBehavior = {
  blasts: false,
  onContact(ball, board, x, y) {
    const i = idx(board, x, y)
    const kind = board.kind[i]
    if (board.revealed[i] === 0 || kind === Cell.White) {
      return { hits: [hitCell(board, x, y, ball.strength)], pass: false }
    }
    const special = kind === Cell.Silver || kind === Cell.Golden
    const spend = special ? CONFIG.QUARTERS_PER_STAGE : Math.min(ball.strength, quartersToBreak(board, i))
    const hit = hitCell(board, x, y, spend)
    ball.strength = Math.max(0, ball.strength - spend)
    return { hits: [hit], pass: board.kind[i] === Cell.Empty && ball.strength > 0 }
  },
}

const explosive: BallBehavior = {
  blasts: true,
  onContact(ball, board, x, y) {
    const hits = [hitCell(board, x, y, ball.damage)]
    for (let ny = y - 1; ny <= y + 1; ny++) {
      for (let nx = x - 1; nx <= x + 1; nx++) {
        if ((nx === x && ny === y) || !inBounds(board, nx, ny)) continue
        if (board.kind[idx(board, nx, ny)] === Cell.Empty) continue
        hits.push(hitCell(board, nx, ny, ball.damage))
      }
    }
    return { hits, pass: false }
  },
}

export const BEHAVIORS: Record<BallKind, BallBehavior> = {
  red: bounceWithDamage,
  piercing,
  explosive,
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
