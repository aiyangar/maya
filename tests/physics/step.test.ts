import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { generateLevel } from '../../src/core/level'
import { createRng, nextFloat, nextInt } from '../../src/core/rng'
import { Cell } from '../../src/core/types'
import type { Board } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'
import type { Ball, Collision } from '../../src/physics/ball'
import { stepBalls } from '../../src/physics/step'

const DT = CONFIG.PHYSICS_DT

function setCell(board: Board, x: number, y: number, kind: number) {
  board.kind[idx(board, x, y)] = kind
}

function expectInsideEmptyCell(board: Board, ball: Ball) {
  const cx = Math.floor(ball.x)
  const cy = Math.floor(ball.y)
  expect(cx).toBeGreaterThanOrEqual(0)
  expect(cx).toBeLessThan(board.size)
  expect(cy).toBeGreaterThanOrEqual(0)
  expect(cy).toBeLessThan(board.size)
  expect(board.kind[idx(board, cx, cy)], `ball ${ball.id} inside (${cx}, ${cy})`).toBe(Cell.Empty)
}

function runConcaveCorner(solids: [number, number][], start: [number, number], angle: number) {
  const board = createBoard(CONFIG.BOARD_SIZE)
  for (const [x, y] of solids) setCell(board, x, y, Cell.Violet)
  const rng = createRng(1)
  const ball = makeBall(1, start[0], start[1], angle, CONFIG.BALL_SPEED)
  const before = { vx: ball.vx, vy: ball.vy }
  let first: Collision | undefined
  let after: { vx: number; vy: number } | undefined
  for (let i = 0; i < 300; i++) {
    const out = stepBalls([ball], board, rng, DT)
    expectInsideEmptyCell(board, ball)
    if (!first && out.collisions.length > 0) {
      first = out.collisions[0]
      expect(out.collisions).toHaveLength(1)
      after = { vx: ball.vx, vy: ball.vy }
    }
  }
  return { first, before, after }
}

function speedOf(ball: Ball) {
  return Math.hypot(ball.vx, ball.vy)
}

