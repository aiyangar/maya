import { CONFIG } from '../core/config'
import { Cell } from '../core/types'
import type { Board } from '../core/types'

export type Camera = { cx: number; cy: number; zoom: number; mode: 'auto' | 'manual' }
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number }
export type CameraTarget = { cx: number; cy: number; zoom: number }

const MAX_ZOOM = 60
const FOLLOW_RATE = 3

export function openBounds(board: Board): Bounds | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < board.kind.length; i++) {
    if (board.kind[i] !== Cell.Empty) continue
    const x = i % board.size
    const y = Math.floor(i / board.size)
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return maxX < 0 ? null : { minX, minY, maxX, maxY }
}

export function fitBounds(
  b: Bounds,
  viewW: number,
  viewH: number,
  marginCells: number,
): CameraTarget {
  const widthCells = b.maxX + 1 - b.minX + 2 * marginCells
  const heightCells = b.maxY + 1 - b.minY + 2 * marginCells
  return {
    cx: (b.minX + b.maxX + 1) / 2,
    cy: (b.minY + b.maxY + 1) / 2,
    zoom: Math.min(viewW / widthCells, viewH / heightCells),
  }
}

export function screenToCell(
  cam: Camera,
  sx: number,
  sy: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  return {
    x: cam.cx + (sx - viewW / 2) / cam.zoom,
    y: cam.cy + (sy - viewH / 2) / cam.zoom,
  }
}

export function zoomAt(
  cam: Camera,
  screenX: number,
  screenY: number,
  factor: number,
  viewW: number,
  viewH: number,
): Camera {
  const minZoom = Math.min(viewW, viewH) / CONFIG.BOARD_SIZE
  const zoom = Math.min(MAX_ZOOM, Math.max(minZoom, cam.zoom * factor))
  const world = screenToCell(cam, screenX, screenY, viewW, viewH)
  return {
    cx: world.x - (screenX - viewW / 2) / zoom,
    cy: world.y - (screenY - viewH / 2) / zoom,
    zoom,
    mode: 'manual',
  }
}

export function panBy(cam: Camera, dxScreen: number, dyScreen: number): Camera {
  return {
    cx: cam.cx - dxScreen / cam.zoom,
    cy: cam.cy - dyScreen / cam.zoom,
    zoom: cam.zoom,
    mode: 'manual',
  }
}

export function followStep(cam: Camera, target: CameraTarget, dt: number): Camera {
  if (cam.mode === 'manual') return cam
  const k = 1 - Math.exp(-FOLLOW_RATE * dt)
  return {
    cx: cam.cx + (target.cx - cam.cx) * k,
    cy: cam.cy + (target.cy - cam.cy) * k,
    zoom: Math.exp(Math.log(cam.zoom) + (Math.log(target.zoom) - Math.log(cam.zoom)) * k),
    mode: 'auto',
  }
}
