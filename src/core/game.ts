import { stepBalls } from '../physics/step'
import { makeBall } from '../physics/ball'
import type { Ball, BallKind, Sight } from '../physics/ball'
import { idx, inBounds, isOpen, revealSilverNear } from './board'
import { CONFIG } from './config'
import type { GameEvent } from './events'
import { revealCompletedGlyph, revealCompletedGlyphs } from './glyph'
import { generateLevel } from './level'
import { detonateMine, placeGolden } from './mine'
import { createLevelStats, recordDestroyed, recordDrop, recordHit } from './progress'
import type { LevelStats } from './progress'
import { createRng, nextInt } from './rng'
import {
  boltCount,
  boltDamage,
  buy,
  canBuy,
  cloneSkills,
  defaultSkills,
  levelMultiplier,
  nextCost,
  seerSight,
  speedMultiplier,
  trackOf,
} from './skills'
import type { NodeId, SkillState } from './skills'
import type { Rng } from './rng'
import { Cell } from './types'
import type { Board } from './types'

export type Phase = 'placingMine' | 'playing'

export type GameState = {
  level: number
  phase: Phase
  board: Board
  balls: Ball[]
  tray: number
  nextBallId: number
  stats: LevelStats
  coins: number
  skills: SkillState
  collectReadyAtReal: number
  time: number
  accumulator: number
  goldenFound: boolean
  rng: Rng
}

const TIME_EPSILON = 1e-9

export function newGame(
  seed: number,
  level = 0,
  carry?: { coins: number; skills: SkillState },
): GameState {
  const rng = createRng(seed)
  return {
    level,
    phase: 'placingMine',
    board: generateLevel(level, rng),
    balls: [],
    tray: 0,
    nextBallId: 1,
    stats: createLevelStats(),
    coins: carry?.coins ?? 0,
    skills: carry ? cloneSkills(carry.skills) : defaultSkills(),
    collectReadyAtReal: 0,
    time: 0,
    accumulator: 0,
    goldenFound: false,
    rng,
  }
}

function pushRevealed(s: GameState, x: number, y: number, events: GameEvent[]): void {
  for (const i of revealSilverNear(s.board, x, y, CONFIG.SILVER_REVEAL_RADIUS)) {
    events.push({ type: 'silverRevealed', x: i % s.board.size, y: Math.floor(i / s.board.size) })
  }
}

export function placeMine(s: GameState, x: number, y: number): GameEvent[] {
  if (s.phase !== 'placingMine') return []
  const result = detonateMine(s.board, x, y, s.rng)
  const events: GameEvent[] = [{ type: 'mine', cells: result.destroyed }]

  for (const [n, i] of result.destroyed.entries()) {
    recordDestroyed(s.stats, 'mine')
    recordHit(s.stats, result.destroyedKinds[n])
    pushRevealed(s, i % s.board.size, Math.floor(i / s.board.size), events)
  }
  s.coins += result.silverDestroyed
  for (const i of result.revealedWhite) {
    const cells = revealCompletedGlyph(s.board, i % s.board.size, Math.floor(i / s.board.size))
    if (cells.length > 0) events.push({ type: 'glyphRevealed', cells })
  }

  const exclude = new Set<number>(result.destroyed)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (inBounds(s.board, x + dx, y + dy)) exclude.add(idx(s.board, x + dx, y + dy))
    }
  }
  placeGolden(s.board, s.rng, exclude)

  s.tray = 1
  s.phase = 'playing'
  return events
}

const ballSpeed = (sk: SkillState, kind: BallKind) => CONFIG.BALL_SPEED * speedMultiplier(kind, sk.speed[kind])

function ballDamage(sk: SkillState, kind: BallKind): number {
  if (kind === 'seer') return CONFIG.SEER_DAMAGE
  if (kind === 'lightning') return 0
  const level = sk.strength[kind]
  if (kind === 'piercing') return CONFIG.PIERCING_STRENGTH + CONFIG.PIERCING_STRENGTH_PER_LEVEL * level
  const base = kind === 'explosive' ? CONFIG.EXPLOSIVE_DAMAGE : CONFIG.BALL_DAMAGE
  return base * levelMultiplier(level)
}

function ballFor(s: GameState, kind: BallKind, x: number, y: number, angleRad: number): Ball | null {
  if (kind !== 'red' && !s.skills[kind]) return null
  const sight = kind === 'seer' ? seerSight(s.skills.sight.seer) : 0
  const ball = makeBall(s.nextBallId, x, y, angleRad, ballSpeed(s.skills, kind), ballDamage(s.skills, kind), kind, sight)
  if (kind === 'lightning') setBolts(ball, s.skills)
  return ball
}

function setBolts(ball: Ball, sk: SkillState): void {
  ball.boltDamage = boltDamage(sk.bolts.lightning)
  ball.boltCount = boltCount(sk.bolts.lightning)
}

export function launchBall(s: GameState, x: number, y: number, angleRad: number, kind: BallKind = 'red'): boolean {
  if (s.phase !== 'playing' || s.tray <= 0) return false
  if (!inBounds(s.board, x, y) || !isOpen(s.board, x, y)) return false
  const ball = ballFor(s, kind, x, y, angleRad)
  if (ball === null) return false
  s.balls.push(ball)
  s.nextBallId++
  s.tray -= 1
  return true
}

