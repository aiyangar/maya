import { CONFIG } from '../core/config'
import type { GameState } from '../core/game'
import { Cell } from '../core/types'
import { findRevealedGolden } from '../core/predict'
import type { Camera } from './camera'
import { edgeIndicator } from './indicator'

type Aim = { x: number; y: number; angle: number }
type Rgb = readonly [number, number, number]
export type Burst = { x: number; y: number; age: number }
export type Flash = { x: number; y: number; age: number }
export type BlastRing = { x: number; y: number; age: number }
export type SightRing = { x: number; y: number; radius: number; age: number }
export type BoltFx = { fromX: number; fromY: number; toX: number; toY: number; age: number }
type Fx = {
  burst: Burst | null
  flash?: Flash | null
  blasts?: readonly BlastRing[]
  sights?: readonly SightRing[]
  bolts?: readonly BoltFx[]
}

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
export const BURST_DURATION_S = CONFIG.CEREMONY_BURST_S
const BURST_SPARKS = 12
export const BLAST_DURATION_S = 0.35
const BLAST_START_RADIUS = 0.5
const BLAST_END_RADIUS = 1.8
export const SIGHT_DURATION_S = 0.4
export const BOLT_DURATION_S = 0.2
const SIGHT_START_RADIUS = 0.5

let offscreen: HTMLCanvasElement | null = null
let offscreenCtx: CanvasRenderingContext2D | null = null
let image: ImageData | null = null
const silverCells: number[] = []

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
  if (kind === Cell.Golden) {
    const lift = 0.5 + 0.5 * Math.sin(t * 3)
    return [
      GOLDEN[0] + (255 - GOLDEN[0]) * lift * 0.6,
      GOLDEN[1] + (255 - GOLDEN[1]) * lift * 0.6,
      GOLDEN[2] + (255 - GOLDEN[2]) * lift * 0.6,
    ]
  }
  if (kind === Cell.Silver) {
    const shimmer = 0.15 * Math.sin(t * 2.5 + (x + y) * 0.6)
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
  silverCells.length = 0
  for (let i = 0; i < board.kind.length; i++) {
    const x = i % board.size
    const y = Math.floor(i / board.size)
    const revealed = board.revealed[i] === 1
    if (revealed && board.kind[i] === Cell.Silver) silverCells.push(x, y)
    const [r, g, b] = cellColour(board.kind[i], revealed, t, x, y)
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
  fx?: Fx,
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

  const golden = findRevealedGolden(s.board)
  if (golden) drawHalo(ctx, golden, t)
  drawSilverHalos(ctx, t)

  if (aim) drawAim(ctx, aim, cam.zoom)
  drawBalls(ctx, s, t)
  for (const blast of fx?.blasts ?? []) drawBlast(ctx, blast)
  for (const ring of fx?.sights ?? []) drawSight(ctx, ring)
  for (const bolt of fx?.bolts ?? []) drawBolt(ctx, bolt)
  if (fx?.burst) drawBurst(ctx, fx.burst)
  if (fx?.flash) drawFlash(ctx, fx.flash)

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (golden) drawEdgeArrow(ctx, golden, cam, viewW, viewH, t)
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

const ROOK_RGB = [47, 212, 196] as const
const SEER_RGB = [180, 140, 255] as const
const LIGHTNING_RGB = [255, 225, 77] as const

function drawBalls(ctx: CanvasRenderingContext2D, s: GameState, t: number): void {
  const [r, g, b] = RAINBOW[Cell.Red]
  for (const ball of s.balls) {
    const bx = ball.x + ball.vx * s.accumulator
    const by = ball.y + ball.vy * s.accumulator
    if (ball.kind === 'piercing') {
      drawPiercingBall(ctx, ball, bx, by)
      continue
    }
    if (ball.kind === 'explosive') {
      drawExplosiveBall(ctx, ball.id, bx, by, t)
      continue
    }
    const [cr, cg, cb] = ball.kind === 'rook' ? ROOK_RGB : ball.kind === 'seer' ? SEER_RGB : ball.kind === 'lightning' ? LIGHTNING_RGB : [r, g, b]
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, BALL_RADIUS)
    glow.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 1)`)
    glow.addColorStop(0.6, `rgba(${cr}, ${cg}, ${cb}, 0.9)`)
    glow.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.35)`)
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2)
    ctx.fill()
  }
}

