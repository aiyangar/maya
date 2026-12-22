import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { panBy, screenToCell, zoomAt } from '../render/camera'
import { aimAngle, classifyPointerDown, nearestBall } from './input'
import type { Point } from './input'
import type { GameController } from './useGame'

const COLLECT_REACH_CELLS = 1
const MIN_LAUNCH_DRAG_CELLS = 0.5
const WHEEL_ZOOM_RATE = 0.0015

type Gesture =
  | { kind: 'none' }
  | { kind: 'aim'; start: Point }
  | { kind: 'pan'; last: Point }
  | { kind: 'pinch'; distance: number; mid: Point }

export function GameCanvas({ game }: { game: GameController }) {
  const { canvasRef, cameraRef, setCamera, isLocked } = game
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture>({ kind: 'none' })

  const toBuffer = (clientX: number, clientY: number): Point => {
    const canvas = canvasRef.current!
    const rect = canvas.getBoundingClientRect()
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    }
  }

  const toWorld = (p: Point): Point => {
    const canvas = canvasRef.current!
    return screenToCell(game.cameraRef.current, p.x, p.y, canvas.width, canvas.height)
  }

  const pinchMetrics = () => {
    const [a, b] = [...pointers.current.values()]
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (isLocked()) return
      const rect = canvas.getBoundingClientRect()
      const sx = (e.clientX - rect.left) * (canvas.width / rect.width)
      const sy = (e.clientY - rect.top) * (canvas.height / rect.height)
      const factor = Math.exp(-e.deltaY * WHEEL_ZOOM_RATE)
      setCamera(zoomAt(cameraRef.current, sx, sy, factor, canvas.width, canvas.height))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [canvasRef, cameraRef, setCamera, isLocked])

  const cancelGesture = () => {
    game.setAim(null)
    gesture.current = { kind: 'none' }
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    game.resumeAudio()
    if (game.isLocked()) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toBuffer(e.clientX, e.clientY)
    pointers.current.set(e.pointerId, p)

    if (pointers.current.size === 2) {
      game.setAim(null)
      gesture.current = { kind: 'pinch', ...pinchMetrics() }
      return
    }
    if (pointers.current.size > 2) return

    const world = toWorld(p)
    const cell = { x: Math.floor(world.x), y: Math.floor(world.y) }
    const s = game.stateRef.current
    const ballAt = nearestBall(s.balls, world.x, world.y, COLLECT_REACH_CELLS)
    switch (classifyPointerDown(s, cell, game.armedRef.current, ballAt)) {
      case 'mine':
        game.placeMineAt(cell.x, cell.y)
        gesture.current = { kind: 'none' }
        break
      case 'collect':
        game.collect(ballAt!)
        gesture.current = { kind: 'none' }
        break
      case 'aim':
        game.setAim({ x: cell.x, y: cell.y, angle: aimAngle(cell, world) })
        gesture.current = { kind: 'aim', start: world }
        break
      case 'pan':
        gesture.current = { kind: 'pan', last: p }
        break
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    const p = toBuffer(e.clientX, e.clientY)
    pointers.current.set(e.pointerId, p)
    if (game.isLocked()) {
      if (gesture.current.kind !== 'none') cancelGesture()
      return
    }
    const g = gesture.current
    const canvas = canvasRef.current!

    if (g.kind === 'pinch' && pointers.current.size >= 2) {
      const { distance, mid } = pinchMetrics()
      let cam = panBy(game.cameraRef.current, mid.x - g.mid.x, mid.y - g.mid.y)
      if (g.distance > 0 && distance > 0) {
        cam = zoomAt(cam, mid.x, mid.y, distance / g.distance, canvas.width, canvas.height)
      }
      game.setCamera(cam)
      gesture.current = { kind: 'pinch', distance, mid }
    } else if (g.kind === 'pan') {
      game.setCamera(panBy(game.cameraRef.current, p.x - g.last.x, p.y - g.last.y))
      gesture.current = { kind: 'pan', last: p }
    } else if (g.kind === 'aim' && game.aimRef.current) {
      const aim = game.aimRef.current
      game.setAim({ ...aim, angle: aimAngle(aim, toWorld(p)) })
    }
  }

  const endPointer = (e: ReactPointerEvent<HTMLCanvasElement>, launch: boolean) => {
    if (!pointers.current.delete(e.pointerId)) return
    if (game.isLocked()) {
      cancelGesture()
      return
    }
    const g = gesture.current
    const aim = game.aimRef.current
    if (g.kind === 'aim' && aim) {
      const end = toWorld(toBuffer(e.clientX, e.clientY))
      const drag = Math.hypot(end.x - g.start.x, end.y - g.start.y)
      if (launch && drag >= MIN_LAUNCH_DRAG_CELLS) {
        game.launch(aim.x, aim.y, aimAngle(aim, end))
      }
      game.setAim(null)
    }
    gesture.current = { kind: 'none' }
  }

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 block h-full w-full touch-none select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endPointer(e, true)}
      onPointerCancel={(e) => endPointer(e, false)}
      onContextMenu={(e) => e.preventDefault()}
    />
  )
}
