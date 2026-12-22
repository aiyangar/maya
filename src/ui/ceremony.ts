import { CONFIG } from '../core/config'
import type { Camera, CameraTarget } from '../render/camera'

export type CeremonyPhase = 'idle' | 'approach' | 'impact' | 'return'
export type CeremonyTarget = { x: number; y: number }
export type Ceremony = {
  phase: CeremonyPhase
  elapsed: number
  target: CeremonyTarget | null
  savedCamera: Camera | null
}

const MAX_DT = 0.1
const APPROACH_TIMEOUT_S = 2

const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const smoothstep = (t: number) => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function createCeremony(): Ceremony {
  return { phase: 'idle', elapsed: 0, target: null, savedCamera: null }
}

export function startCeremony(c: Ceremony, target: CeremonyTarget, camera: Camera): Ceremony {
  if (c.phase !== 'idle') return c
  return { phase: 'approach', elapsed: 0, target: { ...target }, savedCamera: { ...camera } }
}

export function onGoldenBroken(c: Ceremony, target: CeremonyTarget, camera: Camera): Ceremony {
  if (c.phase === 'approach') return { ...c, phase: 'impact', elapsed: 0 }
  if (c.phase === 'idle') {
    return { phase: 'impact', elapsed: 0, target: { ...target }, savedCamera: { ...camera } }
  }
  return c
}

export function stepCeremony(c: Ceremony, dtReal: number): Ceremony {
  if (c.phase === 'idle') return c
  const elapsed = c.elapsed + Math.min(Math.max(dtReal, 0), MAX_DT)
  switch (c.phase) {
    case 'approach':
      return elapsed > APPROACH_TIMEOUT_S
        ? { ...c, phase: 'return', elapsed: 0 }
        : { ...c, elapsed }
    case 'impact':
      return elapsed >= CONFIG.CEREMONY_HOLD_S ? { ...c, phase: 'return', elapsed: 0 } : { ...c, elapsed }
    case 'return':
      return elapsed >= CONFIG.CEREMONY_EASE_OUT_S
        ? createCeremony()
        : { ...c, elapsed }
  }
}

function eased(c: Ceremony, low: number): number {
  switch (c.phase) {
    case 'idle':
      return 1
    case 'approach':
      return lerp(1, low, smoothstep(c.elapsed / CONFIG.CEREMONY_EASE_IN_S))
    case 'impact':
      return low
    case 'return':
      return lerp(low, 1, smoothstep(c.elapsed / CONFIG.CEREMONY_EASE_OUT_S))
  }
}

export function timeScale(c: Ceremony): number {
  return eased(c, CONFIG.CEREMONY_SLOW_SCALE)
}

export function duckGain(c: Ceremony): number {
  return eased(c, CONFIG.CEREMONY_DUCK_GAIN)
}

export function cameraOverride(c: Ceremony, viewW: number, viewH: number): CameraTarget | null {
  if ((c.phase !== 'approach' && c.phase !== 'impact') || !c.target) return null
  return {
    cx: c.target.x + 0.5,
    cy: c.target.y + 0.5,
    zoom: Math.min(viewW, viewH) / CONFIG.CEREMONY_CELLS_ACROSS,
  }
}

export function isLocked(c: Ceremony): boolean {
  return c.phase !== 'idle'
}

export function justEnded(prev: Ceremony, next: Ceremony): boolean {
  return prev.phase === 'return' && next.phase === 'idle'
}
