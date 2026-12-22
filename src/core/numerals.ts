import { CONFIG } from './config'

const BOX_MIN = CONFIG.GLYPH_BOX.min
const BOX_SIZE = CONFIG.GLYPH_BOX.max - CONFIG.GLYPH_BOX.min + 1
const DOT = 10
const DOT_GAP = 5
const BAR_H = 10
const BAR_GAP = 5
const SHELL_SCALE = 5

const SHELL = [
  '#..#..#..#..#..#',
  '#..#..#..#..#..#',
  '#..#..#..#..#..#',
  '##.#..#..#..#.##',
  '.##############.',
  '..############..',
  '....########....',
]

export function mayaDigits(n: number): number[] {
  if (n < 20) return [n]
  return [...mayaDigits(Math.floor(n / 20)), n % 20]
}

type Painter = (x: number, y: number, w: number, h: number, round?: boolean) => void

function drawShell(paint: Painter, top: number, regionHeight: number) {
  const w = SHELL[0].length * SHELL_SCALE
  const h = SHELL.length * SHELL_SCALE
  const left = BOX_MIN + Math.floor((BOX_SIZE - w) / 2)
  const y0 = top + Math.floor((regionHeight - h) / 2)
  SHELL.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (row[c] === '#') paint(left + c * SHELL_SCALE, y0 + r * SHELL_SCALE, SHELL_SCALE, SHELL_SCALE)
    }
  })
}

function drawDigit(paint: Painter, digit: number, top: number, regionHeight: number) {
  if (digit === 0) return drawShell(paint, top, regionHeight)
  const bars = Math.floor(digit / 5)
  const dots = digit % 5
  const barsH = bars ? bars * BAR_H + (bars - 1) * BAR_GAP : 0
  const dotsH = dots ? DOT : 0
  const totalH = barsH + dotsH + (bars && dots ? BAR_GAP : 0)
  let y = top + Math.floor((regionHeight - totalH) / 2)
  if (dots) {
    const rowW = dots * DOT + (dots - 1) * DOT_GAP
    const x0 = BOX_MIN + Math.floor((BOX_SIZE - rowW) / 2)
    for (let i = 0; i < dots; i++) paint(x0 + i * (DOT + DOT_GAP), y, DOT, DOT, true)
    y += DOT + BAR_GAP
  }
  for (let i = 0; i < bars; i++) paint(BOX_MIN, y + i * (BAR_H + BAR_GAP), BOX_SIZE, BAR_H)
}

export function numeralMask(level: number, size: number): Uint8Array {
  if (!Number.isInteger(level) || level < 0 || level > CONFIG.MAX_LEVEL) {
    throw new RangeError(`level out of range: ${level}`)
  }
  const mask = new Uint8Array(size * size)
  const paint: Painter = (x, y, w, h, round) => {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const corner = (i === 0 || i === w - 1) && (j === 0 || j === h - 1)
        if (round && corner) continue
        mask[(y + j) * size + x + i] = 1
      }
    }
  }
  const digits = mayaDigits(level)
  const regionHeight = BOX_SIZE / digits.length
  digits.forEach((d, k) => drawDigit(paint, d, BOX_MIN + k * regionHeight, regionHeight))
  return mask
}
