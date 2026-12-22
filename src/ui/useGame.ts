import { useCallback, useEffect, useRef, useState } from 'react'
import { createSynth } from '../audio/synth'
import { CONFIG } from '../core/config'
import type { GameEvent } from '../core/events'
import { buySkill, collectBall, launchBall, newGame, nextLevel, placeMine, tick } from '../core/game'
import type { GameState, Phase } from '../core/game'
import { loadGame, saveGame } from '../persistence/save'
import { fitBounds, followStep, openBounds } from '../render/camera'
import type { Bounds, Camera, CameraTarget } from '../render/camera'
import { drawFrame } from '../render/renderer'
import { duckGain, timeScale } from './ceremony'
import { ceremonyCameraTarget, restoredCamera, useCeremony } from './useCeremony'

export type Aim = { x: number; y: number; angle: number }

export type HudSnapshot = {
  level: number
  phase: Phase
  score: number
  lifetimeScore: number
  coins: number
  tray: number
  collectOwned: boolean
  collectCooldown: number
  armedCollect: boolean
  cameraManual: boolean
  goldenFound: boolean
  locked: boolean
}

const WHOLE_BOARD: Bounds = { minX: 0, minY: 0, maxX: CONFIG.BOARD_SIZE - 1, maxY: CONFIG.BOARD_SIZE - 1 }
const SNAPSHOT_INTERVAL_S = 0.1
const AUTOSAVE_MS = 5000
const IMPORTANT_EVENTS = new Set<GameEvent['type']>(['levelComplete', 'ballEarned', 'silver', 'mine'])
const CEREMONY_CAMERA_SPEEDUP = 2

function cameraTarget(s: GameState, viewW: number, viewH: number): CameraTarget {
  const open = s.phase === 'playing' ? openBounds(s.board) : null
  return open ? fitBounds(open, viewW, viewH, 6) : fitBounds(WHOLE_BOARD, viewW, viewH, 2)
}

function takeSnapshot(s: GameState, cameraManual: boolean, armedCollect: boolean, locked: boolean): HudSnapshot {
  return {
    level: s.level,
    phase: s.phase,
    score: s.stats.score,
    lifetimeScore: s.lifetimeScore,
    coins: s.coins,
    tray: s.tray,
    collectOwned: s.skills.collect,
    collectCooldown: Math.ceil(Math.max(0, s.collectReadyAt - s.time)),
    armedCollect,
    cameraManual,
    goldenFound: s.goldenFound,
    locked,
  }
}

function sameSnapshot(a: HudSnapshot, b: HudSnapshot): boolean {
  return (Object.keys(a) as (keyof HudSnapshot)[]).every((k) => a[k] === b[k])
}

