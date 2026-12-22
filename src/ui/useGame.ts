import { useCallback, useEffect, useRef, useState } from 'react'
import { createSynth } from '../audio/synth'
import { CONFIG } from '../core/config'
import type { GameEvent } from '../core/events'
import { buySkill, collectRandomBall, launchBall, newGame, placeMine, tick } from '../core/game'
import type { GameState, Phase } from '../core/game'
import { findRevealedGolden } from '../core/predict'
import { buy, canBuy, cloneSkills, nextCost, sameSkills } from '../core/skills'
import type { NodeId } from '../core/skills'
import { creditScore, loadProgress, saveProgress, unlockAfter } from '../persistence/progress'
import type { Progress } from '../persistence/progress'
import { fitBounds, followStep, openBounds } from '../render/camera'
import type { Bounds, Camera, CameraTarget } from '../render/camera'
import { drawFrame } from '../render/renderer'
import { snapToAxis } from '../physics/ball'
import type { BallKind } from '../physics/ball'
import { activateBoost, boostScale, cancelBoost, createBoost, frameGameDt } from './boost'
import type { Boost } from './boost'
import { duckGain, timeScale } from './ceremony'
import { ceremonyCameraTarget, restoredCamera, useCeremony } from './useCeremony'

export type Aim = { x: number; y: number; angle: number }

export type Screen = 'select' | 'playing' | 'finished'

export type HudSnapshot = {
  level: number
  phase: Phase
  score: number
  total: number
  coins: number
  tray: number
  collectOwned: boolean
  collectCooldown: number
  armedCollect: boolean
  boostOwned: boolean
  piercingOwned: boolean
  explosiveOwned: boolean
  rookOwned: boolean
  seerOwned: boolean
  lightningOwned: boolean
  ballKind: BallKind
  boostActive: number
  boostCooldown: number
  cameraManual: boolean
  goldenFound: boolean
  locked: boolean
}

const WHOLE_BOARD: Bounds = { minX: 0, minY: 0, maxX: CONFIG.BOARD_SIZE - 1, maxY: CONFIG.BOARD_SIZE - 1 }
const SNAPSHOT_INTERVAL_S = 0.1
const IMPORTANT_EVENTS = new Set<GameEvent['type']>(['levelComplete', 'ballEarned', 'silver', 'mine'])
const CEREMONY_CAMERA_SPEEDUP = 2
const SCALED_MAX_FRAME_DT = CONFIG.MAX_FRAME_DT * CONFIG.BOOST_SCALE

function wallClock(): number {
  return performance.now() / 1000
}

function cameraTarget(s: GameState, viewW: number, viewH: number): CameraTarget {
  const open = s.phase === 'playing' ? openBounds(s.board) : null
  return open ? fitBounds(open, viewW, viewH, 6) : fitBounds(WHOLE_BOARD, viewW, viewH, 2)
}

function takeSnapshot(
  s: GameState,
  total: number,
  cameraManual: boolean,
  armedCollect: boolean,
  boost: Boost,
  locked: boolean,
  nowReal: number,
  ballKind: BallKind,
): HudSnapshot {
  return {
    level: s.level,
    phase: s.phase,
    score: s.stats.score,
    total,
    coins: s.coins,
    tray: s.tray,
    collectOwned: s.skills.collect,
    collectCooldown: Math.ceil(Math.max(0, s.collectReadyAtReal - nowReal)),
    armedCollect,
    boostOwned: s.skills.timeBoost,
    piercingOwned: s.skills.piercing,
    explosiveOwned: s.skills.explosive,
    rookOwned: s.skills.rook,
    seerOwned: s.skills.seer,
    lightningOwned: s.skills.lightning,
    ballKind,
    boostActive: Math.ceil(Math.max(0, boost.activeUntil - nowReal)),
    boostCooldown: Math.ceil(Math.max(0, boost.readyAt - nowReal)),
    cameraManual,
    goldenFound: s.goldenFound,
    locked,
  }
}

function sameSnapshot(a: HudSnapshot, b: HudSnapshot): boolean {
  return (Object.keys(a) as (keyof HudSnapshot)[]).every((k) => a[k] === b[k])
}

function availableKind(s: GameState, kind: BallKind): BallKind {
  if (kind === 'piercing' && !s.skills.piercing) return 'red'
  if (kind === 'explosive' && !s.skills.explosive) return 'red'
  if (kind === 'rook' && !s.skills.rook) return 'red'
  if (kind === 'seer' && !s.skills.seer) return 'red'
  if (kind === 'lightning' && !s.skills.lightning) return 'red'
  return kind
}

function startState(level: number, p: Progress): GameState {
  return newGame(Date.now() >>> 0, level, {
    coins: p.coins,
    skills: cloneSkills(p.skills),
  })
}

