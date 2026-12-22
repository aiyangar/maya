import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import type { GameEvent } from '../../src/core/events'
import { buySkill, launchBall, newGame, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { pointsForDrop } from '../../src/core/progress'
import { Cell } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'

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

function seer(s: GameState, x: number, y: number, angle: number, sight = CONFIG.SEER_SIGHT_RADIUS) {
  const ball = makeBall(s.nextBallId++, x, y, angle, CONFIG.BALL_SPEED, CONFIG.SEER_DAMAGE, 'seer', sight)
  s.balls.push(ball)
  return ball
}

function stepUntil(s: GameState, done: (events: GameEvent[]) => boolean, limit = 2000): GameEvent[] {
  for (let n = 0; n < limit; n++) {
    const events = tick(s, CONFIG.PHYSICS_DT)
    if (done(events)) return events
  }
  throw new Error('condition never met')
}

const hasSight = (events: GameEvent[]) => events.some((e) => e.type === 'sight')
const hasContact = (events: GameEvent[]) => events.some((e) => e.type === 'hit' || e.type === 'drop' || e.type === 'break')

describe('seer ball: reveal before hit', () => {
  it('reveals and damages a hidden coloured cell on the first contact, then two hits drop a colour', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Orange)
    seer(s, 10, 10, 0)
    const first = stepUntil(s, hasContact)
    const i = idx(s.board, 12, 10)
    expect(first).toContainEqual({ type: 'sight', x: 12, y: 10, radius: CONFIG.SEER_SIGHT_RADIUS })
    expect(first).toContainEqual({ type: 'hit', x: 12, y: 10, colour: Cell.Orange })
    expect(first.findIndex((e) => e.type === 'sight')).toBeLessThan(first.findIndex((e) => e.type === 'hit'))
    expect(s.board.revealed[i]).toBe(1)
    expect([s.board.kind[i], s.board.hits[i]]).toEqual([Cell.Orange, 2])
    expect(s.stats.score).toBe(0)

    const second = stepUntil(s, hasContact)
    expect(second).toContainEqual({ type: 'drop', x: 12, y: 10, colour: Cell.Orange })
    expect([s.board.kind[i], s.board.hits[i]]).toEqual([Cell.Red, 0])
    expect(s.stats.score).toBe(pointsForDrop(Cell.Orange, Cell.Red))
  })

  it('reveals a hidden golden in the radius without breaking it; a later direct hit breaks it', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Red)
    setCell(s, 12, 13, Cell.Golden)
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasSight)
    const g = idx(s.board, 12, 13)
    expect(events).toContainEqual({ type: 'goldenRevealed', x: 12, y: 13 })
    expect(events.some((e) => e.type === 'golden' || e.type === 'levelComplete')).toBe(false)
    expect([s.board.kind[g], s.board.revealed[g]]).toEqual([Cell.Golden, 1])
    expect(s.goldenFound).toBe(false)

    s.balls = []
    seer(s, 12, 16, -Math.PI / 2)
    const hit = stepUntil(s, (ev) => ev.some((e) => e.type === 'golden'))
    expect(hit).toContainEqual({ type: 'golden', x: 12, y: 13 })
    expect(hit).toContainEqual({ type: 'levelComplete' })
    expect(s.board.kind[g]).toBe(Cell.Empty)
  })

  it('only reveals a hidden golden it hits directly; the next direct hit breaks it', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Golden)
    setCell(s, 14, 10, Cell.Silver)
    seer(s, 10, 10, 0)
    const first = stepUntil(s, hasSight)
    const g = idx(s.board, 12, 10)
    expect(first.filter((e) => e.type === 'goldenRevealed')).toEqual([{ type: 'goldenRevealed', x: 12, y: 10 }])
    expect(first).toContainEqual({ type: 'silverRevealed', x: 14, y: 10 })
    expect(first.some((e) => e.type === 'golden' || e.type === 'levelComplete')).toBe(false)
    expect([s.board.kind[g], s.board.revealed[g], s.board.hits[g]]).toEqual([Cell.Golden, 1, 0])
    expect(s.goldenFound).toBe(false)

    const second = stepUntil(s, (ev) => ev.some((e) => e.type === 'golden'))
    expect(second).toContainEqual({ type: 'golden', x: 12, y: 10 })
    expect(second).toContainEqual({ type: 'levelComplete' })
    expect(second.some((e) => e.type === 'goldenRevealed')).toBe(false)
    expect(s.board.kind[g]).toBe(Cell.Empty)
  })

  it('reveals and breaks a hidden silver it hits directly in the same contact', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Silver)
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasSight)
    const types = events.map((e) => e.type)
    expect(types.indexOf('silverRevealed')).toBeLessThan(types.indexOf('silver'))
    expect(s.coins).toBe(1)
    expect(s.board.kind[idx(s.board, 12, 10)]).toBe(Cell.Empty)
  })

  it('emits glyphRevealed for a white piece that lies fully inside the radius', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Red)
    const piece: number[] = []
    for (let y = 11; y <= 13; y++) {
      for (let x = 14; x <= 16; x++) {
        setCell(s, x, y, Cell.White)
        piece.push(idx(s.board, x, y))
      }
    }
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasSight)
    const glyphs = events.filter((e) => e.type === 'glyphRevealed')
    expect(glyphs).toHaveLength(1)
    expect([...(glyphs[0] as { cells: number[] }).cells].sort((a, b) => a - b)).toEqual(piece)
    for (const i of piece) expect(s.board.revealed[i]).toBe(1)
  })

  it('does not complete a white piece that reaches outside the radius', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Red)
    for (let x = 14; x <= 20; x++) setCell(s, x, 10, Cell.White)
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasSight)
    expect(events.some((e) => e.type === 'glyphRevealed')).toBe(false)
    expect(s.board.revealed[idx(s.board, 17, 10)]).toBe(1)
    expect(s.board.revealed[idx(s.board, 18, 10)]).toBe(0)
  })

  it('reveals silver in the radius with silverRevealed and pays nothing until it breaks', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Red)
    setCell(s, 14, 12, Cell.Silver)
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasSight)
    const sv = idx(s.board, 14, 12)
    expect(events).toContainEqual({ type: 'silverRevealed', x: 14, y: 12 })
    expect(events.some((e) => e.type === 'silver')).toBe(false)
    expect(s.coins).toBe(0)
    expect(s.stats.score).toBe(0)
    expect([s.board.kind[sv], s.board.revealed[sv]]).toEqual([Cell.Silver, 1])

    s.balls = []
    seer(s, 14, 16, -Math.PI / 2)
    stepUntil(s, (ev) => ev.some((e) => e.type === 'silver'))
    expect(s.coins).toBe(1)
  })

  it('emits no sight event for a contact that reveals nothing', () => {
    const s = playing()
    setCell(s, 12, 10, Cell.Red, true)
    seer(s, 10, 10, 0)
    const events = stepUntil(s, hasContact)
    expect(hasSight(events)).toBe(false)
  })

  it('emits no sight event on edge bounces', () => {
    const s = playing()
    seer(s, 50, 50, 0)
    let events: GameEvent[] = []
    for (let n = 0; n < 600; n++) events = events.concat(tick(s, CONFIG.PHYSICS_DT))
    expect(events.some((e) => e.type === 'edge')).toBe(true)
    expect(events.some((e) => e.type === 'sight')).toBe(false)
  })
})