const PIERCING_STREAK_CELLS = 1.2

function drawPiercingBall(ctx: CanvasRenderingContext2D, ball: GameState['balls'][number], bx: number, by: number): void {
  const speed = Math.hypot(ball.vx, ball.vy)
  if (speed > 0) {
    const tx = bx - (ball.vx / speed) * PIERCING_STREAK_CELLS
    const ty = by - (ball.vy / speed) * PIERCING_STREAK_CELLS
    const streak = ctx.createLinearGradient(bx, by, tx, ty)
    streak.addColorStop(0, 'rgba(207, 227, 255, 0.55)')
    streak.addColorStop(1, 'rgba(207, 227, 255, 0)')
    ctx.save()
    ctx.strokeStyle = streak
    ctx.lineWidth = BALL_RADIUS * 1.4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(bx, by)
    ctx.lineTo(tx, ty)
    ctx.stroke()
    ctx.restore()
  }
  const glow = ctx.createRadialGradient(bx, by, 0, bx, by, BALL_RADIUS)
  glow.addColorStop(0, '#cfe3ff')
  glow.addColorStop(1, 'rgba(170, 200, 255, 0.35)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(bx, by, BALL_RADIUS, 0, Math.PI * 2)
  ctx.fill()
}

const EXPLOSIVE_PULSE_HZ = 3
const EXPLOSIVE_PULSE_AMOUNT = 0.1

function drawExplosiveBall(ctx: CanvasRenderingContext2D, id: number, bx: number, by: number, t: number): void {
  const radius = BALL_RADIUS * (1 + EXPLOSIVE_PULSE_AMOUNT * Math.sin(t * EXPLOSIVE_PULSE_HZ * Math.PI * 2 + id))
  const glow = ctx.createRadialGradient(bx, by, 0, bx, by, radius)
  glow.addColorStop(0, '#ffb347')
  glow.addColorStop(1, 'rgba(255, 120, 40, 0.35)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(bx, by, radius, 0, Math.PI * 2)
  ctx.fill()
}

function drawBlast(ctx: CanvasRenderingContext2D, blast: BlastRing): void {
  if (blast.age >= BLAST_DURATION_S || blast.age < 0) return
  const progress = blast.age / BLAST_DURATION_S
  const alpha = 1 - progress
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = `rgba(255, 140, 50, ${0.8 * alpha})`
  ctx.lineWidth = 0.25 * alpha + 0.03
  ctx.beginPath()
  ctx.arc(
    blast.x + 0.5,
    blast.y + 0.5,
    BLAST_START_RADIUS + (BLAST_END_RADIUS - BLAST_START_RADIUS) * progress,
    0,
    Math.PI * 2,
  )
  ctx.stroke()
  ctx.restore()
}

function drawSight(ctx: CanvasRenderingContext2D, ring: SightRing): void {
  if (ring.age >= SIGHT_DURATION_S || ring.age < 0) return
  const progress = ring.age / SIGHT_DURATION_S
  const alpha = 1 - progress
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = `rgba(${SEER_RGB[0]}, ${SEER_RGB[1]}, ${SEER_RGB[2]}, ${0.7 * alpha})`
  ctx.lineWidth = 0.2 * alpha + 0.03
  ctx.beginPath()
  ctx.arc(ring.x + 0.5, ring.y + 0.5, SIGHT_START_RADIUS + (ring.radius - SIGHT_START_RADIUS) * progress, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function hash01(a: number, b: number, c: number): number {
  const n = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return n - Math.floor(n)
}

export function boltPoints(bolt: Pick<BoltFx, 'fromX' | 'fromY' | 'toX' | 'toY'>): { x: number; y: number }[] {
  const { fromX, fromY, toX, toY } = bolt
  const inner = 5 + Math.floor(hash01(fromX, fromY, toX + toY) * 3)
  const dx = toX - fromX
  const dy = toY - fromY
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  const pts = [{ x: fromX, y: fromY }]
  for (let i = 1; i <= inner; i++) {
    const f = i / (inner + 1)
    const h = hash01(fromX + i, fromY - i, toX * 1.7 + toY * 0.3)
    const off = (0.08 + 0.22 * h) * (hash01(toX, toY, i + fromX) < 0.5 ? -1 : 1)
    pts.push({ x: fromX + dx * f + nx * off, y: fromY + dy * f + ny * off })
  }
  pts.push({ x: toX, y: toY })
  return pts
}

function drawBolt(ctx: CanvasRenderingContext2D, bolt: BoltFx): void {
  if (bolt.age >= BOLT_DURATION_S || bolt.age < 0) return
  const alpha = 1 - bolt.age / BOLT_DURATION_S
  const pts = boltPoints(bolt)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y)
  ctx.strokeStyle = `rgba(170, 210, 255, ${0.3 * alpha})`
  ctx.lineWidth = 0.3
  ctx.stroke()
  ctx.strokeStyle = `rgba(235, 245, 255, ${alpha})`
  ctx.lineWidth = 0.1
  ctx.stroke()
  ctx.restore()
}

function drawHalo(ctx: CanvasRenderingContext2D, golden: { x: number; y: number }, t: number): void {
  const cx = golden.x + 0.5
  const cy = golden.y + 0.5
  const radius = 1.2 + 0.8 * (0.5 + 0.5 * Math.sin(t * 3))
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
  halo.addColorStop(0, 'rgba(245, 197, 66, 0.85)')
  halo.addColorStop(1, 'rgba(245, 197, 66, 0)')
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
}

function drawSilverHalos(ctx: CanvasRenderingContext2D, t: number): void {
  if (silverCells.length === 0) return
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < silverCells.length; i += 2) {
    const cx = silverCells[i] + 0.5
    const cy = silverCells[i + 1] + 0.5
    const phase = (silverCells[i] + silverCells[i + 1]) * 0.6
    const radius = 1.1 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.5 + phase))
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
    halo.addColorStop(0, 'rgba(220, 230, 245, 0.75)')
    halo.addColorStop(1, 'rgba(220, 230, 245, 0)')
    ctx.fillStyle = halo
    ctx.beginPath()
    ctx.arc(cx, cy, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
}

function drawFlash(ctx: CanvasRenderingContext2D, flash: Flash): void {
  if (flash.age >= CONFIG.REVEAL_FLASH_S || flash.age < 0) return
  const alpha = 1 - flash.age / CONFIG.REVEAL_FLASH_S
  const cx = flash.x + 0.5
  const cy = flash.y + 0.5
  const radius = 0.5 + flash.age * 8
  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius)
  grad.addColorStop(0, `rgba(255, 244, 200, ${alpha})`)
  grad.addColorStop(1, 'rgba(245, 197, 66, 0)')
  ctx.globalCompositeOperation = 'lighter'
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalCompositeOperation = 'source-over'
}

function drawBurst(ctx: CanvasRenderingContext2D, burst: Burst): void {
  if (burst.age >= BURST_DURATION_S || burst.age < 0) return
  const alpha = 1 - burst.age / BURST_DURATION_S
  const cx = burst.x + 0.5
  const cy = burst.y + 0.5
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = `rgba(245, 197, 66, ${alpha})`
  ctx.lineWidth = 0.3 * alpha + 0.02
  ctx.beginPath()
  ctx.arc(cx, cy, 0.5 + burst.age * 6, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 0.12
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < BURST_SPARKS; i++) {
    const a = (i / BURST_SPARKS) * Math.PI * 2
    const start = burst.age * 8
    ctx.moveTo(cx + Math.cos(a) * start, cy + Math.sin(a) * start)
    ctx.lineTo(cx + Math.cos(a) * (start + 0.6), cy + Math.sin(a) * (start + 0.6))
  }
  ctx.stroke()
  ctx.lineCap = 'butt'
  ctx.globalCompositeOperation = 'source-over'
}

function drawEdgeArrow(
  ctx: CanvasRenderingContext2D,
  golden: { x: number; y: number },
  cam: Camera,
  viewW: number,
  viewH: number,
  t: number,
): void {
  const scale = Math.max(1, viewW / 1200)
  const hit = edgeIndicator({ x: golden.x + 0.5, y: golden.y + 0.5 }, cam, viewW, viewH, 24 * scale)
  if (!hit) return
  const size = 14 * scale * (1 + 0.15 * Math.sin(t * 4))
  ctx.save()
  ctx.translate(hit.x, hit.y)
  ctx.rotate(hit.angle)
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.95)'
  ctx.lineWidth = 4 * scale
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-size * 0.6, -size)
  ctx.lineTo(size * 0.6, 0)
  ctx.lineTo(-size * 0.6, size)
  ctx.stroke()
  ctx.restore()
}