export function useGame() {
  const [initialProgress] = useState(loadProgress)
  const [initial] = useState(() => startState(0, initialProgress))
  const [synth] = useState(createSynth)
  const [progress, setProgress] = useState<Progress>(initialProgress)
  const [screen, setScreen] = useState<Screen>('select')
  const progressRef = useRef<Progress>(initialProgress)
  const creditedRef = useRef(0)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const stateRef = useRef<GameState>(initial)
  const cameraRef = useRef<Camera>({ cx: 50, cy: 50, zoom: 1, mode: 'auto' })
  const needsFitRef = useRef(true)
  const aimRef = useRef<Aim | null>(null)
  const armedRef = useRef(false)
  const boostRef = useRef<Boost>(createBoost())
  const ballKindRef = useRef<BallKind>('red')
  const { ceremonyRef, burstRef, flashRef, blastsRef, sightsRef, boltsRef, isLocked, handleEvent: handleCeremonyEvent, advance, reset: resetCeremony } =
    useCeremony()
  const [hud, setHud] = useState<HudSnapshot>(() =>
    takeSnapshot(initial, initialProgress.lifetimeScore, false, false, createBoost(), false, wallClock(), 'red'),
  )
  const [showComplete, setShowComplete] = useState(false)
  const [treeOpen, setTreeOpen] = useState(false)
  const treeOpenRef = useRef(false)
  const pausedTotalRef = useRef(0)
  const pausedAtRef = useRef<number | null>(null)

  const realNow = useCallback(() => (pausedAtRef.current ?? wallClock()) - pausedTotalRef.current, [])

  const commitProgress = useCallback((p: Progress) => {
    progressRef.current = p
    setProgress(p)
    saveProgress(p)
  }, [])

  const credit = useCallback(() => {
    const next = creditScore(progressRef.current, stateRef.current.stats.score, creditedRef.current)
    creditedRef.current = next.credited
    if (next.progress !== progressRef.current) commitProgress(next.progress)
  }, [commitProgress])

  const syncWallet = useCallback(() => {
    const s = stateRef.current
    const p = progressRef.current
    if (s.coins === p.coins && sameSkills(s.skills, p.skills)) return
    commitProgress({ ...p, coins: s.coins, skills: cloneSkills(s.skills) })
  }, [commitProgress])

  const refreshHud = useCallback(() => {
    const s = stateRef.current
    if (armedRef.current && (s.phase !== 'playing' || realNow() < s.collectReadyAtReal)) armedRef.current = false
    ballKindRef.current = availableKind(s, ballKindRef.current)
    const c = ceremonyRef.current
    const realCamera = c.phase !== 'idle' && c.savedCamera ? c.savedCamera : cameraRef.current
    const total = progressRef.current.lifetimeScore + s.stats.score - creditedRef.current
    const next = takeSnapshot(s, total, realCamera.mode === 'manual', armedRef.current, boostRef.current, isLocked(), realNow(), ballKindRef.current)
    setHud((prev) => (sameSnapshot(prev, next) ? prev : next))
  }, [ceremonyRef, isLocked, realNow])

  const handleEvents = useCallback(
    (events: GameEvent[]) => {
      let important = false
      for (const e of events) {
        synth.play(e)
        if (IMPORTANT_EVENTS.has(e.type)) important = true
        if (e.type === 'levelComplete') {
          commitProgress(unlockAfter(progressRef.current, stateRef.current.level))
          credit()
        }
        if (handleCeremonyEvent(e, cameraRef.current).openPanel) setShowComplete(true)
      }
      syncWallet()
      if (important) refreshHud()
    },
    [synth, refreshHud, handleCeremonyEvent, commitProgress, credit, syncWallet],
  )

  const playing = screen === 'playing'

  useEffect(() => {
    if (!playing) return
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
      if (treeOpenRef.current) {
        drawFrame(ctx, s, cameraRef.current, null, now / 1000, { burst: burstRef.current, flash: flashRef.current, blasts: blastsRef.current, sights: sightsRef.current, bolts: boltsRef.current })
        return
      }
      const startPhase = ceremonyRef.current.phase
      const realDt = Math.min(Math.max(dt, 0), CONFIG.MAX_FRAME_DT)
      const scale = startPhase !== 'idle' ? timeScale(ceremonyRef.current) : boostScale(boostRef.current, realNow())
      const gameDt = frameGameDt(realDt, scale, findRevealedGolden(s.board) !== null)
      handleEvents(tick(s, gameDt, SCALED_MAX_FRAME_DT))

      if (needsFitRef.current) {
        cameraRef.current = { ...fitBounds(WHOLE_BOARD, w, h, 2), mode: 'auto' }
        needsFitRef.current = false
      }
      const step = advance(s, cameraRef.current, dt, startPhase)
      if (startPhase === 'idle' && ceremonyRef.current.phase !== 'idle') {
        boostRef.current = cancelBoost(boostRef.current, realNow())
      }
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
      drawFrame(ctx, s, cameraRef.current, aimRef.current, now / 1000, { burst: burstRef.current, flash: flashRef.current, blasts: blastsRef.current, sights: sightsRef.current, bolts: boltsRef.current })

      sinceSnapshot += dt
      if (sinceSnapshot >= SNAPSHOT_INTERVAL_S) {
        sinceSnapshot = 0
        refreshHud()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [playing, handleEvents, refreshHud, advance, isLocked, ceremonyRef, burstRef, flashRef, blastsRef, sightsRef, boltsRef, synth, realNow])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') credit()
    }
    window.addEventListener('pagehide', credit)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', credit)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [credit])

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
    aimRef.current = aim && ballKindRef.current === 'rook' ? { ...aim, angle: snapToAxis(aim.angle) } : aim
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
      if (launchBall(stateRef.current, x, y, angle, availableKind(stateRef.current, ballKindRef.current))) refreshHud()
    },
    [refreshHud],
  )

  const selectBallKind = useCallback(
    (kind: BallKind) => {
      if (isLocked()) return
      ballKindRef.current = availableKind(stateRef.current, kind)
      refreshHud()
    },
    [isLocked, refreshHud],
  )

  const collectRandom = useCallback(() => {
    collectRandomBall(stateRef.current, realNow())
    armedRef.current = false
    refreshHud()
  }, [refreshHud, realNow])

  const activateTimeBoost = useCallback(() => {
    const s = stateRef.current
    if (!s.skills.timeBoost || s.phase !== 'playing' || isLocked()) return
    const next = activateBoost(boostRef.current, realNow())
    if (!next) return
    boostRef.current = next
    refreshHud()
  }, [isLocked, realNow, refreshHud])

  const openTree = useCallback(() => {
    if (treeOpenRef.current) return
    treeOpenRef.current = true
    pausedAtRef.current = wallClock()
    aimRef.current = null
    setTreeOpen(true)
  }, [])

  const closeTree = useCallback(() => {
    if (!treeOpenRef.current) return
    treeOpenRef.current = false
    if (pausedAtRef.current !== null) pausedTotalRef.current += wallClock() - pausedAtRef.current
    pausedAtRef.current = null
    setTreeOpen(false)
    refreshHud()
  }, [refreshHud])

  const buySkillById = useCallback(
    (id: NodeId) => {
      if (playing) {
        if (buySkill(stateRef.current, id)) {
          syncWallet()
          refreshHud()
        }
        return
      }
      const p = progressRef.current
      if (!canBuy(p.skills, id, p.coins)) return
      commitProgress({ ...p, coins: p.coins - nextCost(p.skills, id)!, skills: buy(p.skills, id) })
    },
    [playing, syncWallet, refreshHud, commitProgress],
  )

  const toggleCollect = useCallback(() => {
    if (armedRef.current && window.matchMedia('(pointer: coarse)').matches) {
      collectRandom()
      return
    }
    armedRef.current = !armedRef.current
    refreshHud()
  }, [collectRandom, refreshHud])

  const followCamera = useCallback(() => {
    cameraRef.current = { ...cameraRef.current, mode: 'auto' }
    refreshHud()
  }, [refreshHud])

  const startLevel = useCallback(
    (level: number) => {
      stateRef.current = startState(level, progressRef.current)
      creditedRef.current = 0
      resetCeremony()
      cameraRef.current = { cx: 50, cy: 50, zoom: 1, mode: 'auto' }
      aimRef.current = null
      armedRef.current = false
      boostRef.current = createBoost()
      needsFitRef.current = true
      setShowComplete(false)
      setScreen('playing')
      refreshHud()
    },
    [refreshHud, resetCeremony],
  )

  const goNextLevel = useCallback(() => {
    credit()
    const level = stateRef.current.level
    if (level < CONFIG.MAX_LEVEL) {
      startLevel(level + 1)
    } else {
      setShowComplete(false)
      setScreen('finished')
    }
  }, [credit, startLevel])

  const goToLevels = useCallback(() => {
    credit()
    resetCeremony()
    synth.setDuck(duckGain(ceremonyRef.current))
    aimRef.current = null
    armedRef.current = false
    boostRef.current = createBoost()
    setShowComplete(false)
    setScreen('select')
  }, [credit, resetCeremony, synth, ceremonyRef])

  const dismissComplete = useCallback(() => setShowComplete(false), [])

  return {
    canvasRef,
    stateRef,
    cameraRef,
    aimRef,
    armedRef,
    hud,
    progress,
    screen,
    isLocked,
    setAim,
    showComplete,
    resumeAudio,
    setCamera,
    placeMineAt,
    launch,
    selectBallKind,
    collectRandom,
    realNow,
    treeOpen,
    openTree,
    closeTree,
    buySkill: buySkillById,
    toggleCollect,
    activateTimeBoost,
    followCamera,
    startLevel,
    goNextLevel,
    goToLevels,
    dismissComplete,
  }
}

export type GameController = ReturnType<typeof useGame>
