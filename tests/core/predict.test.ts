import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { newGame, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { findRevealedGolden, predictGoldenImpact } from '../../src/core/predict'
import { Cell } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'

function playing(): GameState {
  const s = newGame(1)
  s.board = createBoard(CONFIG.BOARD_SIZE)
  s.phase = 'playing'
  s.tray = 5
  return s
}

function setGolden(s: GameState, x: number, y: number, revealed: boolean) {
  const i = idx(s.board, x, y)
  s.board.kind[i] = Cell.Golden
  s.board.revealed[i] = revealed ? 1 : 0
}

function addBall(s: GameState, x: number, y: number, angle: number) {
  const ball = makeBall(s.nextBallId++, x, y, angle, CONFIG.BALL_SPEED)
  s.balls.push(ball)
  return ball
}

function stepsUntilGolden(s: GameState, limit: number): number | null {
  const copy = structuredClone(s)
  for (let n = 1; n <= limit; n++) {
    if (tick(copy, CONFIG.PHYSICS_DT).some((e) => e.type === 'golden')) return n
  }
  return null
}

describe('findRevealedGolden', () => {
  it('returns null when there is no golden', () => {
    expect(findRevealedGolden(playing().board)).toBeNull()
  })

  it('returns null when the golden is unrevealed', () => {
    const s = playing()
    setGolden(s, 40, 20, false)
    expect(findRevealedGolden(s.board)).toBeNull()
  })

  it('returns the coordinates when the golden is revealed', () => {
    const s = playing()
    setGolden(s, 40, 20, true)
    expect(findRevealedGolden(s.board)).toEqual({ x: 40, y: 20 })
  })
})

describe('predictGoldenImpact', () => {
  it('predicts a golden break by a seer direct hit within one step of real play', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    s.board.kind[idx(s.board, 15, 7)] = Cell.Silver
    const ball = makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED, CONFIG.SEER_DAMAGE, 'seer', CONFIG.SEER_SIGHT_RADIUS)
    s.balls.push(ball)
    const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    const real = stepsUntilGolden(s, 200)
    expect(real).not.toBeNull()
    expect(impact).toMatchObject({ ballId: ball.id, x: 15, y: 10 })
    expect(Math.abs(impact!.stepsAhead - real!)).toBeLessThanOrEqual(1)
    expect(s.board.revealed[idx(s.board, 15, 7)]).toBe(0)
  })

  it('predicts the seer hit that breaks a golden its previous direct hit only revealed', () => {
    const s = playing()
    setGolden(s, 15, 10, false)
    s.board.kind[idx(s.board, 11, 10)] = Cell.White
    s.board.revealed[idx(s.board, 11, 10)] = 1
    const ball = makeBall(s.nextBallId++, 12, 10, 0, CONFIG.BALL_SPEED, CONFIG.SEER_DAMAGE, 'seer', CONFIG.SEER_SIGHT_RADIUS)
    s.balls.push(ball)
    for (let n = 0; n < 200 && findRevealedGolden(s.board) === null; n++) tick(s, CONFIG.PHYSICS_DT)
    expect(findRevealedGolden(s.board)).toEqual({ x: 15, y: 10 })
    const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    const real = stepsUntilGolden(s, 200)
    expect(real).not.toBeNull()
    expect(impact).toMatchObject({ ballId: ball.id, x: 15, y: 10 })
    expect(Math.abs(impact!.stepsAhead - real!)).toBeLessThanOrEqual(1)
  })

  it('predicts the ball, the cell and the step within one of real play', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    const ball = addBall(s, 10, 10, 0)
    const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    const real = stepsUntilGolden(s, 200)
    expect(real).not.toBeNull()
    expect(impact).not.toBeNull()
    expect(impact!.ballId).toBe(ball.id)
    expect({ x: impact!.x, y: impact!.y }).toEqual({ x: 15, y: 10 })
    expect(Math.abs(impact!.stepsAhead - real!)).toBeLessThanOrEqual(1)
  })

  it('returns null when the golden is unrevealed', () => {
    const s = playing()
    setGolden(s, 15, 10, false)
    addBall(s, 10, 10, 0)
    expect(predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)).toBeNull()
  })

  it('returns null when the ball moves away', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    addBall(s, 10, 10, Math.PI)
    expect(predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)).toBeNull()
  })

  it('returns null when the impact lies beyond the horizon', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    addBall(s, 10, 10, 0)
    const real = stepsUntilGolden(s, 200)!
    expect(predictGoldenImpact(s, real - 5)).toBeNull()
  })

  it('does not mutate the state', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    addBall(s, 10, 10, 0)
    addBall(s, 10, 30, 0.3)
    const before = structuredClone(s)
    predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    expect(s).toEqual(before)
  })

  it('returns the earlier of two balls and the later arrival is harmless', () => {
    const s = playing()
    setGolden(s, 15, 10, true)
    const near = addBall(s, 10, 10, 0)
    addBall(s, 6, 10, 0)
    const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    expect(impact!.ballId).toBe(near.id)

    const events = []
    for (let n = 0; n < 200; n++) events.push(...tick(s, CONFIG.PHYSICS_DT))
    expect(events.filter((e) => e.type === 'golden')).toHaveLength(1)
    expect(s.board.kind[idx(s.board, 15, 10)]).toBe(Cell.Empty)
  })

  it('matches real play for a piercing ball breaking through a revealed red into a revealed golden', () => {
    const s = playing()
    const red = idx(s.board, 12, 10)
    s.board.kind[red] = Cell.Red
    s.board.revealed[red] = 1
    setGolden(s, 13, 10, true)
    const ball = makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED, CONFIG.PIERCING_STRENGTH, 'piercing')
    s.balls.push(ball)
    const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
    const real = stepsUntilGolden(s, 200)
    expect(real).not.toBeNull()
    expect(impact).toEqual({ ballId: ball.id, x: 13, y: 10, stepsAhead: real })
  })
  it('does not predict an explosion breaking a golden neighbour', () => {
    const s = playing()
    const red = idx(s.board, 12, 10)
    s.board.kind[red] = Cell.Red
    s.board.revealed[red] = 1
    setGolden(s, 12, 11, true)
    const ball = makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive')
    s.balls.push(ball)
    expect(predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)).toBeNull()
  })
})
