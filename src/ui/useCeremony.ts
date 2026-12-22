import { useCallback, useRef } from 'react'
import { CONFIG } from '../core/config'
import type { GameEvent } from '../core/events'
import type { GameState } from '../core/game'
import { findRevealedGolden, predictGoldenImpact } from '../core/predict'
import type { Camera, CameraTarget } from '../render/camera'
import { BLAST_DURATION_S, BOLT_DURATION_S, BURST_DURATION_S, SIGHT_DURATION_S } from '../render/renderer'
import type { BlastRing, BoltFx, Burst, Flash, SightRing } from '../render/renderer'
import {
  cameraOverride,
  createCeremony,
  isLocked as ceremonyLocked,
  justEnded,
  onGoldenBroken,
  startCeremony,
  stepCeremony,
} from './ceremony'
import type { Ceremony } from './ceremony'

export function ceremonyCameraTarget(c: Ceremony, viewW: number, viewH: number): CameraTarget | null {
  const override = cameraOverride(c, viewW, viewH)
  if (override) return override
  if (c.phase === 'return' && c.savedCamera?.mode === 'manual') {
    const { cx, cy, zoom } = c.savedCamera
    return { cx, cy, zoom }
  }
  return null
}

export function restoredCamera(saved: Camera, current: Camera): Camera {
  return saved.mode === 'manual' ? { ...saved } : { ...current, mode: 'auto' }
}

export function ageBurst(burst: Burst | null, dtReal: number): Burst | null {
  if (!burst) return null
  const age = burst.age + dtReal
  return age >= BURST_DURATION_S ? null : { ...burst, age }
}

export function ageFlash(flash: Flash | null, dtReal: number): Flash | null {
  if (!flash) return null
  const age = flash.age + dtReal
  return age >= CONFIG.REVEAL_FLASH_S ? null : { ...flash, age }
}

export function flashFromEvent(e: GameEvent): Flash | null {
  return e.type === 'goldenRevealed' ? { x: e.x, y: e.y, age: 0 } : null
}

export const MAX_BLASTS = 48

export function ageBlasts(blasts: BlastRing[], dtReal: number): BlastRing[] {
  if (blasts.length === 0) return blasts
  return blasts.map((b) => ({ ...b, age: b.age + dtReal })).filter((b) => b.age < BLAST_DURATION_S)
}

export function addBlast(blasts: BlastRing[], e: GameEvent): BlastRing[] {
  if (e.type !== 'blast') return blasts
  const next = [...blasts, { x: e.x, y: e.y, age: 0 }]
  return next.length > MAX_BLASTS ? next.slice(next.length - MAX_BLASTS) : next
}

export const MAX_SIGHTS = 12

export function ageSights(rings: SightRing[], dtReal: number): SightRing[] {
  if (rings.length === 0) return rings
  return rings.map((r) => ({ ...r, age: r.age + dtReal })).filter((r) => r.age < SIGHT_DURATION_S)
}

export function addSight(rings: SightRing[], e: GameEvent): SightRing[] {
  if (e.type !== 'sight') return rings
  const next = [...rings, { x: e.x, y: e.y, radius: e.radius, age: 0 }]
  return next.length > MAX_SIGHTS ? next.slice(next.length - MAX_SIGHTS) : next
}

export const MAX_BOLTS = 24

export function ageBolts(bolts: BoltFx[], dtReal: number): BoltFx[] {
  if (bolts.length === 0) return bolts
  return bolts.map((b) => ({ ...b, age: b.age + dtReal })).filter((b) => b.age < BOLT_DURATION_S)
}

export function addBolt(bolts: BoltFx[], e: GameEvent): BoltFx[] {
  if (e.type !== 'bolt') return bolts
  const next = [...bolts, { fromX: e.fromX, fromY: e.fromY, toX: e.toX, toY: e.toY, age: 0 }]
  return next.length > MAX_BOLTS ? next.slice(next.length - MAX_BOLTS) : next
}

export type CeremonyStep = { phaseChanged: boolean; restore: Camera | null; showComplete: boolean }

export function useCeremony() {
  const ceremonyRef = useRef<Ceremony>(createCeremony())
  const burstRef = useRef<Burst | null>(null)
  const flashRef = useRef<Flash | null>(null)
  const blastsRef = useRef<BlastRing[]>([])
  const sightsRef = useRef<SightRing[]>([])
  const boltsRef = useRef<BoltFx[]>([])
  const pendingCompleteRef = useRef(false)

  const isLocked = useCallback(() => ceremonyLocked(ceremonyRef.current), [])

  const handleEvent = useCallback((e: GameEvent, camera: Camera): { openPanel: boolean } => {
    const flash = flashFromEvent(e)
    if (flash) flashRef.current = flash
    blastsRef.current = addBlast(blastsRef.current, e)
    sightsRef.current = addSight(sightsRef.current, e)
    boltsRef.current = addBolt(boltsRef.current, e)
    if (e.type === 'golden') {
      ceremonyRef.current = onGoldenBroken(ceremonyRef.current, { x: e.x, y: e.y }, camera)
      burstRef.current = { x: e.x, y: e.y, age: 0 }
    } else if (e.type === 'levelComplete') {
      if (ceremonyRef.current.phase === 'idle') return { openPanel: true }
      pendingCompleteRef.current = true
    }
    return { openPanel: false }
  }, [])

  const advance = useCallback((s: GameState, camera: Camera, dtReal: number, startPhase: Ceremony['phase']): CeremonyStep => {
    let c = ceremonyRef.current
    if (c.phase === 'idle' && s.phase === 'playing' && findRevealedGolden(s.board)) {
      const impact = predictGoldenImpact(s, CONFIG.CEREMONY_LOOKAHEAD_STEPS)
      if (impact) c = startCeremony(c, { x: impact.x, y: impact.y }, camera)
    }
    const prev = c
    c = stepCeremony(c, dtReal)
    ceremonyRef.current = c
    burstRef.current = ageBurst(burstRef.current, dtReal)
    flashRef.current = ageFlash(flashRef.current, dtReal)
    blastsRef.current = ageBlasts(blastsRef.current, dtReal)
    sightsRef.current = ageSights(sightsRef.current, dtReal)
    boltsRef.current = ageBolts(boltsRef.current, dtReal)

    const ended = justEnded(prev, c)
    const showComplete = ended && pendingCompleteRef.current
    if (showComplete) pendingCompleteRef.current = false
    return { phaseChanged: startPhase !== c.phase, restore: ended ? prev.savedCamera : null, showComplete }
  }, [])

  const reset = useCallback(() => {
    ceremonyRef.current = createCeremony()
    burstRef.current = null
    flashRef.current = null
    blastsRef.current = []
    sightsRef.current = []
    boltsRef.current = []
    pendingCompleteRef.current = false
  }, [])

  return { ceremonyRef, burstRef, flashRef, blastsRef, sightsRef, boltsRef, isLocked, handleEvent, advance, reset }
}
