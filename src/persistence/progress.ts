import { CONFIG } from '../core/config'

export type Progress = {
  highestUnlocked: number
  coins: number
  skills: { collect: boolean }
  lifetimeScore: number
}

const PROGRESS_KEY = 'maya.progress'
const LEGACY_SAVE_KEY = 'maya.save'
const PROGRESS_VERSION = 1

export function defaultProgress(): Progress {
  return { highestUnlocked: 0, coins: 0, skills: { collect: false }, lifetimeScore: 0 }
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

function parseProgress(raw: string): Progress | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObj(data) || data.version !== PROGRESS_VERSION) return null
  const { highestUnlocked, coins, skills, lifetimeScore } = data
  if (!isCount(highestUnlocked) || highestUnlocked > CONFIG.MAX_LEVEL) return null
  if (!isCount(coins) || !isCount(lifetimeScore)) return null
  if (!isObj(skills) || typeof skills.collect !== 'boolean') return null
  return { highestUnlocked, coins, skills: { collect: skills.collect }, lifetimeScore }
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
