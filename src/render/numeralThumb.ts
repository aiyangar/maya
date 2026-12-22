import { CONFIG } from '../core/config'
import { numeralMask } from '../core/numerals'

export function numeralThumbPixels(level: number, px: number): Uint8Array {
  const size = CONFIG.BOARD_SIZE
  const mask = numeralMask(level, size)
  const out = new Uint8Array(px * px)
  for (let y = 0; y < size; y++) {
    const ty = Math.floor((y * px) / size)
    for (let x = 0; x < size; x++) {
      if (mask[y * size + x]) out[ty * px + Math.floor((x * px) / size)] = 1
    }
  }
  return out
}
