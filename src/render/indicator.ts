import type { Camera } from './camera'

export function edgeIndicator(
  target: { x: number; y: number },
  cam: Camera,
  viewW: number,
  viewH: number,
  margin: number,
): { x: number; y: number; angle: number } | null {
  const sx = (target.x - cam.cx) * cam.zoom + viewW / 2
  const sy = (target.y - cam.cy) * cam.zoom + viewH / 2
  if (sx >= 0 && sx <= viewW && sy >= 0 && sy <= viewH) return null

  const mx = viewW / 2
  const my = viewH / 2
  const dx = sx - mx
  const dy = sy - my
  const halfW = Math.max(0, mx - margin)
  const halfH = Math.max(0, my - margin)
  const scale = Math.min(
    dx === 0 ? Infinity : halfW / Math.abs(dx),
    dy === 0 ? Infinity : halfH / Math.abs(dy),
  )
  return { x: mx + dx * scale, y: my + dy * scale, angle: Math.atan2(dy, dx) }
}
