import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { buySkill, collectBall, launchBall, newGame, nextLevel, placeMine, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { numeralMask } from '../../src/core/numerals'
import { fibThreshold } from '../../src/core/progress'
import { Cell } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'

function setCell(s: GameState, x: number, y: number, kind: number) {
  s.board.kind[idx(s.board, x, y)] = kind
}

function playing(): GameState {
  const s = newGame(1)
  s.board = createBoard(CONFIG.BOARD_SIZE)
  s.phase = 'playing'
  s.tray = 5
  return s
}

// Ball in cell (10,10) flying right at a target in (12,10).
function aimAt(s: GameState, kind: number) {
  setCell(s, 12, 10, kind)
  s.balls.push(makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED))
}

function runUntil(s: GameState, done: () => boolean) {
  const events = []
  for (let i = 0; i < 100 && !done(); i++) events.push(...tick(s, 0.05))
  return events
}

describe('newGame', () => {
  it('starts at level 0 in placingMine with defaults', () => {
    const s = newGame(7)
    expect(s.level).toBe(0)
    expect(s.phase).toBe('placingMine')
    expect(s.tray).toBe(0)
    expect(s.coins).toBe(0)
    expect(s.skills).toEqual({ collect: false })
    expect(s.nextBallId).toBe(1)
    expect(s.time).toBe(0)
  })

  it('is plain serializable data', () => {
    const s = newGame(7)
    expect(() => JSON.stringify(s)).not.toThrow()
  })

  it('starts a chosen level in placingMine with carried progress', () => {
    const s = newGame(7, 5, { coins: 4, skills: { collect: true }, lifetimeScore: 120 })
    expect(s.level).toBe(5)
    expect(s.phase).toBe('placingMine')
    expect(s.tray).toBe(0)
    expect(s.coins).toBe(4)
    expect(s.skills).toEqual({ collect: true })
    expect(s.lifetimeScore).toBe(120)
  })

  it('builds the chosen level board from its numerals', () => {
    const s = newGame(7, 5, { coins: 0, skills: { collect: false }, lifetimeScore: 0 })
    const mask = numeralMask(5, CONFIG.BOARD_SIZE)
    for (let i = 0; i < mask.length; i++) {
      expect(s.board.kind[i] === Cell.White).toBe(mask[i] === 1)
    }
  })

  it('copies carried skills instead of aliasing them', () => {
    const skills = { collect: false }
    const s = newGame(7, 5, { coins: 0, skills, lifetimeScore: 0 })
    s.skills.collect = true
    expect(skills.collect).toBe(false)
  })

  it('throws for a level outside 0..MAX_LEVEL', () => {
    expect(() => newGame(7, -1)).toThrow(RangeError)
    expect(() => newGame(7, CONFIG.MAX_LEVEL + 1)).toThrow(RangeError)
  })
})

describe('placeMine', () => {
  it('detonates, places golden, sets tray 1 and phase playing', () => {
    const s = newGame(3)
    const events = placeMine(s, 50, 50)
    expect(events[0].type).toBe('mine')
    expect(s.phase).toBe('playing')
    expect(s.tray).toBe(1)
    expect(s.stats.score).toBeGreaterThan(0)
    expect(s.stats.ballDestroyed).toBe(0)
    let golden = 0
    for (const k of s.board.kind) if (k === Cell.Golden) golden++
    expect(golden).toBe(1)
  })

  it('returns [] outside placingMine', () => {
    const s = playing()
    expect(placeMine(s, 50, 50)).toEqual([])
    expect(s.tray).toBe(5)
  })

  it('awards coins for silver destroyed and reveals nearby silver', () => {
    const s = newGame(1)
    s.board = createBoard(CONFIG.BOARD_SIZE)
    for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) setCell(s, x, y, Cell.Violet)
    setCell(s, 50, 50, Cell.Silver)
    setCell(s, 55, 50, Cell.Silver)
    const events = placeMine(s, 50, 50)
    expect(s.coins).toBe(1)
    expect(events.filter((e) => e.type === 'silverRevealed')).toHaveLength(1)
    expect(s.board.revealed[idx(s.board, 55, 50)]).toBe(1)
  })
})

describe('launchBall', () => {
  it('fails before the mine is placed', () => {
    const s = newGame(1)
    s.tray = 1
    expect(launchBall(s, 0, 0, 0)).toBe(false)
  })

  it('fails on a non-open cell', () => {
    const s = playing()
    setCell(s, 5, 5, Cell.Red)
    expect(launchBall(s, 5, 5, 0)).toBe(false)
    expect(s.balls).toHaveLength(0)
    expect(s.tray).toBe(5)
  })

  it('fails with an empty tray', () => {
    const s = playing()
    s.tray = 0
    expect(launchBall(s, 5, 5, 0)).toBe(false)
  })

  it('launches a ball and decrements the tray', () => {
    const s = playing()
    expect(launchBall(s, 5, 5, 0)).toBe(true)
    expect(s.tray).toBe(4)
    expect(s.balls).toHaveLength(1)
    expect(s.balls[0].x).toBe(5.5)
    expect(s.nextBallId).toBe(2)
  })
})

