import { CONFIG } from '../core/config'
import type { GameState } from '../core/game'
import { Cell } from '../core/types'
import type { Camera } from './camera'

type Aim = { x: number; y: number; angle: number }
type Rgb = readonly [number, number, number]

const FOG: Rgb = [0, 0, 0]
const OPEN_SPACE: Rgb = [0x1b, 0x26, 0x22]
const WHITE: Rgb = [0xf5, 0xf5, 0xf0]
const SILVER: Rgb = [0xc9, 0xd1, 0xd9]
const GOLDEN: Rgb = [0xf5, 0xc5, 0x42]
const RAINBOW: Record<number, Rgb> = {
  [Cell.Red]: [0xe0, 0x50, 0x3e],
  [Cell.Orange]: [0xee, 0x8b, 0x3a],
  [Cell.Yellow]: [0xf2, 0xcf, 0x4a],
  [Cell.Green]: [0x5c, 0xbf, 0x6a],
  [Cell.Blue]: [0x4a, 0x90, 0xd9],
  [Cell.Indigo]: [0x5b, 0x5f, 0xc7],
  [Cell.Violet]: [0x9b, 0x5d, 0xe5],
}

const BALL_RADIUS = 0.35
const GRID_MIN_ZOOM = 12

let offscreen: HTMLCanvasElement | null = null
let offscreenCtx: CanvasRenderingContext2D | null = null
let image: ImageData | null = null

function ensureOffscreen(size: number): void {
  if (offscreen && offscreenCtx && image && offscreen.width === size) return
  offscreen = document.createElement('canvas')
  offscreen.width = size
  offscreen.height = size
  offscreenCtx = offscreen.getContext('2d')
  if (!offscreenCtx) throw new Error('2d context unavailable')
  image = offscreenCtx.createImageData(size, size)
}

function cellColour(kind: number, revealed: boolean, t: number, x: number, y: number): Rgb {
  if (kind === Cell.Empty) return OPEN_SPACE
  if (!revealed) return FOG
  if (kind === Cell.White) return WHITE
  if (kind === Cell.Golden) return GOLDEN
  if (kind === Cell.Silver) {
    const shimmer = 0.08 * Math.sin(t * 2.5 + (x + y) * 0.6)
    return [
      Math.min(255, SILVER[0] * (1 + shimmer)),
      Math.min(255, SILVER[1] * (1 + shimmer)),
      Math.min(255, SILVER[2] * (1 + shimmer)),
    ]
  }
  return RAINBOW[kind] ?? FOG
}

function paintBoard(s: GameState, t: number): void {
  const { board } = s
  const data = image!.data
  for (let i = 0; i < board.kind.length; i++) {
    const [r, g, b] = cellColour(
      board.kind[i],
      board.revealed[i] === 1,
      t,
      i % board.size,
      Math.floor(i / board.size),
    )
    const o = i * 4
    data[o] = r
    data[o + 1] = g
    data[o + 2] = b
    data[o + 3] = 255
  }
  offscreenCtx!.putImageData(image!, 0, 0)
}

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  s: GameState,
  cam: Camera,
  aim: Aim | null,
  t: number,
): void {
  const viewW = ctx.canvas.width
  const viewH = ctx.canvas.height
  const size = s.board.size
  ensureOffscreen(size)
  paintBoard(s, t)

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#0b0f0e'
  ctx.fillRect(0, 0, viewW, viewH)

  ctx.setTransform(
    cam.zoom,
    0,
    0,
    cam.zoom,
    viewW / 2 - cam.cx * cam.zoom,
    viewH / 2 - cam.cy * cam.zoom,
  )
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(offscreen!, 0, 0)

  if (cam.zoom >= GRID_MIN_ZOOM) drawGrid(ctx, cam, viewW, viewH, size)

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.lineWidth = 2 / cam.zoom
  ctx.strokeRect(0, 0, size, size)

  if (aim) drawAim(ctx, aim, cam.zoom)
  drawBalls(ctx, s)

  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  viewW: number,
  viewH: number,
  size: number,
): void {
  const x0 = Math.max(0, Math.floor(cam.cx - viewW / 2 / cam.zoom))
  const x1 = Math.min(size, Math.ceil(cam.cx + viewW / 2 / cam.zoom))
  const y0 = Math.max(0, Math.floor(cam.cy - viewH / 2 / cam.zoom))
  const y1 = Math.min(size, Math.ceil(cam.cy + viewH / 2 / cam.zoom))
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)'
  ctx.lineWidth = 1 / cam.zoom
  ctx.beginPath()
  for (let x = x0; x <= x1; x++) {
    ctx.moveTo(x, y0)
    ctx.lineTo(x, y1)
  }
  for (let y = y0; y <= y1; y++) {
    ctx.moveTo(x0, y)
    ctx.lineTo(x1, y)
  }
  ctx.stroke()
}

function drawAim(ctx: CanvasRenderingContext2D, aim: Aim, zoom: number): void {
  const length = CONFIG.BOARD_SIZE
  const sx = aim.x + 0.5
  const sy = aim.y + 0.5
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)'
  ctx.lineWidth = 2 / zoom
  ctx.setLineDash([6 / zoom, 6 / zoom])
  ctx.beginPath()
  ctx.moveTo(sx, sy)
  ctx.lineTo(sx + Math.cos(aim.angle) * length, sy + Math.sin(aim.angle) * length)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawBalls(ctx: CanvasRenderingContext2D, s: GameState): void {
  const [r, g, b] = RAINBOW[Cell.Red]
  for (const ball of s.balls) {
    const glow = ctx.createRadialGradient(ball.x, ball.y, 0, ball.x, ball.y, BALL_RADIUS)
    glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`)
    glow.addColorStop(0.6, `rgba(${r}, ${g}, ${b}, 0.9)`)
    glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.35)`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2)
    ctx.fill()
  }
}
