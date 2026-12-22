import { createBoard } from './board'
import { CONFIG } from './config'
import { numeralMask } from './numerals'
import { nextFloat, nextInt } from './rng'
import type { Rng } from './rng'
import { Cell } from './types'
import type { Board } from './types'

const COLOUR_COUNT = 7

export function colourWeights(level: number): number[] {
  const t = level / CONFIG.MAX_LEVEL
  const k = CONFIG.COLOR_K_START + (CONFIG.COLOR_K_END - CONFIG.COLOR_K_START) * t
  const raw = Array.from({ length: COLOUR_COUNT }, (_, i) => Math.exp(-k * i))
  const total = raw.reduce((a, b) => a + b, 0)
  return raw.map((w) => w / total)
}

export function generateLevel(level: number, rng: Rng): Board {
  const size = CONFIG.BOARD_SIZE
  const mask = numeralMask(level, size)
  const board = createBoard(size)

  const nonWhite: number[] = []
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === 1) board.kind[i] = Cell.White
    else nonWhite.push(i)
  }

  const silverCount = Math.round(CONFIG.SILVER_RATE * nonWhite.length)
  // Partial Fisher-Yates: the first silverCount entries become the silver cells.
  for (let i = 0; i < silverCount; i++) {
    const j = i + nextInt(rng, nonWhite.length - i)
    ;[nonWhite[i], nonWhite[j]] = [nonWhite[j], nonWhite[i]]
    board.kind[nonWhite[i]] = Cell.Silver
  }

  const cumulative: number[] = []
  colourWeights(level).reduce((acc, w) => {
    cumulative.push(acc + w)
    return acc + w
  }, 0)
  for (let i = silverCount; i < nonWhite.length; i++) {
    const r = nextFloat(rng)
    const bucket = cumulative.findIndex((c) => r < c)
    board.kind[nonWhite[i]] = Cell.Red + (bucket === -1 ? COLOUR_COUNT - 1 : bucket)
  }
  return board
}
