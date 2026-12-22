import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { generateLevel } from '../../src/core/level'
import { createRng, nextFloat, nextInt } from '../../src/core/rng'
import { Cell } from '../../src/core/types'
import type { Board } from '../../src/core/types'
import { BEHAVIORS, makeBall, snapToAxis } from '../../src/physics/ball'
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

function reveal(board: Board, x: number, y: number, kind: number) {
  setCell(board, x, y, kind)
  board.revealed[idx(board, x, y)] = 1
}

function piercing(id: number, x: number, y: number, angle: number, speed: number = CONFIG.BALL_SPEED) {
  return makeBall(id, x, y, angle, speed, CONFIG.PIERCING_STRENGTH, 'piercing')
}

function runUntilBounce(ball: Ball, board: Board, limit = 200) {
  const rng = createRng(1)
  const collisions: Collision[] = []
  for (let i = 0; i < limit && ball.vx > 0; i++) {
    collisions.push(...stepBalls([ball], board, rng, DT).collisions)
    expectInsideEmptyCell(board, ball)
  }
  return collisions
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

describe('stepBalls with a piercing ball', () => {
  it('starts with strength and damage equal to the piercing strength', () => {
    const ball = piercing(1, 50, 50, 0)
    expect(ball.kind).toBe('piercing')
    expect(ball.strength).toBe(8)
    expect(ball.damage).toBe(8)
  })

  it('breaks a revealed red, passes through, breaks the next and bounces with full strength', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (const x of [55, 56, 57]) reveal(board, x, 50, Cell.Red)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => [c.cx, c.cy, c.result.outcome])).toEqual([
      [55, 50, 'break'],
      [56, 50, 'break'],
    ])
    expect(board.kind[idx(board, 57, 50)]).toBe(Cell.Red)
    expect(ball.vx).toBeLessThan(0)
    expect(Math.floor(ball.x)).toBe(55)
    expect(ball.strength).toBe(8)
  })

  it('passes through several cells within a single step at high speed', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (const x of [55, 56, 57]) reveal(board, x, 50, Cell.Red)
    const ball = piercing(1, 53, 50, 0, 500)
    const out = stepBalls([ball], board, createRng(1), DT)
    expect(out.collisions.map((c) => c.cx)).toEqual([55, 56])
    expect(ball.vx).toBeLessThan(0)
    expect(Math.floor(ball.x)).toBe(55)
    expectInsideEmptyCell(board, ball)
  })

  it('only reveals a hidden cell and bounces keeping full strength', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 55, 50, Cell.Red)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions).toHaveLength(1)
    expect(collisions[0].result.outcome).toBe('hit')
    expect(board.kind[idx(board, 55, 50)]).toBe(Cell.Red)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(8)
  })

  it('drops two colours of a revealed violet and bounces', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Violet)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions).toHaveLength(1)
    expect(collisions[0].result).toMatchObject({ outcome: 'drop', colourBefore: Cell.Violet, colourAfter: Cell.Blue })
    expect(board.kind[idx(board, 55, 50)]).toBe(Cell.Blue)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(8)
  })

  it('spends the remaining strength on the next cell after passing through', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Red)
    reveal(board, 56, 50, Cell.Orange)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => c.result.outcome)).toEqual(['break', 'drop'])
    expect(board.kind[idx(board, 56, 50)]).toBe(Cell.Red)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(8)
  })

  it('breaks a revealed silver as one colour and keeps going', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Silver)
    reveal(board, 56, 50, Cell.Yellow)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => c.result.outcome)).toEqual(['silver', 'drop'])
    expect(board.kind[idx(board, 56, 50)]).toBe(Cell.Orange)
    expect(ball.vx).toBeLessThan(0)
  })

  it('bounces off white', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.White)
    const ball = piercing(1, 50, 50, 0)
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => c.result.outcome)).toEqual(['white'])
    expect(board.kind[idx(board, 55, 50)]).toBe(Cell.White)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(8)
  })

  it('restores full strength on an edge bounce', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    const ball = piercing(1, CONFIG.BOARD_SIZE - 2, 50, 0)
    ball.strength = 4
    const out = runUntilBounce(ball, board)
    expect(out).toHaveLength(0)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(8)
  })

  it('never leaves a piercing ball inside a non-empty cell on a partly revealed level', () => {
    for (const seed of [5, 23, 71]) {
      const rng = createRng(seed)
      const board = generateLevel(1 + (seed % CONFIG.MAX_LEVEL), rng)
      for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) setCell(board, x, y, Cell.Empty)
      for (let i = 0; i < board.kind.length; i++) if (nextFloat(rng) < 0.5) board.revealed[i] = 1
      const balls: Ball[] = []
      for (let id = 0; id < 8; id++) {
        const angle = id % 2 === 0 ? (nextInt(rng, 8) * Math.PI) / 4 : nextFloat(rng) * 2 * Math.PI
        const speed = id < 4 ? CONFIG.BALL_SPEED : 400
        balls.push(piercing(id, nextInt(rng, 50), nextInt(rng, 50), angle, speed))
      }
      let passThroughs = 0
      for (let i = 0; i < 2000; i++) {
        const { collisions } = stepBalls(balls, board, rng, DT)
        passThroughs += collisions.length - new Set(collisions.map((c) => c.ballId)).size
        for (const ball of balls) expectInsideEmptyCell(board, ball)
      }
      expect(passThroughs).toBeGreaterThan(0)
    }
  })
})