// The contact cell is broken after its reveal, so its kind at reveal time is the hit's colourBefore.
function pushSight(s: GameState, x: number, y: number, sight: Sight, colourBefore: number, events: GameEvent[]): void {
  if (sight.revealed.length > 0) events.push({ type: 'sight', x, y, radius: sight.radius })
  const contact = idx(s.board, x, y)
  for (const i of sight.revealed) {
    const kind = i === contact ? colourBefore : s.board.kind[i]
    const at = { x: i % s.board.size, y: Math.floor(i / s.board.size) }
    if (kind === Cell.Silver) events.push({ type: 'silverRevealed', ...at })
    else if (kind === Cell.Golden) events.push({ type: 'goldenRevealed', ...at })
  }
  for (const cells of revealCompletedGlyphs(s.board, sight.revealed)) events.push({ type: 'glyphRevealed', cells })
}

function physicsStep(s: GameState, events: GameEvent[]): void {
  const { collisions, edgeBounces, blasts } = stepBalls(s.balls, s.board, s.rng, CONFIG.PHYSICS_DT)
  for (let i = 0; i < edgeBounces; i++) events.push({ type: 'edge' })
  for (const { x, y } of blasts) events.push({ type: 'blast', x, y })

  for (const { cx: x, cy: y, result, quiet, sight, bolt } of collisions) {
    const { outcome, colourBefore, colourAfter } = result
    if (bolt) events.push({ type: 'bolt', fromX: bolt.fromX, fromY: bolt.fromY, toX: x + 0.5, toY: y + 0.5 })
    if (sight) pushSight(s, x, y, sight, colourBefore, events)
    if (outcome === 'white') {
      if (!quiet || result.firstReveal) events.push({ type: 'white', x, y })
      if (result.firstReveal) {
        const cells = revealCompletedGlyph(s.board, x, y)
        if (cells.length > 0) events.push({ type: 'glyphRevealed', cells })
      }
      continue
    }
    if (outcome === 'goldenRevealed') {
      events.push({ type: 'goldenRevealed', x, y })
      continue
    }
    if (outcome === 'silverRevealed') {
      events.push({ type: 'silverRevealed', x, y })
      continue
    }
    if (outcome === 'hit' || outcome === 'drop') {
      if (outcome === 'drop') recordDrop(s.stats, colourBefore, colourAfter)
      else if (result.firstReveal) recordHit(s.stats, colourBefore)
      events.push({ type: outcome, x, y, colour: colourBefore })
      continue
    }

    if (outcome === 'break') {
      recordDrop(s.stats, colourBefore, colourAfter)
      events.push({ type: 'break', x, y, colour: colourBefore })
    } else if (outcome === 'golden') {
      events.push({ type: 'golden', x, y })
      s.coins += CONFIG.GOLDEN_COINS
      if (!s.goldenFound) {
        s.goldenFound = true
        events.push({ type: 'levelComplete' })
      }
    } else {
      events.push({ type: 'silver', x, y })
      s.coins += 1
    }

    const earned = recordDestroyed(s.stats, 'ball')
    for (let k = 0; k < earned; k++) events.push({ type: 'ballEarned' })
    s.tray += earned
    pushRevealed(s, x, y, events)
  }
}

export function tick(s: GameState, dtSeconds: number, maxDt: number = CONFIG.MAX_FRAME_DT): GameEvent[] {
  if (s.phase !== 'playing') return []
  const events: GameEvent[] = []
  s.accumulator += Math.min(Math.max(dtSeconds, 0), maxDt)
  while (s.accumulator >= CONFIG.PHYSICS_DT - TIME_EPSILON) {
    const before = events.length
    physicsStep(s, events)
    s.time += CONFIG.PHYSICS_DT
    s.accumulator -= CONFIG.PHYSICS_DT
    // The ceremony must predict the golden break from the next frame, so a reveal ends this one.
    if (events.slice(before).some((e) => e.type === 'goldenRevealed')) {
      s.accumulator = 0
      break
    }
  }
  return events
}

export function buySkill(s: GameState, id: NodeId): boolean {
  if (!canBuy(s.skills, id, s.coins)) return false
  s.coins -= nextCost(s.skills, id)!
  s.skills = buy(s.skills, id)
  const t = trackOf(id)
  if (!t) return true
  const { track, ball: kind } = t
  for (const b of s.balls) {
    if (b.kind !== kind) continue
    if (track === 'strength') {
      b.damage = ballDamage(s.skills, kind)
      b.strength = b.damage
      continue
    }
    if (track === 'sight') {
      b.sight = seerSight(s.skills.sight.seer)
      continue
    }
    if (track === 'bolts') {
      setBolts(b, s.skills)
      continue
    }
    const target = ballSpeed(s.skills, kind)
    const mag = Math.hypot(b.vx, b.vy)
    if (mag === 0) continue
    b.vx *= target / mag
    b.vy *= target / mag
  }
  return true
}

export function collectRandomBall(s: GameState, nowReal: number): number | null {
  if (s.phase !== 'playing' || !s.skills.collect || nowReal < s.collectReadyAtReal) return null
  if (s.balls.length === 0) return null
  const [ball] = s.balls.splice(nextInt(s.rng, s.balls.length), 1)
  s.tray += 1
  s.collectReadyAtReal = nowReal + CONFIG.COLLECT_COOLDOWN_S
  return ball.id
}
