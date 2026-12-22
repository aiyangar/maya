import { applyHit, idx, inBounds, quartersToBreak, revealRadius } from '../core/board'
import { CONFIG } from '../core/config'
import { Cell } from '../core/types'
import type { Board, HitResult } from '../core/types'

export type BallKind = 'red' | 'piercing' | 'explosive' | 'rook' | 'seer' | 'lightning'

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
  sight: number
  boltDamage: number
  boltCount: number
  boltTimer: number
}

export type Sight = { radius: number; revealed: number[] }

export type CellHit = { cx: number; cy: number; result: HitResult; sight?: Sight }

export type Collision = CellHit & { ballId: number; quiet: boolean; bolt?: { fromX: number; fromY: number } }

export type Contact = { hits: CellHit[]; pass: boolean }

export type BallBehavior = {
  blasts: boolean
  antiLock: boolean
  onContact(ball: Ball, board: Board, x: number, y: number): Contact
}

function hitCell(board: Board, x: number, y: number, damage: number): CellHit {
  return { cx: x, cy: y, result: applyHit(board, x, y, damage) }
}

const bounceWithDamage: BallBehavior = {
  blasts: false,
  antiLock: true,
  onContact: (ball, board, x, y) => ({ hits: [hitCell(board, x, y, ball.damage)], pass: false }),
}

const piercing: BallBehavior = {
  blasts: false,
  antiLock: true,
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
  antiLock: true,
  onContact(ball, board, x, y) {
    const hits = [hitCell(board, x, y, ball.damage)]
    for (let ny = y - 1; ny <= y + 1; ny++) {
      for (let nx = x - 1; nx <= x + 1; nx++) {
        if ((nx === x && ny === y) || !inBounds(board, nx, ny)) continue
        const n = idx(board, nx, ny)
        if (board.kind[n] === Cell.Empty) continue
        // The golden pixel only breaks on a direct hit; a blast may reveal it but never break it.
        if (board.kind[n] === Cell.Golden && board.revealed[n] === 1) continue
        hits.push(hitCell(board, nx, ny, ball.damage))
      }
    }
    return { hits, pass: false }
  },
}

const seer: BallBehavior = {
  blasts: false,
  antiLock: true,
  onContact(ball, board, x, y) {
    const i = idx(board, x, y)
    const hiddenGolden = board.kind[i] === Cell.Golden && board.revealed[i] === 0
    let revealed = revealRadius(board, x, y, ball.sight)
    // The golden breaks only on a hit after its reveal hit (the ceremony predicts that second hit).
    if (hiddenGolden) {
      board.revealed[i] = 0
      revealed = revealed.filter((r) => r !== i)
    }
    const sight = { radius: ball.sight, revealed }
    return { hits: [{ ...hitCell(board, x, y, ball.damage), sight }], pass: false }
  },
}

const lightning: BallBehavior = {
  blasts: false,
  antiLock: true,
  onContact(ball, board, x, y) {
    // A contact that reveals nothing changes nothing, so it stays silent and counts as an idle bounce.
    if (board.revealed[idx(board, x, y)] === 1) return { hits: [], pass: false }
    return { hits: [hitCell(board, x, y, ball.damage)], pass: false }
  },
}

export const BEHAVIORS: Record<BallKind, BallBehavior> = {
  red: bounceWithDamage,
  piercing,
  explosive,
  rook: { ...bounceWithDamage, antiLock: false },
  seer,
  lightning,
}

const QUARTER_TURN = Math.PI / 2

export function snapToAxis(angleRad: number): number {
  return Math.round(angleRad / QUARTER_TURN) * QUARTER_TURN
}

export function makeBall(
  id: number,
  cellX: number,
  cellY: number,
  angleRad: number,
  speed: number,
  damage: number = CONFIG.BALL_DAMAGE,
  kind: BallKind = 'red',
  sight = 0,
): Ball {
  // Rounding removes cos/sin drift (6e-17) that would slowly tilt a rook off its axis.
  const [dx, dy] =
    kind === 'rook'
      ? [Math.round(Math.cos(snapToAxis(angleRad))), Math.round(Math.sin(snapToAxis(angleRad)))]
      : [Math.cos(angleRad), Math.sin(angleRad)]
  return {
    id,
    kind,
    x: cellX + 0.5,
    y: cellY + 0.5,
    vx: dx * speed,
    vy: dy * speed,
    idleBounces: 0,
    damage,
    strength: damage,
    sight,
    boltDamage: 0,
    boltCount: 0,
    boltTimer: 0,
  }
}