describe('quarter damage in flight', () => {
  it('piercing strength 11 passes two revealed reds, deals 3 quarters to the third, bounces and recharges', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (const x of [55, 56, 57]) reveal(board, x, 50, Cell.Red)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED, 11, 'piercing')
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => [c.cx, c.result.outcome])).toEqual([
      [55, 'break'],
      [56, 'break'],
      [57, 'hit'],
    ])
    expect(board.kind[idx(board, 57, 50)]).toBe(Cell.Red)
    expect(board.hits[idx(board, 57, 50)]).toBe(3)
    expect(Math.floor(ball.x)).toBe(56)
    expect(ball.vx).toBeLessThan(0)
    expect(ball.strength).toBe(11)
  })

  it('piercing spends only the quarters a partly damaged cell still needs', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Orange)
    board.hits[idx(board, 55, 50)] = 3
    reveal(board, 56, 50, Cell.Yellow)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED, 11, 'piercing')
    const collisions = runUntilBounce(ball, board)
    expect(collisions.map((c) => [c.cx, c.result.outcome])).toEqual([
      [55, 'break'],
      [56, 'drop'],
    ])
    expect(board.kind[idx(board, 56, 50)]).toBe(Cell.Orange)
    expect(board.hits[idx(board, 56, 50)]).toBe(2)
    expect(ball.strength).toBe(11)
  })

  it('explosive applies its own quarters to every affected cell', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 49; y <= 51; y++) for (let x = 54; x <= 56; x++) reveal(board, x, y, Cell.Orange)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED, 7, 'explosive')
    const contact = BEHAVIORS.explosive.onContact(ball, board, 55, 50)
    expect(contact.hits).toHaveLength(9)
    for (const h of contact.hits) expect(h.result).toMatchObject({ outcome: 'drop', colourAfter: Cell.Red })
    for (let y = 49; y <= 51; y++) for (let x = 54; x <= 56; x++) expect(board.hits[idx(board, x, y)]).toBe(3)
  })

  it('never leaves any kind of ball inside a non-empty cell with fractional levels', () => {
    const kinds = ['red', 'piercing', 'explosive'] as const
    for (const seed of [7, 41, 88]) {
      const rng = createRng(seed)
      const board = generateLevel(1 + (seed % CONFIG.MAX_LEVEL), rng)
      for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) setCell(board, x, y, Cell.Empty)
      for (let i = 0; i < board.kind.length; i++) if (nextFloat(rng) < 0.5) board.revealed[i] = 1
      const balls: Ball[] = []
      for (let id = 0; id < 12; id++) {
        const kind = kinds[id % 3]
        const level = 1 + nextInt(rng, 4)
        const speed = CONFIG.BALL_SPEED * (1 + 0.75 * (1 + nextInt(rng, 4)))
        const damage = kind === 'piercing' ? 8 + 3 * level : 4 + 3 * level
        const angle = id % 2 === 0 ? (nextInt(rng, 8) * Math.PI) / 4 : nextFloat(rng) * 2 * Math.PI
        balls.push(makeBall(id, nextInt(rng, 50), nextInt(rng, 50), angle, speed, damage, kind))
      }
      let partials = 0
      for (let i = 0; i < 2000; i++) {
        const { collisions } = stepBalls(balls, board, rng, DT)
        partials += collisions.filter((c) => c.result.outcome === 'hit' && !c.result.firstReveal).length
        for (const ball of balls) expectInsideEmptyCell(board, ball)
      }
      expect(partials).toBeGreaterThan(0)
    }
  })
})

