import { CONFIG } from '../core/config'
import { defaultSkills } from '../core/skills'
import type { BallKindId, SkillState, StrengthKindId } from '../core/skills'

export type Progress = {
  highestUnlocked: number
  coins: number
  skills: SkillState
  lifetimeScore: number
}

const PROGRESS_KEY = 'maya.progress'
const LEGACY_SAVE_KEY = 'maya.save'
const PROGRESS_VERSION = 3

export function defaultProgress(): Progress {
  return { highestUnlocked: 0, coins: 0, skills: defaultSkills(), lifetimeScore: 0 }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

const isMultiplier = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 4
const isTrackLevel = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 4

// Fields added after v3 shipped (the rook, the seer, the lightning ball) may be missing from older v3 saves and default instead of failing.
function parseTrack(v: unknown): Record<StrengthKindId, number> | null {
  if (!isObj(v)) return null
  const { red, piercing, explosive, rook = 0 } = v
  if (!isTrackLevel(red) || !isTrackLevel(piercing) || !isTrackLevel(explosive) || !isTrackLevel(rook)) return null
  return { red, piercing, explosive, rook }
}

function parseSpeed(v: unknown): Record<BallKindId, number> | null {
  const base = parseTrack(v)
  if (!base || !isObj(v)) return null
  const { seer = 0, lightning = 0 } = v
  return isTrackLevel(seer) && isTrackLevel(lightning) ? { ...base, seer, lightning } : null
}

function parseSight(v: unknown): SkillState['sight'] | null {
  if (v === undefined) return { seer: 0 }
  if (!isObj(v)) return null
  const { seer = 0 } = v
  return isTrackLevel(seer) ? { seer } : null
}

function parseBolts(v: unknown): SkillState['bolts'] | null {
  if (v === undefined) return { lightning: 0 }
  if (!isObj(v)) return null
  const { lightning = 0 } = v
  return isTrackLevel(lightning) ? { lightning } : null
}

type Flags = Pick<SkillState, 'collect' | 'timeBoost' | 'piercing' | 'explosive' | 'rook' | 'seer' | 'lightning'>

function parseFlags(v: Record<string, unknown>): Flags | null {
  const { collect, timeBoost, piercing, explosive, rook = false, seer = false, lightning = false } = v
  if (
    typeof collect !== 'boolean' ||
    typeof timeBoost !== 'boolean' ||
    typeof piercing !== 'boolean' ||
    typeof explosive !== 'boolean' ||
    typeof rook !== 'boolean' ||
    typeof seer !== 'boolean' ||
    typeof lightning !== 'boolean'
  ) {
    return null
  }
  return { collect, timeBoost, piercing, explosive, rook, seer, lightning }
}

function parseSkillsV3(v: unknown): SkillState {
  if (!isObj(v)) return defaultSkills()
  const flags = parseFlags(v)
  const speed = parseSpeed(v.speed)
  const strength = parseTrack(v.strength)
  const sight = parseSight(v.sight)
  const bolts = parseBolts(v.bolts)
  if (!flags || !speed || !strength || !sight || !bolts) return defaultSkills()
  return { ...flags, speed, strength, sight, bolts }
}

function parseSkillsV2(v: unknown): SkillState {
  const d = defaultSkills()
  if (!isObj(v)) return d
  const flags = parseFlags(v)
  if (!flags || !isMultiplier(v.redSpeed) || !isMultiplier(v.redStrength)) return d
  return {
    ...flags,
    speed: { ...d.speed, red: v.redSpeed - 1 },
    strength: { ...d.strength, red: v.redStrength - 1 },
    sight: d.sight,
    bolts: d.bolts,
  }
}

function parseProgress(raw: string): Progress | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObj(data) || (data.version !== 1 && data.version !== 2 && data.version !== PROGRESS_VERSION)) return null
  const { highestUnlocked, coins, skills, lifetimeScore } = data
  if (!isCount(highestUnlocked) || highestUnlocked > CONFIG.MAX_LEVEL) return null
  if (!isCount(coins) || !isCount(lifetimeScore)) return null
  if (data.version === 1) {
    if (!isObj(skills) || typeof skills.collect !== 'boolean') return null
    return { highestUnlocked, coins, skills: { ...defaultSkills(), collect: skills.collect }, lifetimeScore }
  }
  const parsed = data.version === 2 ? parseSkillsV2(skills) : parseSkillsV3(skills)
  return { highestUnlocked, coins, skills: parsed, lifetimeScore }
}

function removeLegacySave(st: Storage | undefined): void {
  try {
    st?.removeItem(LEGACY_SAVE_KEY)
  } catch {
    // legacy cleanup is best-effort and must not discard valid progress
  }
}

export function loadProgress(storage?: Storage): Progress {
  try {
    const st = storage ?? globalThis.localStorage
    const raw = st?.getItem(PROGRESS_KEY)
    removeLegacySave(st)
    return (raw ? parseProgress(raw) : null) ?? defaultProgress()
  } catch {
    return defaultProgress()
  }
}

export function saveProgress(p: Progress, storage?: Storage): void {
  try {
    const st = storage ?? globalThis.localStorage
    st?.setItem(PROGRESS_KEY, JSON.stringify({ version: PROGRESS_VERSION, ...p }))
  } catch {
    // quota exceeded or storage disabled: progress saving is best-effort
  }
}

export function unlockAfter(p: Progress, level: number): Progress {
  return { ...p, highestUnlocked: Math.min(CONFIG.MAX_LEVEL, Math.max(p.highestUnlocked, level + 1)) }
}

export function creditScore(
  progress: Progress,
  levelScore: number,
  credited: number,
): { progress: Progress; credited: number } {
  const delta = levelScore - credited
  if (delta <= 0) return { progress, credited }
  return { progress: { ...progress, lifetimeScore: progress.lifetimeScore + delta }, credited: levelScore }
}
