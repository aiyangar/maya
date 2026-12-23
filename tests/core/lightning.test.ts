import { describe, expect, it } from 'vitest'
import { applyHit, createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import type { GameEvent } from '../../src/core/events'
import { buySkill, launchBall, newGame, placeMine, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { predictGoldenImpact } from '../../src/core/predict'
import { pointsForDrop } from '../../src/core/progress'
import { nextFloat } from '../../src/core/rng'
import type { Rng } from '../../src/core/rng'
import { SKILL_NODES, boltCount, boltDamage, defaultSkills, isUnlocked } from '../../src/core/skills'
import type { NodeId } from '../../src/core/skills'
import { Cell } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'
import type { Ball } from '../../src/physics/ball'
import { stepBalls } from '../../src/physics/step'

const node = (id: NodeId) => SKILL_NODES.find((n) => n.id === id)!

function playing(): GameState {
  const s = newGame(1)
  s.board = createBoard(CONFIG.BOARD_SIZE)
  s.phase = 'playing'
  s.tray = 5
  return s
}

function setCell(s: GameState, x: number, y: number, kind: number, revealed = false) {
  const i = idx(s.board, x, y)
  s.board.kind[i] = kind
  s.board.revealed[i] = revealed ? 1 : 0
}

function rngWhere(accept: (roll: number) => boolean): Rng {
  for (let state = 0; state < 1000; state++) {
    if (accept(nextFloat({ state }))) return { state }
  }
  throw new Error('no rng state accepted')
}

const lucky = () => rngWhere((r) => r < CONFIG.LIGHTNING_CHANCE)

function lightning(s: GameState, x: number, y: number, angle = 0, speed: number = CONFIG.BALL_SPEED, level = 0): Ball {
  const ball = makeBall(s.nextBallId++, x, y, angle, speed, 0, 'lightning')
  ball.boltDamage = boltDamage(level)
  ball.boltCount = boltCount(level)
  s.balls.push(ball)
  return ball
}

// A parked ball rolls on the very next physics step.
function parked(s: GameState, x: number, y: number, level = 0): Ball {
  const ball = lightning(s, x, y, 0, 0, level)
  ball.boltTimer = CONFIG.LIGHTNING_ROLL_S - CONFIG.PHYSICS_DT / 2
  return ball
}

function fire(s: GameState): GameEvent[] {
  s.rng = lucky()
  for (const b of s.balls) b.boltTimer = CONFIG.LIGHTNING_ROLL_S - CONFIG.PHYSICS_DT / 2
  return tick(s, CONFIG.PHYSICS_DT)
}

function stepUntil(s: GameState, done: (events: GameEvent[]) => boolean, limit = 2000): GameEvent[] {
  for (let n = 0; n < limit; n++) {
    const events = tick(s, CONFIG.PHYSICS_DT)
    if (done(events)) return events
  }
  throw new Error('condition never met')
}

const bolts = (events: GameEvent[]) => events.filter((e) => e.type === 'bolt')
const hasContact = (events: GameEvent[]) => events.some((e) => e.type === 'hit' || e.type === 'drop' || e.type === 'break')

describe('applyHit with zero quarters', () => {
  it('reveals a hidden cell and leaves revealed cells untouched, silver and golden included', () => {
    const board = createBoard(10)
    const cells: [number, number, number][] = [
      [1, 1, Cell.Orange],
      [2, 2, Cell.Silver],
      [3, 3, Cell.Golden],
    ]
    for (const [x, y, k] of cells) board.kind[idx(board, x, y)] = k
    board.hits[idx(board, 1, 1)] = 3
    expect(applyHit(board, 1, 1, 0).outcome).toBe('hit')
    expect(applyHit(board, 2, 2, 0).outcome).toBe('silverRevealed')
    expect(applyHit(board, 3, 3, 0).outcome).toBe('goldenRevealed')
    for (const [x, y, k] of cells) {
      expect(applyHit(board, x, y, 0)).toEqual({ outcome: 'hit', colourBefore: k, colourAfter: k, firstReveal: false })
      const i = idx(board, x, y)
      expect([board.kind[i], board.revealed[i]]).toEqual([k, 1])
    }
    expect(board.hits[idx(board, 1, 1)]).toBe(3)
  })
})

describe('lightning ball: own contacts only reveal', () => {
  it('reveals a hidden cell on contact and never damages it afterwards', () => {
    const s = playing()
    setCell(s, 14, 10, Cell.Orange)
    lightning(s, 10, 10, 0).boltCount = 0
    const i = idx(s.board, 14, 10)
    const first = stepUntil(s, hasContact)
    expect(first).toContainEqual({ type: 'hit', x: 14, y: 10, colour: Cell.Orange })
    expect([s.board.kind[i], s.board.hits[i], s.board.revealed[i]]).toEqual([Cell.Orange, 0, 1])
    let later: GameEvent[] = []
    for (let n = 0; n < 600; n++) later = later.concat(tick(s, CONFIG.PHYSICS_DT))
    expect(hasContact(later)).toBe(false)
    expect([s.board.kind[i], s.board.hits[i]]).toEqual([Cell.Orange, 0])
  })

  it('emits no event for a contact that reveals nothing', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Violet, true)
    const ball = lightning(s, 50, 50, 0)
    ball.boltCount = 0
    const events: GameEvent[] = []
    for (let n = 0; n < 120 && ball.vx > 0; n++) events.push(...tick(s, CONFIG.PHYSICS_DT))
    expect(ball.vx).toBeLessThan(0)
    expect(events).toEqual([])
    expect(s.stats.score).toBe(0)
  })

  it('counts contacts that reveal nothing as idle bounces so anti-lock nudges the ball', () => {
    const s = playing()
    setCell(s, 47, 50, Cell.Violet, true)
    setCell(s, 53, 50, Cell.Violet, true)
    const ball = lightning(s, 50, 50, 0)
    ball.boltCount = 0
    for (let n = 0; n < 3000 && ball.vy === 0; n++) tick(s, CONFIG.PHYSICS_DT)
    expect(ball.vy).not.toBe(0)
    expect(s.board.kind[idx(s.board, 47, 50)]).toBe(Cell.Violet)
    expect(s.board.kind[idx(s.board, 53, 50)]).toBe(Cell.Violet)
  })

  it('reveals a hidden golden on contact and never breaks it', () => {
    const s = playing()
    setCell(s, 10, 30, Cell.Golden)
    lightning(s, 10, 20, Math.PI / 2).boltCount = 0
    const events = stepUntil(s, (ev) => ev.some((e) => e.type === 'goldenRevealed'))
    expect(events).toContainEqual({ type: 'goldenRevealed', x: 10, y: 30 })
    for (let n = 0; n < 1200; n++) {
      expect(tick(s, CONFIG.PHYSICS_DT).some((e) => e.type === 'golden')).toBe(false)
    }
    expect(s.board.kind[idx(s.board, 10, 30)]).toBe(Cell.Golden)
    expect(s.goldenFound).toBe(false)
  })
})