function explosive(id: number, x: number, y: number, angle: number) {
  return makeBall(id, x, y, angle, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive')
}

describe('explosive contact', () => {
  it('hits the contact cell and all 8 revealed neighbours once, primary first then row-major', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 49; y <= 51; y++) for (let x = 54; x <= 56; x++) reveal(board, x, y, Cell.Red)
    const contact = BEHAVIORS.explosive.onContact(explosive(1, 50, 50, 0), board, 55, 50)
    expect(contact.pass).toBe(false)
    expect(contact.hits.map((h) => [h.cx, h.cy, h.result.outcome])).toEqual([
      [55, 50, 'break'],
      [54, 49, 'break'],
      [55, 49, 'break'],
      [56, 49, 'break'],
      [54, 50, 'break'],
      [56, 50, 'break'],
      [54, 51, 'break'],
      [55, 51, 'break'],
      [56, 51, 'break'],
    ])
    for (let y = 49; y <= 51; y++) for (let x = 54; x <= 56; x++) expect(board.kind[idx(board, x, y)]).toBe(Cell.Empty)
  })

  it('only reveals hidden neighbours', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Red)
    setCell(board, 56, 50, Cell.Red)
    setCell(board, 55, 49, Cell.Orange)
    const contact = BEHAVIORS.explosive.onContact(explosive(1, 50, 50, 0), board, 55, 50)
    expect(contact.hits.map((h) => [h.cx, h.cy, h.result.outcome])).toEqual([
      [55, 50, 'break'],
      [55, 49, 'hit'],
      [56, 50, 'hit'],
    ])
    expect(board.kind[idx(board, 56, 50)]).toBe(Cell.Red)
    expect(board.kind[idx(board, 55, 49)]).toBe(Cell.Orange)
    expect(board.revealed[idx(board, 56, 50)]).toBe(1)
    expect(board.revealed[idx(board, 55, 49)]).toBe(1)
  })

  it('keeps red and piercing contacts to a single hit', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 49; y <= 51; y++) for (let x = 54; x <= 56; x++) reveal(board, x, y, Cell.Red)
    const red = BEHAVIORS.red.onContact(makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED), board, 55, 50)
    expect(red.hits.map((h) => [h.cx, h.cy, h.result.outcome])).toEqual([[55, 50, 'break']])
    expect(red.pass).toBe(false)
    const pierce = BEHAVIORS.piercing.onContact(piercing(2, 50, 50, 0), board, 54, 50)
    expect(pierce.hits.map((h) => [h.cx, h.cy, h.result.outcome])).toEqual([[54, 50, 'break']])
    expect(pierce.pass).toBe(true)
    expect(board.kind[idx(board, 55, 49)]).toBe(Cell.Red)
  })
})

