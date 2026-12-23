import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { buySkill, collectRandomBall, launchBall, newGame, placeMine, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { defaultSkills, nextCost } from '../../src/core/skills'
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
    expect(s.skills).toEqual(defaultSkills())
    expect(s.nextBallId).toBe(1)
    expect(s.time).toBe(0)
  })

  it('is plain serializable data', () => {
    const s = newGame(7)
    expect(() => JSON.stringify(s)).not.toThrow()
  })

  it('starts a chosen level in placingMine with carried progress', () => {
    const skills = { ...defaultSkills(), speed: { red: 1, piercing: 0, explosive: 0, rook: 0, seer: 0, lightning: 0 }, collect: true }
    const s = newGame(7, 5, { coins: 4, skills })
    expect(s.level).toBe(5)
    expect(s.phase).toBe('placingMine')
    expect(s.tray).toBe(0)
    expect(s.coins).toBe(4)
    expect(s.skills).toEqual({ ...defaultSkills(), speed: { red: 1, piercing: 0, explosive: 0, rook: 0, seer: 0, lightning: 0 }, collect: true })
  })

  it('builds the chosen level board from its numerals', () => {
    const s = newGame(7, 5, { coins: 0, skills: defaultSkills() })
    const mask = numeralMask(5, CONFIG.BOARD_SIZE)
    for (let i = 0; i < mask.length; i++) {
      expect(s.board.kind[i] === Cell.White).toBe(mask[i] === 1)
    }
  })

  it('copies carried skills instead of aliasing them', () => {
    const skills = defaultSkills()
    const s = newGame(7, 5, { coins: 0, skills })
    s.skills.collect = true
    s.skills.speed.red = 2
    expect(skills.collect).toBe(false)
    expect(skills.speed.red).toBe(0)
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

  it('launches a red ball with damage and speed following the skill levels', () => {
    const s = playing()
    s.skills.strength.red = 2
    s.skills.speed.red = 1
    launchBall(s, 5, 5, 0)
    expect(s.balls[0].damage).toBe(10)
    expect(Math.hypot(s.balls[0].vx, s.balls[0].vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
  })

  it('launches a red ball by default', () => {
    const s = playing()
    launchBall(s, 5, 5, 0)
    expect(s.balls[0].kind).toBe('red')
  })

  it('refuses a piercing ball without the skill', () => {
    const s = playing()
    expect(launchBall(s, 5, 5, 0, 'piercing')).toBe(false)
    expect(s.balls).toHaveLength(0)
    expect(s.tray).toBe(5)
  })

  it('refuses an explosive ball without the skill', () => {
    const s = playing()
    expect(launchBall(s, 5, 5, 0, 'explosive')).toBe(false)
    expect(s.tray).toBe(5)
  })

  it('launches a piercing ball at base speed with full strength once unlocked', () => {
    const s = playing()
    s.skills.piercing = true
    s.skills.speed.red = 2
    s.skills.strength.red = 3
    expect(launchBall(s, 5, 5, 0, 'piercing')).toBe(true)
    const b = s.balls[0]
    expect(b.kind).toBe('piercing')
    expect(b.strength).toBe(CONFIG.PIERCING_STRENGTH)
    expect(b.damage).toBe(CONFIG.PIERCING_STRENGTH)
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(s.tray).toBe(4)
  })

  it('launches piercing and explosive balls following their own skill levels', () => {
    const s = playing()
    s.skills.piercing = true
    s.skills.explosive = true
    s.skills.strength.piercing = 1
    s.skills.speed.piercing = 2
    s.skills.strength.explosive = 3
    s.skills.speed.explosive = 1
    launchBall(s, 5, 5, 0, 'piercing')
    launchBall(s, 5, 6, 0, 'explosive')
    const [p, e] = s.balls
    expect(p.damage).toBe(11)
    expect(p.strength).toBe(11)
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 2.5)
    expect(e.damage).toBe(13)
    expect(Math.hypot(e.vx, e.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
  })

  it('refuses a rook ball without the skill', () => {
    const s = playing()
    s.skills.explosive = true
    expect(launchBall(s, 5, 5, 0, 'rook')).toBe(false)
    expect(s.balls).toHaveLength(0)
    expect(s.tray).toBe(5)
  })

  it('launches a rook ball snapped to the nearest axis following its own skill levels', () => {
    const s = playing()
    s.skills.rook = true
    s.skills.strength.rook = 2
    s.skills.speed.rook = 1
    s.skills.strength.red = 4
    s.skills.speed.red = 4
    expect(launchBall(s, 5, 5, (46 * Math.PI) / 180, 'rook')).toBe(true)
    expect(launchBall(s, 5, 6, (44 * Math.PI) / 180, 'rook')).toBe(true)
    const [up, right] = s.balls
    expect(up.kind).toBe('rook')
    expect(up.damage).toBe(10)
    expect(up.strength).toBe(10)
    expect([up.vx, up.vy]).toEqual([0, CONFIG.BALL_SPEED * 1.75])
    expect([right.vx, right.vy]).toEqual([CONFIG.BALL_SPEED * 1.75, 0])
    expect(s.tray).toBe(3)
  })

  it('launches an explosive ball at base speed with explosive damage once unlocked', () => {
    const s = playing()
    s.skills.explosive = true
    s.skills.speed.red = 2
    s.skills.strength.red = 3
    expect(launchBall(s, 5, 5, 0, 'explosive')).toBe(true)
    const b = s.balls[0]
    expect(b.kind).toBe('explosive')
    expect(b.damage).toBe(CONFIG.EXPLOSIVE_DAMAGE)
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(s.tray).toBe(4)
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

  it('clamps dt to a caller-provided max', () => {
    const s = playing()
    tick(s, 5, 2.5)
    expect(s.time).toBeCloseTo(2.5, 6)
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
    const events = runUntil(s, () => s.board.revealed[idx(s.board, 12, 10)] === 1)
    expect(events.some((e) => e.type === 'hit' && e.colour === Cell.Orange)).toBe(true)
    expect(s.stats.score).toBe(3)
  })

  it('scores n+1 of the colour before each hit as a violet is peeled down', () => {
    const s = playing()
    aimAt(s, Cell.Violet)
    const scores: number[] = []
    for (let i = 0; i < 2000 && scores.length < 8; i++) {
      const before = s.stats.score
      tick(s, 0.05)
      if (s.stats.score !== before) scores.push(s.stats.score - before)
    }
    expect(scores).toEqual([8, 8, 7, 6, 5, 4, 3, 2])
  })

  it('a red ball with 12 quarters drops three colours on a revealed violet', () => {
    const s = playing()
    aimAt(s, Cell.Violet)
    s.balls[0].damage = 12
    s.board.revealed[idx(s.board, 12, 10)] = 1
    runUntil(s, () => s.stats.score > 0)
    expect(s.stats.score).toBe(8 + 7 + 6)
  })

  it('7-quarter hits score exactly the colours they peel off a revealed violet', () => {
    const s = playing()
    aimAt(s, Cell.Violet)
    s.balls[0].damage = 7
    s.board.revealed[idx(s.board, 12, 10)] = 1
    const scores: number[] = []
    for (let i = 0; i < 2000 && s.board.kind[idx(s.board, 12, 10)] !== Cell.Empty; i++) {
      const before = s.stats.score
      tick(s, 0.05)
      if (s.stats.score !== before) scores.push(s.stats.score - before)
    }
    expect(scores).toEqual([8, 7 + 6, 5 + 4, 3 + 2])
  })

  it('a partial hit emits hit but scores nothing until a colour is peeled', () => {
    const s = playing()
    aimAt(s, Cell.Red)
    s.balls[0].damage = 3
    s.board.revealed[idx(s.board, 12, 10)] = 1
    const events = runUntil(s, () => s.board.hits[idx(s.board, 12, 10)] > 0)
    expect(events.some((e) => e.type === 'hit' && e.colour === Cell.Red)).toBe(true)
    expect(s.stats.score).toBe(0)
    runUntil(s, () => s.board.kind[idx(s.board, 12, 10)] === Cell.Empty)
    expect(s.stats.score).toBe(2)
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

  it('emits glyphRevealed with the interior when a ball reveals the last perimeter cell', () => {
    const s = playing()
    for (let y = 9; y <= 11; y++) for (let x = 12; x <= 14; x++) setCell(s, x, y, Cell.White)
    for (let y = 9; y <= 11; y++) {
      for (let x = 12; x <= 14; x++) {
        if (x !== 12 || y !== 10) s.board.revealed[idx(s.board, x, y)] = 1
      }
    }
    s.board.revealed[idx(s.board, 13, 10)] = 0
    s.balls.push(makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED))
    const events = runUntil(s, () => false)
    const glyph = events.filter((e) => e.type === 'glyphRevealed')
    expect(glyph).toEqual([{ type: 'glyphRevealed', cells: [idx(s.board, 13, 10)] }])
    expect(s.board.revealed[idx(s.board, 13, 10)]).toBe(1)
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
  })

  it('breaking the golden pays its coin reward', () => {
    const s = playing()
    const before = s.coins
    aimAt(s, Cell.Golden)
    runUntil(s, () => s.goldenFound)
    expect(s.coins - before).toBe(CONFIG.GOLDEN_COINS)
    expect(CONFIG.GOLDEN_COINS).toBe(20)
    expect(s.phase).toBe('playing')
    const x = s.balls[0].x
    tick(s, 0.05)
    expect(s.balls[0].x).not.toBe(x)
  })

  it('stops the frame at the reveal step and drops the leftover time', () => {
    const s = playing()
    aimAt(s, Cell.Golden)
    const events = tick(s, 2.5, 2.5)
    expect(events[events.length - 1].type).toBe('goldenRevealed')
    expect(events.some((e) => e.type === 'golden')).toBe(false)
    expect(s.accumulator).toBe(0)
    expect(s.time).toBeLessThan(0.5)
    expect(s.board.revealed[idx(s.board, 12, 10)]).toBe(1)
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
  it('buySkill needs the collect cost in coins', () => {
    const s = playing()
    const cost = nextCost(defaultSkills(), 'collect')!
    s.coins = cost - 1
    expect(buySkill(s, 'collect')).toBe(false)
    s.coins = cost
    expect(buySkill(s, 'collect')).toBe(true)
    expect(s.coins).toBe(0)
    expect(s.skills.collect).toBe(true)
  })

  it('buySkill deducts the cost of each level and refuses when maxed', () => {
    const s = playing()
    s.coins = 100
    expect(buySkill(s, 'strength:red')).toBe(true)
    expect(s.coins).toBe(95)
    expect(s.skills.strength.red).toBe(1)
    expect(buySkill(s, 'strength:red')).toBe(true)
    expect(s.coins).toBe(85)
    expect(buySkill(s, 'strength:red')).toBe(true)
    expect(s.coins).toBe(65)
    expect(buySkill(s, 'strength:red')).toBe(true)
    expect(s.coins).toBe(25)
    expect(s.skills.strength.red).toBe(4)
    expect(buySkill(s, 'strength:red')).toBe(false)
    expect(s.coins).toBe(25)
  })

  it('buySkill refuses when coins are insufficient for the next level', () => {
    const s = playing()
    s.skills.speed.red = 1
    s.coins = 9
    expect(buySkill(s, 'speed:red')).toBe(false)
    expect(s.skills.speed.red).toBe(1)
    expect(s.coins).toBe(9)
  })

  it('buying Fuerza updates the damage of red balls already flying', () => {
    const s = playing()
    s.balls.push(makeBall(1, 5, 5, 0, 1), makeBall(2, 5, 6, 0, 1))
    s.coins = 5
    buySkill(s, 'strength:red')
    expect(s.balls.map((b) => b.damage)).toEqual([7, 7])
  })

  it('buying Velocidad for piercing rescales only flying piercing balls', () => {
    const s = playing()
    s.skills.piercing = true
    s.balls.push(
      makeBall(1, 5, 5, 0.6, CONFIG.BALL_SPEED),
      makeBall(2, 5, 6, 0.6, CONFIG.BALL_SPEED, CONFIG.PIERCING_STRENGTH, 'piercing'),
      makeBall(3, 5, 7, 0.6, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive'),
    )
    s.coins = 8
    expect(buySkill(s, 'speed:piercing')).toBe(true)
    const [red, pierce, blast] = s.balls
    expect(Math.hypot(red.vx, red.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(Math.hypot(pierce.vx, pierce.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
    expect(Math.atan2(pierce.vy, pierce.vx)).toBeCloseTo(0.6)
    expect(Math.hypot(blast.vx, blast.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
  })

  it('buying Fuerza for piercing or explosive updates only flying balls of that kind', () => {
    const s = playing()
    s.skills.piercing = true
    s.skills.explosive = true
    s.balls.push(
      makeBall(1, 5, 5, 0, CONFIG.BALL_SPEED),
      makeBall(2, 5, 6, 0, CONFIG.BALL_SPEED, CONFIG.PIERCING_STRENGTH, 'piercing'),
      makeBall(3, 5, 7, 0, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive'),
    )
    s.balls[1].strength = 3
    s.coins = 16
    expect(buySkill(s, 'strength:piercing')).toBe(true)
    expect(s.balls.map((b) => [b.damage, b.strength])).toEqual([
      [4, 4],
      [11, 11],
      [4, 4],
    ])
    expect(buySkill(s, 'strength:explosive')).toBe(true)
    expect(s.balls.map((b) => b.damage)).toEqual([4, 11, 7])
  })

  it('buying rook tracks updates only flying rooks, keeping them on their axis', () => {
    const s = playing()
    s.skills.rook = true
    s.balls.push(
      makeBall(1, 5, 5, 0.6, CONFIG.BALL_SPEED),
      makeBall(2, 5, 6, Math.PI / 2, CONFIG.BALL_SPEED, CONFIG.BALL_DAMAGE, 'rook'),
      makeBall(3, 5, 7, 0, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive'),
    )
    s.coins = 16
    expect(buySkill(s, 'speed:rook')).toBe(true)
    expect(buySkill(s, 'strength:rook')).toBe(true)
    const [red, rookBall, blast] = s.balls
    expect([rookBall.vx, rookBall.vy]).toEqual([0, CONFIG.BALL_SPEED * 1.75])
    expect([rookBall.damage, rookBall.strength]).toEqual([7, 7])
    expect(Math.hypot(red.vx, red.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(red.damage).toBe(CONFIG.BALL_DAMAGE)
    expect(Math.hypot(blast.vx, blast.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
    expect(blast.damage).toBe(CONFIG.EXPLOSIVE_DAMAGE)
  })

  it('buying Velocidad rescales flying red balls keeping their direction', () => {
    const s = playing()
    s.balls.push(makeBall(1, 5, 5, 0.6, CONFIG.BALL_SPEED))
    s.coins = 5
    buySkill(s, 'speed:red')
    const b = s.balls[0]
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(CONFIG.BALL_SPEED * 1.75)
    expect(Math.atan2(b.vy, b.vx)).toBeCloseTo(0.6)
  })

  it('red upgrades leave flying piercing balls untouched', () => {
    const s = playing()
    s.balls.push(makeBall(1, 5, 5, 0.6, CONFIG.BALL_SPEED, CONFIG.PIERCING_STRENGTH, 'piercing'))
    s.coins = 10
    buySkill(s, 'strength:red')
    buySkill(s, 'speed:red')
    const b = s.balls[0]
    expect(b.damage).toBe(CONFIG.PIERCING_STRENGTH)
    expect(Math.hypot(b.vx, b.vy)).toBeCloseTo(CONFIG.BALL_SPEED)
  })

  it('buySkill fails if already owned', () => {
    const s = playing()
    s.coins = 10
    s.skills.collect = true
    expect(buySkill(s, 'collect')).toBe(false)
    expect(s.coins).toBe(10)
  })

  it('buySkill refuses a locked node even with enough coins', () => {
    const s = playing()
    s.coins = 100
    expect(buySkill(s, 'explosive')).toBe(false)
    expect(buySkill(s, 'speed:piercing')).toBe(false)
    expect(s.coins).toBe(100)
    expect(s.skills).toEqual(defaultSkills())
  })

  it('collectRandomBall requires the skill', () => {
    const s = playing()
    s.balls.push(makeBall(1, 5, 5, 0, 1))
    expect(collectRandomBall(s, 100)).toBeNull()
    expect(s.balls).toHaveLength(1)
  })

  it('collectRandomBall refuses when there are no balls', () => {
    const s = playing()
    s.skills.collect = true
    expect(collectRandomBall(s, 100)).toBeNull()
    expect(s.collectReadyAtReal).toBe(0)
  })

  it('collectRandomBall refuses outside the playing phase', () => {
    const s = newGame(1)
    s.skills.collect = true
    s.balls.push(makeBall(1, 5, 5, 0, 1))
    expect(collectRandomBall(s, 100)).toBeNull()
  })

  it('collectRandomBall removes exactly one ball, adds one to the tray and starts the cooldown', () => {
    const s = playing()
    s.skills.collect = true
    s.tray = 0
    s.balls.push(makeBall(1, 5, 5, 0, 1), makeBall(2, 5, 6, 0, 1), makeBall(3, 5, 7, 0, 1))
    const id = collectRandomBall(s, 100)
    expect([1, 2, 3]).toContain(id)
    expect(s.balls).toHaveLength(2)
    expect(s.balls.map((b) => b.id)).not.toContain(id)
    expect(s.tray).toBe(1)
    expect(s.collectReadyAtReal).toBe(100 + CONFIG.COLLECT_COOLDOWN_S)
  })

  it('collectRandomBall enforces the cooldown on the supplied real clock', () => {
    const s = playing()
    s.skills.collect = true
    s.balls.push(makeBall(1, 5, 5, 0, 1), makeBall(2, 5, 6, 0, 1))
    expect(collectRandomBall(s, 100)).not.toBeNull()
    expect(collectRandomBall(s, 100 + CONFIG.COLLECT_COOLDOWN_S - 0.5)).toBeNull()
    expect(collectRandomBall(s, 100 + CONFIG.COLLECT_COOLDOWN_S)).not.toBeNull()
  })

  it('collectRandomBall cooldown is not shortened by game time advancing', () => {
    const s = playing()
    s.skills.collect = true
    s.balls.push(makeBall(1, 5, 5, 0, 1), makeBall(2, 5, 6, 0, 1))
    collectRandomBall(s, 100)
    s.time += 1000
    expect(collectRandomBall(s, 101)).toBeNull()
  })

  it('collectRandomBall is deterministic for a given seed', () => {
    const pick = () => {
      const s = playing()
      s.skills.collect = true
      for (let i = 1; i <= 10; i++) s.balls.push(makeBall(i, 5, 5, 0, 1))
      return collectRandomBall(s, 0)
    }
    expect(pick()).toBe(pick())
  })
})

describe('explosive ball in play', () => {
  function explosiveAt(s: GameState) {
    s.balls.push(makeBall(s.nextBallId++, 10, 10, 0, CONFIG.BALL_SPEED, CONFIG.EXPLOSIVE_DAMAGE, 'explosive'))
  }

  function reveal(s: GameState, x: number, y: number, kind: number) {
    setCell(s, x, y, kind)
    s.board.revealed[idx(s.board, x, y)] = 1
  }

  it('pays a coin for a revealed silver neighbour and emits one blast at the contact cell', () => {
    const s = playing()
    reveal(s, 12, 10, Cell.Red)
    reveal(s, 13, 11, Cell.Silver)
    explosiveAt(s)
    const events = runUntil(s, () => s.stats.ballDestroyed >= 2)
    expect(s.coins).toBe(1)
    expect(events.filter((e) => e.type === 'silver')).toEqual([{ type: 'silver', x: 13, y: 11 }])
    expect(events.filter((e) => e.type === 'blast')).toEqual([{ type: 'blast', x: 12, y: 10 }])
    expect(events.findIndex((e) => e.type === 'blast')).toBeLessThan(events.findIndex((e) => e.type === 'break'))
  })

  it('scores and counts every destroyed neighbour toward Fibonacci', () => {
    const s = playing()
    s.tray = 0
    for (let y = 9; y <= 11; y++) for (let x = 12; x <= 14; x++) reveal(s, x, y, Cell.Red)
    explosiveAt(s)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    expect(s.stats.ballDestroyed).toBe(6)
    expect(s.stats.score).toBe(6 * 2)
    expect(events.filter((e) => e.type === 'break')).toHaveLength(6)
    expect(events.filter((e) => e.type === 'ballEarned').length).toBeGreaterThan(1)
  })

  it('does not break a revealed golden neighbour: only a direct hit breaks the golden', () => {
    const s = playing()
    reveal(s, 12, 10, Cell.Red)
    reveal(s, 12, 11, Cell.Golden)
    explosiveAt(s)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    events.push(...runUntil(s, () => false))
    expect(s.board.kind[idx(s.board, 12, 11)]).toBe(Cell.Golden)
    expect(events.some((e) => e.type === 'golden')).toBe(false)
    expect(s.goldenFound).toBe(false)
  })

  it('reveals a hidden golden neighbour without breaking it', () => {
    const s = playing()
    reveal(s, 12, 10, Cell.Red)
    s.board.kind[idx(s.board, 12, 11)] = Cell.Golden
    explosiveAt(s)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    expect(events.filter((e) => e.type === 'goldenRevealed')).toEqual([{ type: 'goldenRevealed', x: 12, y: 11 }])
    expect(s.board.kind[idx(s.board, 12, 11)]).toBe(Cell.Golden)
    expect(s.board.revealed[idx(s.board, 12, 11)]).toBe(1)
  })

  it('red balls emit no blast', () => {
    const s = playing()
    aimAt(s, Cell.Red)
    const events = runUntil(s, () => s.stats.ballDestroyed > 0)
    expect(events.some((e) => e.type === 'blast')).toBe(false)
  })
})

describe('stuck rook audio', () => {
  function rookBetweenWhites(): GameState {
    const s = playing()
    setCell(s, 45, 50, Cell.White)
    setCell(s, 55, 50, Cell.White)
    s.balls.push(makeBall(s.nextBallId++, 50, 50, 0, CONFIG.BALL_SPEED, CONFIG.BALL_DAMAGE, 'rook'))
    return s
  }

  it('emits white for the first anti-lock bounces then goes quiet while still bouncing', () => {
    const s = rookBetweenWhites()
    let whites = 0
    let lateWhites = 0
    for (let i = 0; i < 20000; i++) {
      const n = tick(s, CONFIG.PHYSICS_DT).filter((e) => e.type === 'white').length
      whites += n
      if (whites >= CONFIG.ANTILOCK_BOUNCES + 1) lateWhites += n
    }
    expect(whites).toBe(CONFIG.ANTILOCK_BOUNCES)
    expect(lateWhites).toBe(0)
    expect(s.balls[0].idleBounces).toBeGreaterThan(CONFIG.ANTILOCK_BOUNCES)
  })

  it('still emits white for a first-reveal hit from a rook past the threshold', () => {
    const s = rookBetweenWhites()
    s.balls[0].idleBounces = CONFIG.ANTILOCK_BOUNCES + 5
    setCell(s, 52, 50, Cell.White)
    const events = runUntil(s, () => false)
    expect(events.filter((e) => e.type === 'white' && e.x === 52)).toHaveLength(1)
  })
})
