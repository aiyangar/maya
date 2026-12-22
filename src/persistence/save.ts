import { CONFIG } from '../core/config'
import type { GameState, Phase } from '../core/game'
import type { Ball } from '../physics/ball'

const SAVE_KEY = 'maya.save'
const PHASES: readonly Phase[] = ['placingMine', 'playing', 'finished']

function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(bin)
}

function fromBase64(text: unknown, expectedLength: number): Uint8Array | null {
  if (typeof text !== 'string') return null
  let bin: string
  try {
    bin = atob(text)
  } catch {
    return null
  }
  if (bin.length !== expectedLength) return null
  const out = new Uint8Array(expectedLength)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function serialize(s: GameState): string {
  const { board } = s
  return JSON.stringify({
    version: CONFIG.SAVE_VERSION,
    state: {
      ...s,
      board: {
        size: board.size,
        kind: toBase64(board.kind),
        hits: toBase64(board.hits),
        revealed: toBase64(board.revealed),
      },
    },
  })
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function parseBall(v: unknown): Ball | null {
  if (!isObj(v) || v.kind !== 'standard') return null
  const { id, x, y, vx, vy, idleBounces } = v
  if (!isNum(id) || !isNum(x) || !isNum(y) || !isNum(vx) || !isNum(vy) || !isNum(idleBounces)) {
    return null
  }
  return { id, kind: 'standard', x, y, vx, vy, idleBounces }
}

export function deserialize(raw: string): GameState | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObj(data) || data.version !== CONFIG.SAVE_VERSION || !isObj(data.state)) return null
  const st = data.state
  const { board, stats, skills, rng } = st
  if (!isObj(board) || !isObj(stats) || !isObj(skills) || !isObj(rng)) return null
  if (board.size !== CONFIG.BOARD_SIZE) return null
  const size = board.size
  const cells = size * size
  const kind = fromBase64(board.kind, cells)
  const hits = fromBase64(board.hits, cells)
  const revealed = fromBase64(board.revealed, cells)
  if (!kind || !hits || !revealed) return null

  if (!Array.isArray(st.balls)) return null
  const balls: Ball[] = []
  for (const b of st.balls) {
    const ball = parseBall(b)
    if (!ball) return null
    balls.push(ball)
  }

  if (!PHASES.includes(st.phase as Phase)) return null
  const { level, tray, nextBallId, lifetimeScore, coins, collectReadyAt, time, accumulator } = st
  if (
    !isNum(level) || !isNum(tray) || !isNum(nextBallId) || !isNum(lifetimeScore) ||
    !isNum(coins) || !isNum(collectReadyAt) || !isNum(time) || !isNum(accumulator)
  ) {
    return null
  }
  if (!isNum(stats.score) || !isNum(stats.ballDestroyed) || !isNum(stats.nextThresholdIdx)) return null
  if (typeof skills.collect !== 'boolean' || typeof st.goldenFound !== 'boolean') return null
  if (!isNum(rng.state)) return null

  return {
    level,
    phase: st.phase as Phase,
    board: { size, kind, hits, revealed },
    balls,
    tray,
    nextBallId,
    stats: {
      score: stats.score,
      ballDestroyed: stats.ballDestroyed,
      nextThresholdIdx: stats.nextThresholdIdx,
    },
    lifetimeScore,
    coins,
    skills: { collect: skills.collect },
    collectReadyAt,
    time,
    accumulator,
    goldenFound: st.goldenFound,
    rng: { state: rng.state },
  }
}

export function saveGame(s: GameState, storage?: Storage): void {
  try {
    const st = storage ?? globalThis.localStorage
    st?.setItem(SAVE_KEY, serialize(s))
  } catch {
    // quota exceeded or storage disabled: autosave is best-effort
  }
}

export function loadGame(storage?: Storage): GameState | null {
  try {
    const st = storage ?? globalThis.localStorage
    const raw = st?.getItem(SAVE_KEY)
    return raw ? deserialize(raw) : null
  } catch {
    return null
  }
}