describe('stepBalls with an explosive ball', () => {
  it('reports every affected cell as its own collision, bounces and announces one blast', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 49; y <= 51; y++) for (let x = 55; x <= 57; x++) reveal(board, x, y, Cell.Red)
    const ball = explosive(7, 50, 50, 0)
    const rng = createRng(1)
    const collisions: Collision[] = []
    const blasts: { x: number; y: number }[] = []
    for (let i = 0; i < 200 && ball.vx > 0; i++) {
      const out = stepBalls([ball], board, rng, DT)
      collisions.push(...out.collisions)
      blasts.push(...out.blasts)
      expectInsideEmptyCell(board, ball)
    }
    expect(collisions.map((c) => [c.ballId, c.cx, c.cy, c.result.outcome])).toEqual([
      [7, 55, 50, 'break'],
      [7, 55, 49, 'break'],
      [7, 56, 49, 'break'],
      [7, 56, 50, 'break'],
      [7, 55, 51, 'break'],
      [7, 56, 51, 'break'],
    ])
    expect(blasts).toEqual([{ x: 55, y: 50 }])
    expect(ball.vx).toBeLessThan(0)
    expect(Math.floor(ball.x)).toBe(54)
    expect(board.kind[idx(board, 57, 50)]).toBe(Cell.Red)
  })

  it('skips off-board neighbours at a corner and only reveals white ones', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 0, 0, Cell.Red)
    setCell(board, 0, 1, Cell.White)
    reveal(board, 1, 1, Cell.White)
    const ball = explosive(1, 5, 0, Math.PI)
    const rng = createRng(1)
    const collisions: Collision[] = []
    expect(() => {
      for (let i = 0; i < 200 && ball.vx < 0; i++) collisions.push(...stepBalls([ball], board, rng, DT).collisions)
    }).not.toThrow()
    expect(collisions.map((c) => [c.cx, c.cy, c.result.outcome])).toEqual([
      [0, 0, 'break'],
      [0, 1, 'white'],
      [1, 1, 'white'],
    ])
    expect(board.kind[idx(board, 0, 1)]).toBe(Cell.White)
    expect(board.kind[idx(board, 1, 1)]).toBe(Cell.White)
    expect(board.revealed[idx(board, 0, 1)]).toBe(1)
    expect(ball.vx).toBeGreaterThan(0)
    expectInsideEmptyCell(board, ball)
  })

  it('announces no blast when every hit was white', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.White)
    const ball = explosive(1, 50, 50, 0)
    const rng = createRng(1)
    let collisions = 0
    for (let i = 0; i < 200 && ball.vx > 0; i++) {
      const out = stepBalls([ball], board, rng, DT)
      collisions += out.collisions.length
      expect(out.blasts).toEqual([])
    }
    expect(collisions).toBeGreaterThan(0)
    expect(ball.vx).toBeLessThan(0)
  })

  it('reports no blasts for red and piercing balls', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    reveal(board, 55, 50, Cell.Red)
    reveal(board, 55, 52, Cell.Red)
    const balls = [makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED), piercing(2, 50, 52, 0)]
    const rng = createRng(1)
    let collisions = 0
    for (let i = 0; i < 200; i++) {
      const out = stepBalls(balls, board, rng, DT)
      collisions += out.collisions.length
      expect(out.blasts).toEqual([])
    }
    expect(collisions).toBeGreaterThan(0)
  })

  it('never leaves an explosive ball inside a non-empty cell on a partly revealed level', () => {
    for (const seed of [5, 23, 71]) {
      const rng = createRng(seed)
      const board = generateLevel(1 + (seed % CONFIG.MAX_LEVEL), rng)
      for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) setCell(board, x, y, Cell.Empty)
      for (let i = 0; i < board.kind.length; i++) if (nextFloat(rng) < 0.5) board.revealed[i] = 1
      const balls: Ball[] = []
      for (let id = 0; id < 8; id++) {
        const angle = id % 2 === 0 ? (nextInt(rng, 8) * Math.PI) / 4 : nextFloat(rng) * 2 * Math.PI
        balls.push(explosive(id, nextInt(rng, 50), nextInt(rng, 50), angle))
      }
      for (let i = 0; i < 2000; i++) {
        stepBalls(balls, board, rng, DT)
        for (const ball of balls) expectInsideEmptyCell(board, ball)
      }
    }
  })
})