describe('lightning ball: bolts', () => {
  it('a bolt on a hidden cell only reveals it; the next bolt damages it', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Orange)
    parked(s, 10, 10)
    const i = idx(s.board, 12, 10)
    const first = fire(s)
    expect(bolts(first)).toEqual([{ type: 'bolt', fromX: 10.5, fromY: 10.5, toX: 12.5, toY: 10.5 }])
    expect(first).toContainEqual({ type: 'hit', x: 12, y: 10, colour: Cell.Orange })
    expect([s.board.kind[i], s.board.hits[i], s.board.revealed[i]]).toEqual([Cell.Orange, 0, 1])

    const second = fire(s)
    expect(second).toContainEqual({ type: 'drop', x: 12, y: 10, colour: Cell.Orange })
    expect([s.board.kind[i], s.board.hits[i]]).toEqual([Cell.Red, 0])
  })

  it('a bolt reveals a hidden golden and never breaks a revealed one', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Golden)
    parked(s, 10, 10, 4)
    const first = fire(s)
    expect(first).toContainEqual({ type: 'goldenRevealed', x: 12, y: 10 })
    expect(bolts(first)).toHaveLength(1)
    for (let n = 0; n < 5; n++) {
      const events = fire(s)
      expect(events.some((e) => e.type === 'golden' || e.type === 'bolt')).toBe(false)
    }
    expect([s.board.kind[idx(s.board, 12, 10)], s.board.revealed[idx(s.board, 12, 10)]]).toEqual([Cell.Golden, 1])
    expect(s.goldenFound).toBe(false)
  })

  it('leaves a revealed golden out of the volley so every bolt goes to other cells', () => {
    const s = playing()
    setCell(s, 51, 50, Cell.Golden, true)
    for (const x of [47, 48, 53, 54]) setCell(s, x, 50, Cell.Violet, true)
    parked(s, 50, 50)
    const targets = bolts(fire(s)).map((e) => (e.type === 'bolt' ? [e.toX - 0.5, e.toY - 0.5] : []))
    expect(targets).toEqual([
      [48, 50],
      [47, 50],
      [53, 50],
      [54, 50],
    ])
    expect(s.board.kind[idx(s.board, 51, 50)]).toBe(Cell.Golden)
  })

  it('targets the nearest distinct non-white cells within range, ties in row-major order', () => {
    const s = playing()
    setCell(s, 51, 50, Cell.White, true)
    for (const [x, y] of [
      [49, 49],
      [50, 52],
      [52, 50],
      [48, 50],
      [50, 48],
    ]) {
      setCell(s, x, y, Cell.Violet, true)
    }
    parked(s, 50, 50)
    const targets = bolts(fire(s)).map((e) => (e.type === 'bolt' ? [e.toX - 0.5, e.toY - 0.5] : []))
    expect(targets).toEqual([
      [49, 49],
      [50, 48],
      [48, 50],
      [52, 50],
    ])
  })

  it('reaches cells up to the bolt range and no further', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Violet, true)
    setCell(s, 60, 50, Cell.Violet, true)
    setCell(s, 50, 61, Cell.Violet, true)
    parked(s, 50, 50)
    const targets = bolts(fire(s)).map((e) => (e.type === 'bolt' ? [e.toX - 0.5, e.toY - 0.5] : []))
    expect(CONFIG.LIGHTNING_RANGE).toBe(10)
    expect(targets).toEqual([
      [52, 50],
      [60, 50],
    ])
  })

  it('fires the bolt count and damage of its level', () => {
    expect([0, 1, 2, 3, 4].map(boltDamage)).toEqual([4, 7, 10, 10, 10])
    expect([0, 1, 2, 3, 4].map(boltCount)).toEqual([4, 4, 4, 5, 6])
    const s = playing()
    for (let x = 40; x <= 60; x++) setCell(s, x, 47, Cell.Violet, true)
    parked(s, 50, 50, 4)
    const events = fire(s)
    expect(bolts(events)).toHaveLength(6)
    expect(s.board.hits[idx(s.board, 50, 47)]).toBe(2)
    expect(s.board.kind[idx(s.board, 50, 47)]).toBe(Cell.Violet - 2)
  })

  it('breaks, scores, counts toward the next ball and pays silver like any hit', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Red, true)
    setCell(s, 48, 50, Cell.Silver, true)
    parked(s, 50, 50)
    const events = fire(s)
    expect(events).toContainEqual({ type: 'break', x: 52, y: 50, colour: Cell.Red })
    expect(events).toContainEqual({ type: 'silver', x: 48, y: 50 })
    expect(s.coins).toBe(1)
    expect(s.stats.score).toBe(pointsForDrop(Cell.Red, Cell.Empty))
    expect(s.stats.ballDestroyed).toBe(2)
    expect(events.filter((e) => e.type === 'ballEarned').length).toBeGreaterThan(0)
  })

  it('does not roll at all while farther than the frontier radius from every block', () => {
    const s = playing()
    setCell(s, 61, 50, Cell.Violet, true)
    setCell(s, 50, 52, Cell.White, true)
    const ball = parked(s, 50, 50)
    expect(CONFIG.LIGHTNING_FRONTIER).toBe(10)
    s.rng = lucky()
    const before = s.rng.state
    let events: GameEvent[] = []
    for (let n = 0; n < 600; n++) events = events.concat(tick(s, CONFIG.PHYSICS_DT))
    expect(s.rng.state).toBe(before)
    expect(bolts(events)).toHaveLength(0)
    expect(ball.boltTimer).toBeLessThan(CONFIG.LIGHTNING_ROLL_S)
  })

  it('fires with a 1 in 10 chance per roll', () => {
    expect(CONFIG.LIGHTNING_CHANCE).toBe(0.1)
  })

  it('rolls once every 0.25 s of game time near the frontier', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Violet, true)
    const ball = lightning(s, 50, 50, 0, 0)
    const rolls: number[] = []
    for (let n = 1; n <= 125; n++) {
      const before = s.rng.state
      tick(s, CONFIG.PHYSICS_DT)
      if (s.rng.state !== before) rolls.push(n)
    }
    expect(rolls).toHaveLength(4)
    expect(rolls[1] - rolls[0]).toBeGreaterThanOrEqual(29)
    expect(rolls[1] - rolls[0]).toBeLessThanOrEqual(31)
    expect(ball.boltTimer).toBeLessThan(CONFIG.LIGHTNING_ROLL_S)
  })

  it('does not consume the rng for other kinds of balls', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Violet, true)
    s.balls.push(makeBall(s.nextBallId++, 50, 50, 0, 0))
    const before = s.rng.state
    for (let n = 0; n < 120; n++) tick(s, CONFIG.PHYSICS_DT)
    expect(s.rng.state).toBe(before)
  })

  it('is deterministic: the same seed fires the same bolts', () => {
    const run = () => {
      const s = newGame(7)
      s.skills.lightning = true
      placeMine(s, 50, 50)
      s.tray = 3
      for (const a of [0.3, 2.1, 4.4]) launchBall(s, 50, 50, a, 'lightning')
      const out: GameEvent[] = []
      for (let n = 0; n < 3000; n++) out.push(...tick(s, CONFIG.PHYSICS_DT).filter((e) => e.type === 'bolt'))
      return out
    }
    const a = run()
    expect(a.length).toBeGreaterThan(0)
    expect(run()).toEqual(a)
  })

  it('never leaves a lightning ball inside a solid cell', () => {
    const s = newGame(11)
    s.skills.lightning = true
    placeMine(s, 50, 50)
    s.tray = 3
    for (const a of [0.7, 2.5, 5.2]) launchBall(s, 50, 50, a, 'lightning')
    for (let n = 0; n < 4000; n++) {
      tick(s, CONFIG.PHYSICS_DT)
      for (const b of s.balls) expect(s.board.kind[idx(s.board, Math.floor(b.x), Math.floor(b.y))]).toBe(Cell.Empty)
    }
  })
})

