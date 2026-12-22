import { CONFIG } from '../core/config'

export type Boost = { activeUntil: number; readyAt: number }

export function createBoost(): Boost {
  return { activeUntil: 0, readyAt: 0 }
}

export function activateBoost(b: Boost, nowReal: number): Boost | null {
  if (nowReal < b.readyAt) return null
  return { activeUntil: nowReal + CONFIG.BOOST_DURATION_S, readyAt: nowReal + CONFIG.BOOST_COOLDOWN_S }
}

export function isBoostActive(b: Boost, nowReal: number): boolean {
  return nowReal < b.activeUntil
}

export function boostScale(b: Boost, nowReal: number): number {
  return isBoostActive(b, nowReal) ? CONFIG.BOOST_SCALE : 1
}

export function cancelBoost(b: Boost, nowReal: number): Boost {
  return { ...b, activeUntil: Math.min(b.activeUntil, nowReal) }
}

export function frameGameDt(realDt: number, scale: number, goldenRevealed: boolean): number {
  const gameDt = Math.min(Math.max(realDt, 0), CONFIG.MAX_FRAME_DT) * scale
  // Keeps each frame under the ceremony lookahead so a golden break is always predicted first.
  return goldenRevealed ? Math.min(gameDt, CONFIG.BOOST_GOLDEN_FRAME_CAP_S) : gameDt
}