function rook(id: number, x: number, y: number, angle: number, speed: number = CONFIG.BALL_SPEED) {
  return makeBall(id, x, y, angle, speed, CONFIG.BALL_DAMAGE, 'rook')
}

describe('rook ball', () => {
  it('snaps the launch angle to the nearest axis with exact components', () => {
    const deg = (d: number) => (d * Math.PI) / 180
    expect(snapToAxis(deg(44))).toBe(0)
    expect(snapToAxis(deg(46))).toBeCloseTo(Math.PI / 2)
    expect(snapToAxis(deg(-100))).toBeCloseTo(-Math.PI / 2)
    expect(snapToAxis(deg(170))).toBeCloseTo(Math.PI)
    const cases: [number, number, number][] = [
      [44, CONFIG.BALL_SPEED, 0],
      [46, 0, CONFIG.BALL_SPEED],
      [-100, 0, -CONFIG.BALL_SPEED],
      [170, -CONFIG.BALL_SPEED, 0],
      [269, 0, -CONFIG.BALL_SPEED],
    ]
    for (const [d, vx, vy] of cases) {
      const ball = rook(1, 50, 50, deg(d))
      expect([ball.vx + 0, ball.vy + 0]).toEqual([vx, vy])
    }
  })

  it('keeps other kinds at their exact launch angle', () => {
    for (const kind of ['red', 'piercing', 'explosive'] as const) {
      const ball = makeBall(1, 50, 50, 0.6, CONFIG.BALL_SPEED, 4, kind)
      expect(Math.atan2(ball.vy, ball.vx)).toBeCloseTo(0.6)
    }
  })

  it('hits like the basic ball: one hit with its damage, then bounces', () => {
    const contactOf = (kind: 'red' | 'rook') => {
      const board = createBoard(CONFIG.BOARD_SIZE)
      reveal(board, 55, 50, Cell.Orange)
      reveal(board, 54, 49, Cell.Red)
      const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED, 7, kind)
      const contact = BEHAVIORS[kind].onContact(ball, board, 55, 50)
      return { contact, hits: Array.from(board.hits), kinds: Array.from(board.kind), strength: ball.strength }
    }
    const red = contactOf('red')
    const rookContact = contactOf('rook')
    expect(rookContact.contact.pass).toBe(false)
    expect(rookContact.contact.hits).toHaveLength(1)
    expect(rookContact.contact.hits[0]).toMatchObject({ cx: 55, cy: 50, result: { outcome: 'drop', colourAfter: Cell.Red } })
    expect(rookContact).toEqual(red)
    expect(BEHAVIORS.rook.blasts).toBe(false)
  })

  it('stays stuck between two white walls on its axis with no drift and no anti-lock', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 45, 50, Cell.White)
    setCell(board, 55, 50, Cell.White)
    const rng = createRng(42)
    const ball = rook(1, 50, 50, 0)
    let whiteBounces = 0
    for (let i = 0; i < 20000; i++) {
      const out = stepBalls([ball], board, rng, DT)
      whiteBounces += out.collisions.filter((c) => c.result.outcome === 'white').length
      expect(Math.abs(ball.vy)).toBe(0)
      expect(Math.abs(ball.vx)).toBe(CONFIG.BALL_SPEED)
      expect(ball.y).toBe(50.5)
      expect(ball.x).toBeGreaterThan(46)
      expect(ball.x).toBeLessThan(55)
    }
    expect(whiteBounces).toBeGreaterThan(CONFIG.ANTILOCK_BOUNCES * 4)
  })

  it('marks rook collisions quiet only after the anti-lock threshold of idle bounces', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 45, 50, Cell.White)
    setCell(board, 55, 50, Cell.White)
    const rng = createRng(42)
    const ball = rook(1, 50, 50, 0)
    const quiet: boolean[] = []
    for (let i = 0; i < 20000; i++) {
      for (const c of stepBalls([ball], board, rng, DT).collisions) quiet.push(c.quiet)
    }
    expect(quiet.length).toBeGreaterThan(CONFIG.ANTILOCK_BOUNCES * 4)
    expect(quiet.slice(0, CONFIG.ANTILOCK_BOUNCES).every((q) => !q)).toBe(true)
    expect(quiet.slice(CONFIG.ANTILOCK_BOUNCES).every((q) => q)).toBe(true)
  })

  it('never marks a red ball quiet between white walls because the anti-lock resets it', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 45, 50, Cell.White)
    setCell(board, 55, 50, Cell.White)
    const rng = createRng(42)
    const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED)
    let bounces = 0
    for (let i = 0; i < 5000; i++) {
      for (const c of stepBalls([ball], board, rng, DT).collisions) {
        bounces++
        expect(c.quiet).toBe(false)
      }
    }
    expect(bounces).toBeGreaterThanOrEqual(CONFIG.ANTILOCK_BOUNCES)
    expect(ball.vy).not.toBe(0)
  })

  it('stays vertical bouncing between the board edges forever', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    const rng = createRng(3)
    const ball = rook(1, 20, 20, Math.PI / 2, CONFIG.BALL_SPEED * 4)
    let edges = 0
    for (let i = 0; i < 20000; i++) {
      edges += stepBalls([ball], board, rng, DT).edgeBounces
      expect(Math.abs(ball.vx)).toBe(0)
      expect(ball.x).toBe(20.5)
    }
    expect(edges).toBeGreaterThan(CONFIG.ANTILOCK_BOUNCES)
  })

  it('flags anti-lock for every kind except the rook', () => {
    expect(BEHAVIORS.red.antiLock).toBe(true)
    expect(BEHAVIORS.piercing.antiLock).toBe(true)
    expect(BEHAVIORS.explosive.antiLock).toBe(true)
    expect(BEHAVIORS.rook.antiLock).toBe(false)
  })

  it('still perturbs piercing and explosive balls stuck between white walls', () => {
    for (const kind of ['piercing', 'explosive'] as const) {
      const board = createBoard(CONFIG.BOARD_SIZE)
      setCell(board, 45, 50, Cell.White)
      setCell(board, 55, 50, Cell.White)
      const rng = createRng(42)
      const ball = makeBall(1, 50, 50, 0, CONFIG.BALL_SPEED, 4, kind)
      for (let i = 0; i < 20000 && ball.vy === 0; i++) stepBalls([ball], board, rng, DT)
      expect(ball.vy, kind).not.toBe(0)
    }
  })

  it('never leaves any of the four kinds inside a non-empty cell on a partly revealed level', () => {
    const kinds = ['red', 'piercing', 'explosive', 'rook'] as const
    for (const seed of [9, 33, 64]) {
      const rng = createRng(seed)
      const board = generateLevel(1 + (seed % CONFIG.MAX_LEVEL), rng)
      for (let y = 0; y < 50; y++) for (let x = 0; x < 50; x++) setCell(board, x, y, Cell.Empty)
      for (let i = 0; i < board.kind.length; i++) if (nextFloat(rng) < 0.5) board.revealed[i] = 1
      const balls: Ball[] = []
      for (let id = 0; id < 16; id++) {
        const kind = kinds[id % 4]
        const damage = kind === 'piercing' ? CONFIG.PIERCING_STRENGTH : CONFIG.BALL_DAMAGE
        const angle = nextFloat(rng) * 2 * Math.PI
        balls.push(makeBall(id, nextInt(rng, 50), nextInt(rng, 50), angle, CONFIG.BALL_SPEED, damage, kind))
      }
      for (let i = 0; i < 2000; i++) {
        stepBalls(balls, board, rng, DT)
        for (const ball of balls) expectInsideEmptyCell(board, ball)
        for (const ball of balls.filter((b) => b.kind === 'rook')) expect(ball.vx === 0 || ball.vy === 0).toBe(true)
      }
    }
  })
})