describe('lightning ball: golden prediction', () => {
  it('never predicts a golden impact from bolts', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Golden, true)
    setCell(s, 48, 50, Cell.Violet, true)
    parked(s, 50, 50, 4)
    s.rng = lucky()
    expect(predictGoldenImpact(s, 600)).toBeNull()
    const events = fire(s)
    expect(bolts(events)).toEqual([{ type: 'bolt', fromX: 50.5, fromY: 50.5, toX: 48.5, toY: 50.5 }])
    expect(events.some((e) => e.type === 'golden')).toBe(false)
  })

  it('stepBalls reports bolt hits with their origin', () => {
    const s = playing()
    setCell(s, 52, 50, Cell.Violet, true)
    parked(s, 50, 50)
    const { collisions } = stepBalls(s.balls, s.board, lucky(), CONFIG.PHYSICS_DT)
    expect(collisions).toHaveLength(1)
    expect(collisions[0]).toMatchObject({ cx: 52, cy: 50, bolt: { fromX: 50.5, fromY: 50.5 } })
  })
})

describe('lightning ball: skills', () => {
  it('sits after the seer with its own tracks and costs', () => {
    expect(node('lightning')).toMatchObject({
      trunk: 'balls',
      name: 'Bolita rayo',
      costs: [30],
      requires: ['seer'],
      layout: { col: 5, row: 0 },
    })
    expect(node('lightning').describe(1)).toBe('No rompe: solo revela. Cerca de los bloques suelta rayos que sí rompen.')
    expect(node('speed:lightning')).toMatchObject({ costs: [8, 15, 30, 60], requires: ['lightning'], layout: { col: 5, row: -1 } })
    expect(node('bolts:lightning')).toMatchObject({ costs: [8, 15, 30, 60], requires: ['lightning'], layout: { col: 5, row: 1 } })
    expect(node('speed:lightning').name).toBe('Velocidad (rayo)')
    expect(node('bolts:lightning').name).toBe('Rayos (rayo)')
    expect([1, 2, 3, 4].map((n) => node('speed:lightning').describe(n))).toEqual([
      'Se mueve ×0,875',
      'Se mueve ×1,25',
      'Se mueve ×1,625',
      'Se mueve ×2',
    ])
    expect([1, 2, 3, 4].map((n) => node('bolts:lightning').describe(n))).toEqual([
      'Rayos más fuertes (×1,75)',
      'Rayos más fuertes (×2,5)',
      'Hasta 5 rayos',
      'Hasta 6 rayos',
    ])
    expect(isUnlocked(defaultSkills(), 'lightning')).toBe(false)
    expect(isUnlocked({ ...defaultSkills(), seer: true }, 'lightning')).toBe(true)
  })

  it('refuses a lightning ball without the skill', () => {
    const s = playing()
    s.skills.seer = true
    expect(launchBall(s, 5, 5, 0, 'lightning')).toBe(false)
    expect(s.balls).toHaveLength(0)
    expect(s.tray).toBe(5)
  })

  it('launches with zero damage, half speed and its bolt level', () => {
    const s = playing()
    s.skills.lightning = true
    s.skills.bolts.lightning = 3
    s.skills.speed.red = 4
    s.skills.strength.red = 4
    expect(launchBall(s, 5, 5, 0, 'lightning')).toBe(true)
    const [ball] = s.balls
    expect(ball.kind).toBe('lightning')
    expect([ball.damage, ball.strength]).toEqual([0, 0])
    expect([ball.boltDamage, ball.boltCount, ball.boltTimer]).toEqual([10, 5, 0])
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 0.5)
  })

  it('moves at 0.5 + 0.375 per speed level', () => {
    for (const [level, mult] of [
      [1, 0.875],
      [2, 1.25],
      [3, 1.625],
      [4, 2],
    ]) {
      const s = playing()
      s.skills.lightning = true
      s.skills.speed.lightning = level
      launchBall(s, 5, 5, 0, 'lightning')
      expect(Math.hypot(s.balls[0].vx, s.balls[0].vy)).toBeCloseTo(CONFIG.BALL_SPEED * mult)
    }
  })

  it('buying Rayos and Velocidad updates flying lightning balls only', () => {
    const s = playing()
    s.skills.lightning = true
    s.coins = 500
    const flying = lightning(s, 5, 5, 0, CONFIG.BALL_SPEED * 0.5)
    const red = makeBall(s.nextBallId++, 5, 6, 0, CONFIG.BALL_SPEED)
    s.balls.push(red)
    expect(buySkill(s, 'bolts:lightning')).toBe(true)
    expect([flying.boltDamage, flying.boltCount]).toEqual([7, 4])
    for (let n = 0; n < 3; n++) expect(buySkill(s, 'bolts:lightning')).toBe(true)
    expect([flying.boltDamage, flying.boltCount]).toEqual([10, 6])
    expect([red.boltDamage, red.boltCount]).toEqual([0, 0])
    expect(buySkill(s, 'speed:lightning')).toBe(true)
    expect(Math.hypot(flying.vx, flying.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 0.875)
    expect(Math.hypot(red.vx, red.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(flying.damage).toBe(0)
  })
})