export function useGame() {
  const [initial] = useState(() => loadGame() ?? newGame(Date.now() >>> 0))
  const [synth] = useState(createSynth)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<GameState>(initial)
  const cameraRef = useRef<Camera>({ cx: 50, cy: 50, zoom: 1, mode: 'auto' })
  const needsFitRef = useRef(true)
  const aimRef = useRef<Aim | null>(null)
  const armedRef = useRef(false)
  const { ceremonyRef, burstRef, flashRef, isLocked, handleEvent: handleCeremonyEvent, advance, reset: resetCeremony } =
    useCeremony()
  const [hud, setHud] = useState<HudSnapshot>(() => takeSnapshot(initial, false, false, false))
  const [showComplete, setShowComplete] = useState(false)

  const refreshHud = useCallback(() => {
    const s = stateRef.current
    if (armedRef.current && (s.phase !== 'playing' || s.time < s.collectReadyAt)) armedRef.current = false
    const c = ceremonyRef.current
    const realCamera = c.phase !== 'idle' && c.savedCamera ? c.savedCamera : cameraRef.current
    const next = takeSnapshot(s, realCamera.mode === 'manual', armedRef.current, isLocked())
    setHud((prev) => (sameSnapshot(prev, next) ? prev : next))
  }, [ceremonyRef, isLocked])

  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      let important = false
      for (const e of events) {
        synth.play(e)
        if (IMPORTANT_EVENTS.has(e.type)) important = true
        if (handleCeremonyEvent(e, cameraRef.current).openPanel) setShowComplete(true)
      }
      if (important) refreshHud()
    },
    [synth, refreshHud, handleCeremonyEvent],
  )

  useEffect(() => {
    let raf = 0
    let last: number | null = null
    let sinceSnapshot = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !ctx) return
      const dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h

      const dt = last === null ? 0 : (now - last) / 1000
      last = now
      const s = stateRef.current
      const startPhase = ceremonyRef.current.phase
      handleEvents(tick(s, dt * timeScale(ceremonyRef.current)))

      if (needsFitRef.current) {
        cameraRef.current = { ...fitBounds(WHOLE_BOARD, w, h, 2), mode: 'auto' }
        needsFitRef.current = false
      }
      const step = advance(s, cameraRef.current, dt, startPhase)
      synth.setDuck(duckGain(ceremonyRef.current))

      const forced = ceremonyCameraTarget(ceremonyRef.current, w, h)
      cameraRef.current = forced
        ? followStep({ ...cameraRef.current, mode: 'auto' }, forced, dt * CEREMONY_CAMERA_SPEEDUP)
        : followStep(cameraRef.current, cameraTarget(s, w, h), dt)
      if (step.restore) cameraRef.current = restoredCamera(step.restore, cameraRef.current)
      if (step.showComplete) setShowComplete(true)
      if (step.phaseChanged) {
        if (isLocked()) aimRef.current = null
        refreshHud()
      }
      drawFrame(ctx, s, cameraRef.current, aimRef.current, now / 1000, { burst: burstRef.current, flash: flashRef.current })

      sinceSnapshot += dt
      if (sinceSnapshot >= SNAPSHOT_INTERVAL_S) {
        sinceSnapshot = 0
        refreshHud()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [handleEvents, refreshHud, advance, isLocked, ceremonyRef, burstRef, flashRef, synth])

  useEffect(() => {
    const save = () => saveGame(stateRef.current)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save()
    }
    const interval = window.setInterval(save, AUTOSAVE_MS)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', save)
    }
  }, [])

  const resumeAudio = useCallback(() => {
    void synth.resume()
  }, [synth])

  const setCamera = useCallback(
    (cam: Camera) => {
      const modeChanged = cam.mode !== cameraRef.current.mode
      cameraRef.current = cam
      if (modeChanged) refreshHud()
    },
    [refreshHud],
  )

  const setAim = useCallback((aim: Aim | null) => {
    aimRef.current = aim
  }, [])

  const placeMineAt = useCallback(
    (x: number, y: number) => {
      const s = stateRef.current
      const events = placeMine(s, x, y)
      if (events.length === 0) return
      const open = openBounds(s.board)
      const canvas = canvasRef.current
      if (open && canvas) {
        cameraRef.current = { ...fitBounds(open, canvas.width, canvas.height, 4), mode: 'auto' }
      }
      handleEvents(events)
      refreshHud()
    },
    [handleEvents, refreshHud],
  )

  const launch = useCallback(
    (x: number, y: number, angle: number) => {
      if (launchBall(stateRef.current, x, y, angle)) refreshHud()
    },
    [refreshHud],
  )

  const collect = useCallback(
    (ballId: number) => {
      collectBall(stateRef.current, ballId)
      armedRef.current = false
      refreshHud()
    },
    [refreshHud],
  )

  const buyCollect = useCallback(() => {
    buySkill(stateRef.current, 'collect')
    refreshHud()
  }, [refreshHud])

  const toggleCollect = useCallback(() => {
    armedRef.current = !armedRef.current
    refreshHud()
  }, [refreshHud])

  const followCamera = useCallback(() => {
    cameraRef.current = { ...cameraRef.current, mode: 'auto' }
    refreshHud()
  }, [refreshHud])

  const goNextLevel = useCallback(() => {
    const s = stateRef.current
    nextLevel(s)
    resetCeremony()
    aimRef.current = null
    armedRef.current = false
    needsFitRef.current = true
    setShowComplete(false)
    saveGame(s)
    refreshHud()
  }, [refreshHud, resetCeremony])

  const dismissComplete = useCallback(() => setShowComplete(false), [])

  const startNewGame = useCallback(() => {
    const s = newGame(Date.now() >>> 0)
    stateRef.current = s
    resetCeremony()
    aimRef.current = null
    armedRef.current = false
    needsFitRef.current = true
    setShowComplete(false)
    saveGame(s)
    refreshHud()
  }, [refreshHud, resetCeremony])

  return {
    canvasRef,
    stateRef,
    cameraRef,
    aimRef,
    armedRef,
    hud,
    isLocked,
    setAim,
    showComplete,
    resumeAudio,
    setCamera,
    placeMineAt,
    launch,
    collect,
    buyCollect,
    toggleCollect,
    followCamera,
    goNextLevel,
    dismissComplete,
    startNewGame,
  }
}

export type GameController = ReturnType<typeof useGame>
