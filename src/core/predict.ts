import { stepBalls } from '../physics/step'
import { CONFIG } from './config'
import type { GameState } from './game'
import { Cell } from './types'
import type { Board } from './types'

export type GoldenImpact = { ballId: number; x: number; y: number; stepsAhead: number }

export function findRevealedGolden(board: Board): { x: number; y: number } | null {
  for (let i = 0; i < board.kind.length; i++) {
    if (board.kind[i] === Cell.Golden && board.revealed[i] === 1) {
      return { x: i % board.size, y: Math.floor(i / board.size) }
    }
  }
  return null
}

export function predictGoldenImpact(s: GameState, maxSteps: number): GoldenImpact | null {
  if (findRevealedGolden(s.board) === null) return null
  const board: Board = {
    size: s.board.size,
    kind: s.board.kind.slice(),
    hits: s.board.hits.slice(),
    revealed: s.board.revealed.slice(),
  }
  const balls = s.balls.map((b) => ({ ...b }))
  const rng = { ...s.rng }
  for (let step = 1; step <= maxSteps; step++) {
    const { collisions } = stepBalls(balls, board, rng, CONFIG.PHYSICS_DT)
    const hit = collisions.find((c) => c.result.outcome === 'golden')
    if (hit) return { ballId: hit.ballId, x: hit.cx, y: hit.cy, stepsAhead: step }
  }
  return null
}
