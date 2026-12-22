import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { newGame } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { Cell } from '../../src/core/types'
import { aimAngle, classifyPointerDown } from '../../src/ui/input'

function playing(): GameState {
  const s = newGame(1)
  s.board = createBoard(CONFIG.BOARD_SIZE)
  s.board.kind.fill(Cell.Red)
  s.board.kind[idx(s.board, 10, 10)] = Cell.Empty
  s.phase = 'playing'
  s.tray = 1
  return s
}

describe('classifyPointerDown', () => {
  it('places the mine while placingMine', () => {
    const s = newGame(1)
    expect(classifyPointerDown(s, { x: 50, y: 50 })).toBe('mine')
  })

  it('pans when placingMine but the cell is off the board', () => {
    const s = newGame(1)
    expect(classifyPointerDown(s, { x: -1, y: 50 })).toBe('pan')
  })

  it('aims from an open cell when the tray has balls', () => {
    expect(classifyPointerDown(playing(), { x: 10, y: 10 })).toBe('aim')
  })

  it('pans from an open cell when the tray is empty', () => {
    const s = playing()
    s.tray = 0
    expect(classifyPointerDown(s, { x: 10, y: 10 })).toBe('pan')
  })

  it('pans from a solid cell', () => {
    expect(classifyPointerDown(playing(), { x: 11, y: 10 })).toBe('pan')
  })

  it('pans off the board', () => {
    expect(classifyPointerDown(playing(), { x: 100, y: 10 })).toBe('pan')
  })
})

describe('aimAngle', () => {
  it('measures from the launch cell centre to the point', () => {
    expect(aimAngle({ x: 10, y: 10 }, { x: 12.5, y: 10.5 })).toBeCloseTo(0)
    expect(aimAngle({ x: 10, y: 10 }, { x: 10.5, y: 12.5 })).toBeCloseTo(Math.PI / 2)
  })
})