describe('tick', () => {
  it('does nothing outside playing', () => {
    const s = newGame(1)
    expect(tick(s, 1)).toEqual([])
    expect(s.time).toBe(0)
  })

  it('clamps dt to MAX_FRAME_DT', () => {
    const s = playing()
    tick(s, 5)
    expect(s.time).toBeCloseTo(CONFIG.MAX_FRAME_DT, 6)
  })

  it('does not lose steps to float drift', () => {
    const s = playing()
    for (let i = 0; i < 60; i++) tick(s, 1 / 60)
    expect(s.time).toBeCloseTo(1, 6)
  })

  it('emits an edge event per wall bounce', () => {
    const s = playing()
    s.balls.push(makeBall(1, 1, 50, Math.PI, CONFIG.BALL_SPEED))
    const events = runUntil(s, () => false).filter((e) => e.type === 'edge')
    expect(events.length).toBeGreaterThan(0)
  })

  it('emits break, scores, and awards a ball on the Fibonacci threshold', () => {
    const s = playing()
    s.tray = 0
    aimAt(s, Cell.Red)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    expect(events.some((e) => e.type === 'break' && e.colour === Cell.Red)).toBe(true)
    expect(s.stats.score).toBe(4)
    expect(fibThreshold(0)).toBe(1)
    expect(events.filter((e) => e.type === 'ballEarned')).toHaveLength(1)
    expect(s.tray).toBe(1)
  })

  it('emits hit for a multi-hit colour without destroying it', () => {
    const s = playing()
    aimAt(s, Cell.Orange)
    const events = runUntil(s, () => s.board.hits[idx(s.board, 12, 10)] > 0)
    expect(events.some((e) => e.type === 'hit' && e.colour === Cell.Orange)).toBe(true)
    expect(s.stats.score).toBe(3)
  })

  it('scores 8 per violet hit including the drop, then 7 for indigo', () => {
    const s = playing()
    aimAt(s, Cell.Violet)
    const scores: number[] = []
    for (let i = 0; i < 2000 && scores.length < 9; i++) {
      const before = s.stats.score
      tick(s, 0.05)
      if (s.stats.score !== before) scores.push(s.stats.score - before)
    }
    expect(scores).toEqual([8, 8, 8, 8, 8, 8, 8, 8, 7])
  })

  it('placeMine scores n+1 per destroyed colour and nothing for silver', () => {
    const s = newGame(3)
    s.board = createBoard(CONFIG.BOARD_SIZE)
    const kinds = [1, 2, 3, 4, 5, 6, 7, Cell.Silver, 1]
    let k = 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setCell(s, 50 + dx, 50 + dy, kinds[k++])
    setCell(s, 10, 10, Cell.Red)
    placeMine(s, 50, 50)
    expect(s.stats.score).toBe(2 + 3 + 4 + 5 + 6 + 7 + 8 + 0 + 2)
    expect(s.stats.ballDestroyed).toBe(0)
  })

  it('emits white without scoring', () => {
    const s = playing()
    aimAt(s, Cell.White)
    const events = runUntil(s, () => false)
    expect(events.some((e) => e.type === 'white')).toBe(true)
    expect(s.stats.score).toBe(0)
  })

  it('hidden silver needs a reveal hit first, then a second hit awards a coin', () => {
    const s = playing()
    aimAt(s, Cell.Silver)
    const events = runUntil(s, () => s.coins > 0)
    const revealAt = events.findIndex((e) => e.type === 'silverRevealed')
    const breakAt = events.findIndex((e) => e.type === 'silver')
    expect(revealAt).toBeGreaterThanOrEqual(0)
    expect(breakAt).toBeGreaterThan(revealAt)
    expect(s.coins).toBe(1)
    expect(events.some((e) => e.type === 'silver')).toBe(true)
  })

  it('reveals silver near a destroyed cell', () => {
    const s = playing()
    aimAt(s, Cell.Red)
    setCell(s, 20, 10, Cell.Silver)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    expect(events.filter((e) => e.type === 'silverRevealed')).toHaveLength(1)
  })

  it('golden completes the level once and play continues', () => {
    const s = playing()
    aimAt(s, Cell.Golden)
    const events = runUntil(s, () => s.goldenFound)
    const revealIdx = events.findIndex((e) => e.type === 'goldenRevealed')
    const goldenIdx = events.findIndex((e) => e.type === 'golden')
    expect(revealIdx).toBeGreaterThanOrEqual(0)
    expect(goldenIdx).toBeGreaterThan(revealIdx)
    expect(events.filter((e) => e.type === 'goldenRevealed')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'golden')).toHaveLength(1)
    expect(events.findIndex((e) => e.type === 'levelComplete')).toBeGreaterThan(goldenIdx)
    expect(s.stats.score).toBe(0)
    expect(events.filter((e) => e.type === 'levelComplete')).toHaveLength(1)
    expect(s.phase).toBe('playing')
    const x = s.balls[0].x
    tick(s, 0.05)
    expect(s.balls[0].x).not.toBe(x)
  })

  it('the reveal hit scores nothing and does not complete the level', () => {
    const s = playing()
    aimAt(s, Cell.Golden)
    const events = runUntil(s, () => s.board.revealed[idx(s.board, 12, 10)] === 1)
    expect(events.some((e) => e.type === 'goldenRevealed')).toBe(true)
    expect(events.some((e) => e.type === 'golden' || e.type === 'levelComplete')).toBe(false)
    expect(s.stats.score).toBe(0)
    expect(s.goldenFound).toBe(false)
  })

  it('levelComplete is emitted only the first time golden is broken', () => {
    const s = playing()
    s.goldenFound = true
    aimAt(s, Cell.Golden)
    const events = runUntil(s, () => false)
    expect(events.some((e) => e.type === 'golden')).toBe(true)
    expect(events.some((e) => e.type === 'levelComplete')).toBe(false)
  })
})