describe('seer ball: skills', () => {
  it('refuses a seer without the skill', () => {
    const s = playing()
    s.skills.rook = true
    expect(launchBall(s, 5, 5, 0, 'seer')).toBe(false)
    expect(s.balls).toHaveLength(0)
    expect(s.tray).toBe(5)
  })

  it('launches with 2-quarter damage, its own speed level and its sight radius', () => {
    const s = playing()
    s.skills.seer = true
    s.skills.speed.seer = 1
    s.skills.sight.seer = 2
    s.skills.speed.red = 4
    s.skills.strength.red = 4
    expect(launchBall(s, 5, 5, 0, 'seer')).toBe(true)
    const [ball] = s.balls
    expect(ball.kind).toBe('seer')
    expect([ball.damage, ball.strength]).toEqual([2, 2])
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
    expect(ball.sight).toBe(7.5)
  })

  it('buying Videncia widens the radius of flying seers only', () => {
    const s = playing()
    s.skills.seer = true
    s.coins = 100
    const flying = seer(s, 5, 5, 0)
    s.balls.push(makeBall(s.nextBallId++, 5, 6, 0, CONFIG.BALL_SPEED))
    expect(buySkill(s, 'sight:seer')).toBe(true)
    expect(buySkill(s, 'sight:seer')).toBe(true)
    expect(flying.sight).toBe(7.5)
    expect(s.balls[1].sight).toBe(0)
    expect(buySkill(s, 'speed:seer')).toBe(true)
    expect(Math.hypot(flying.vx, flying.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
    expect(flying.damage).toBe(CONFIG.SEER_DAMAGE)
  })

  it('uses the bought radius on contact', () => {
    const s = playing()
    s.skills.seer = true
    s.skills.sight.seer = 4
    setCell(s, 12, 10, Cell.Red)
    setCell(s, 12, 20, Cell.Blue)
    setCell(s, 12, 21, Cell.Blue)
    expect(launchBall(s, 10, 10, 0, 'seer')).toBe(true)
    const events = stepUntil(s, hasSight)
    expect(events).toContainEqual({ type: 'sight', x: 12, y: 10, radius: 10 })
    expect(s.board.revealed[idx(s.board, 12, 20)]).toBe(1)
    expect(s.board.revealed[idx(s.board, 12, 21)]).toBe(0)
  })
})