describe('stepBalls', () => {
  it('keeps a ball inside an empty board at constant speed, bouncing off edges only', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    const rng = createRng(1)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED)
    expect(ball.x).toBe(50.5)
    expect(ball.y).toBe(50.5)
    let collisions = 0
    let edgeBounces = 0
    for (let i = 0; i < 10 / DT; i++) {
      const out = stepBalls([ball], board, rng, DT)
      collisions += out.collisions.length
      edgeBounces += out.edgeBounces
      expect(ball.x).toBeGreaterThanOrEqual(0)
      expect(ball.x).toBeLessThan(CONFIG.BOARD_SIZE)
      expect(ball.y).toBeGreaterThanOrEqual(0)
      expect(ball.y).toBeLessThan(CONFIG.BOARD_SIZE)
      expect(Math.abs(speedOf(ball) - CONFIG.BALL_SPEED)).toBeLessThanOrEqual(1e-6)
    }
    expect(collisions).toBe(0)
    expect(edgeBounces).toBeGreaterThan(0)
  })

  it('hits a red cell, reflects, then breaks it on the second hit', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 55, 50, Cell.Red)
    const rng = createRng(1)
    const ball = makeBall(7, 50, 50, 0, CONFIG.BALL_SPEED)
    const collisions: Collision[] = []
    for (let i = 0; i < 40; i++) collisions.push(...stepBalls([ball], board, rng, DT).collisions)
    expect(collisions).toHaveLength(1)
    expect(collisions[0].ballId).toBe(7)
    expect(collisions[0].cx).toBe(55)
    expect(collisions[0].cy).toBe(50)
    expect(collisions[0].result.outcome).toBe('hit')
    expect(ball.vx).toBeLessThan(0)
    ball.x = 50.5
    ball.y = 50.5
    ball.vx = CONFIG.BALL_SPEED
    ball.vy = 0
    collisions.length = 0
    for (let i = 0; i < 40; i++) collisions.push(...stepBalls([ball], board, rng, DT).collisions)
    expect(collisions).toHaveLength(1)
    expect(collisions[0].result.outcome).toBe('break')
    expect(board.kind[idx(board, 55, 50)]).toBe(Cell.Empty)
    expect(ball.vx).toBeLessThan(0)
  })

  it('flips both components when entering a cell through its corner', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 15, 15, Cell.Orange)
    const rng = createRng(1)
    const ball = makeBall(1, 10, 10, Math.PI / 4, CONFIG.BALL_SPEED)
    const collisions: Collision[] = []
    for (let i = 0; i < 60 && collisions.length === 0; i++) {
      collisions.push(...stepBalls([ball], board, rng, DT).collisions)
    }
    expect(collisions).toHaveLength(1)
    expect(collisions[0].cx).toBe(15)
    expect(collisions[0].cy).toBe(15)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.vy).toBeLessThan(0)
    expect(ball.x).toBeLessThan(15)
    expect(ball.y).toBeLessThan(15)
  })

  it('does not tunnel through a 1-cell-thick wall at high speed', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 0; y < CONFIG.BOARD_SIZE; y++) setCell(board, 20, y, Cell.Red)
    const rng = createRng(1)
    const ball = makeBall(1, 10, 50, 0, 500)
    let first: Collision | undefined
    for (let i = 0; i < 10 && !first; i++) {
      first = stepBalls([ball], board, rng, DT).collisions[0]
      expect(ball.x).toBeLessThan(20)
    }
    expect(first).toBeDefined()
    expect(first?.cx).toBe(20)
    expect(first?.cy).toBe(50)
    expect(ball.vx).toBeLessThan(0)
  })

  it('perturbs a ball stuck bouncing between white cells', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let x = 40; x <= 60; x++) {
      setCell(board, x, 49, Cell.White)
      setCell(board, x, 51, Cell.White)
    }
    setCell(board, 40, 50, Cell.White)
    setCell(board, 60, 50, Cell.White)
    const rng = createRng(42)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED)
    let whiteBounces = 0
    let angleChange: number | undefined
    for (let i = 0; i < 20000 && angleChange === undefined; i++) {
      const before = { vx: ball.vx, vy: ball.vy }
      const out = stepBalls([ball], board, rng, DT)
      whiteBounces += out.collisions.filter((c) => c.result.outcome === 'white').length
      if (ball.vy !== 0) {
        const reflectedVx = out.collisions.length > 0 ? -before.vx : before.vx
        const cross = reflectedVx * ball.vy - before.vy * ball.vx
        const dot = reflectedVx * ball.vx + before.vy * ball.vy
        angleChange = Math.atan2(cross, dot)
      }
    }
    expect(angleChange).toBeDefined()
    expect(ball.vy).not.toBe(0)
    expect(whiteBounces).toBe(CONFIG.ANTILOCK_BOUNCES)
    expect(Math.abs(angleChange ?? 0)).toBeGreaterThanOrEqual(0.03)
    expect(Math.abs(angleChange ?? 0)).toBeLessThanOrEqual(CONFIG.ANTILOCK_MAX_RAD)
    expect(ball.idleBounces).toBe(0)
  })

  it('is deterministic for the same seed and inputs', () => {
    function run() {
      const board = createBoard(CONFIG.BOARD_SIZE)
      for (let x = 30; x < 70; x++) setCell(board, x, 20, Cell.Yellow)
      for (let y = 30; y < 70; y++) setCell(board, 80, y, Cell.White)
      const rng = createRng(123)
      const balls = [
        makeBall(1, 50, 50, 0.7, CONFIG.BALL_SPEED),
        makeBall(2, 10, 90, -1.3, CONFIG.BALL_SPEED),
        makeBall(3, 50, 50, 0, CONFIG.BALL_SPEED),
      ]
      for (let i = 0; i < 1000; i++) stepBalls(balls, board, rng, DT)
      return { balls, kind: Array.from(board.kind) }
    }
    const a = run()
    const b = run()
    expect(a.balls).toEqual(b.balls)
    expect(a.kind).toEqual(b.kind)
  })

  it('reflects both components off a concave corner with positive velocity without entering a cell', () => {
    const { first, before, after } = runConcaveCorner(
      [
        [15, 14],
        [14, 15],
      ],
      [10, 10],
      Math.PI / 4,
    )
    expect(first).toMatchObject({ cx: 15, cy: 14 })
    expect(Math.sign(after?.vx ?? 0)).toBe(-Math.sign(before.vx))
    expect(Math.sign(after?.vy ?? 0)).toBe(-Math.sign(before.vy))
  })

  it('reflects both components off a concave corner with negative velocity without entering a cell', () => {
    const { first, before, after } = runConcaveCorner(
      [
        [84, 85],
        [85, 84],
      ],
      [89, 89],
      (-3 * Math.PI) / 4,
    )
    expect(first).toMatchObject({ cx: 84, cy: 85 })
    expect(Math.sign(after?.vx ?? 0)).toBe(-Math.sign(before.vx))
    expect(Math.sign(after?.vy ?? 0)).toBe(-Math.sign(before.vy))
  })

  it('never leaves a ball inside a non-empty cell on a generated level', () => {
    for (const seed of [3, 17, 99]) {
      const rng = createRng(seed)
      const board = generateLevel(1 + (seed % CONFIG.MAX_LEVEL), rng)
      for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) setCell(board, x, y, Cell.Empty)
      const balls: Ball[] = []
      for (let id = 0; id < 8; id++) {
        const angle = id % 2 === 0 ? (nextInt(rng, 8) * Math.PI) / 4 : nextFloat(rng) * 2 * Math.PI
        balls.push(makeBall(id, nextInt(rng, 50), nextInt(rng, 50), angle, CONFIG.BALL_SPEED))
      }
      for (let i = 0; i < 2000; i++) {
        stepBalls(balls, board, rng, DT)
        for (const ball of balls) expectInsideEmptyCell(board, ball)
      }
    }
  })
})