describe('skills', () => {
  it('buySkill needs COLLECT_COST coins', () => {
    const s = playing()
    s.coins = 2
    expect(buySkill(s, 'collect')).toBe(false)
    s.coins = 3
    expect(buySkill(s, 'collect')).toBe(true)
    expect(s.coins).toBe(0)
    expect(s.skills.collect).toBe(true)
  })

  it('buySkill fails if already owned', () => {
    const s = playing()
    s.coins = 10
    s.skills.collect = true
    expect(buySkill(s, 'collect')).toBe(false)
    expect(s.coins).toBe(10)
  })

  it('collectBall requires the skill', () => {
    const s = playing()
    s.balls.push(makeBall(1, 5, 5, 0, 1))
    expect(collectBall(s, 1)).toBe(false)
  })

  it('collectBall removes the ball, refunds the tray and enforces the cooldown', () => {
    const s = playing()
    s.skills.collect = true
    s.tray = 0
    s.time = 100
    s.balls.push(makeBall(1, 5, 5, 0, 1), makeBall(2, 5, 6, 0, 1), makeBall(3, 5, 7, 0, 1))
    expect(collectBall(s, 1)).toBe(true)
    expect(s.tray).toBe(1)
    expect(s.balls.map((b) => b.id)).toEqual([2, 3])
    expect(s.collectReadyAt).toBe(100 + CONFIG.COLLECT_COOLDOWN_S)
    s.time = 129
    expect(collectBall(s, 2)).toBe(false)
    s.time = 130
    expect(collectBall(s, 2)).toBe(true)
  })

  it('collectBall fails for an unknown ball', () => {
    const s = playing()
    s.skills.collect = true
    expect(collectBall(s, 99)).toBe(false)
  })
})

describe('nextLevel', () => {
  it('is a no-op until golden is found', () => {
    const s = playing()
    nextLevel(s)
    expect(s.level).toBe(0)
    expect(s.phase).toBe('playing')
  })

  it('advances to the next level keeping coins and skills', () => {
    const s = playing()
    s.level = 3
    s.goldenFound = true
    s.coins = 4
    s.skills.collect = true
    s.stats.score = 50
    s.lifetimeScore = 10
    s.balls.push(makeBall(1, 5, 5, 0, 1))
    s.time = 77
    nextLevel(s)
    expect(s.level).toBe(4)
    expect(s.phase).toBe('placingMine')
    expect(s.tray).toBe(0)
    expect(s.balls).toEqual([])
    expect(s.coins).toBe(4)
    expect(s.skills.collect).toBe(true)
    expect(s.lifetimeScore).toBe(60)
    expect(s.stats.score).toBe(0)
    expect(s.goldenFound).toBe(false)
    expect(s.collectReadyAt).toBe(77)
  })

  it('finishes after the last level', () => {
    const s = playing()
    s.level = CONFIG.MAX_LEVEL
    s.goldenFound = true
    s.stats.score = 5
    nextLevel(s)
    expect(s.phase).toBe('finished')
    expect(s.level).toBe(CONFIG.MAX_LEVEL)
    expect(s.lifetimeScore).toBe(5)
  })

  it('is idempotent once finished', () => {
    const s = playing()
    s.level = CONFIG.MAX_LEVEL
    s.goldenFound = true
    s.stats.score = 5
    nextLevel(s)
    nextLevel(s)
    expect(s.lifetimeScore).toBe(5)
  })
})