function seerBall(id: number, x: number, y: number, angle: number, sight: number = CONFIG.SEER_SIGHT_RADIUS) {
  return makeBall(id, x, y, angle, CONFIG.BALL_SPEED, CONFIG.SEER_DAMAGE, 'seer', sight)
}

describe('seer ball', () => {
  it('reveals the radius before hitting, so the first contact already deals its 2 quarters', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 55, 50, Cell.Orange)
    setCell(board, 55, 53, Cell.Blue)
    setCell(board, 55, 56, Cell.Blue)
    const ball = seerBall(1, 50, 50, 0)
    const contact = BEHAVIORS.seer.onContact(ball, board, 55, 50)
    expect(contact.pass).toBe(false)
    expect(contact.hits).toHaveLength(1)
    const [hit] = contact.hits
    expect(hit).toMatchObject({ cx: 55, cy: 50, result: { outcome: 'hit', firstReveal: false } })
    expect(hit.sight).toEqual({ radius: CONFIG.SEER_SIGHT_RADIUS, revealed: expect.any(Array) })
    expect([...hit.sight!.revealed].sort((a, b) => a - b)).toEqual([idx(board, 55, 50), idx(board, 55, 53)])
    expect(board.hits[idx(board, 55, 50)]).toBe(2)
    expect(board.revealed[idx(board, 55, 56)]).toBe(0)
    expect(BEHAVIORS.seer.blasts).toBe(false)
    expect(BEHAVIORS.seer.antiLock).toBe(true)
  })

  it('leaves a hidden golden contact to its own reveal hit, out of the sight list', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 55, 50, Cell.Golden)
    setCell(board, 55, 52, Cell.Red)
    const contact = BEHAVIORS.seer.onContact(seerBall(1, 50, 50, 0), board, 55, 50)
    const [hit] = contact.hits
    expect(hit.result).toMatchObject({ outcome: 'goldenRevealed', firstReveal: true })
    expect(hit.sight!.revealed).toEqual([idx(board, 55, 52)])
    expect([board.kind[idx(board, 55, 50)], board.revealed[idx(board, 55, 50)]]).toEqual([Cell.Golden, 1])
  })

  it('bounces back like the basic ball and carries the sight on its collision', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 55, 50, Cell.Red)
    const ball = seerBall(1, 50, 50, 0)
    const rng = createRng(1)
    let collisions: Collision[] = []
    for (let i = 0; i < 300 && collisions.length === 0; i++) collisions = stepBalls([ball], board, rng, DT).collisions
    expect(collisions).toHaveLength(1)
    expect(collisions[0]).toMatchObject({ ballId: 1, cx: 55, cy: 50, sight: { radius: CONFIG.SEER_SIGHT_RADIUS } })
    expect(ball.vx).toBeLessThan(0)
    expect(board.hits[idx(board, 55, 50)]).toBe(2)
  })

  it('reveals nothing on board-edge bounces', () => {
    const board = createBoard(CONFIG.BOARD_SIZE)
    setCell(board, 3, 0, Cell.Red)
    setCell(board, 1, 0, Cell.Silver)
    setCell(board, 4, 1, Cell.Golden)
    const ball = seerBall(1, 2, 50, -Math.PI / 2, 10)
    const rng = createRng(1)
    let edges = 0
    for (let i = 0; i < 400; i++) {
      const out = stepBalls([ball], board, rng, DT)
      edges += out.edgeBounces
      expect(out.collisions).toHaveLength(0)
    }
    expect(edges).toBeGreaterThan(0)
    expect(Array.from(board.revealed).every((r) => r === 0)).toBe(true)
  })
})
