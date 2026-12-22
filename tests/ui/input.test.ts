import { describe, expect, it } from 'vitest'
import { createBoard, idx } from '../../src/core/board'
import { CONFIG } from '../../src/core/config'
import { newGame } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { Cell } from '../../src/core/types'
import { makeBall } from '../../src/physics/ball'
import { aimAngle, classifyPointerDown, nearestBall } from '../../src/ui/input'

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
    expect(classifyPointerDown(s, { x: 50, y: 50 }, false, null)).toBe('mine')
  })

  it('pans when placingMine but the cell is off the board', () => {
    const s = newGame(1)
    expect(classifyPointerDown(s, { x: -1, y: 50 }, false, null)).toBe('pan')
  })

  it('aims from an open cell when the tray has balls', () => {
    expect(classifyPointerDown(playing(), { x: 10, y: 10 }, false, null)).toBe('aim')
  })

  it('pans from an open cell when the tray is empty', () => {
    const s = playing()
    s.tray = 0
    expect(classifyPointerDown(s, { x: 10, y: 10 }, false, null)).toBe('pan')
  })

  it('pans from a solid cell', () => {
    expect(classifyPointerDown(playing(), { x: 11, y: 10 }, false, null)).toBe('pan')
  })

  it('pans off the board', () => {
    expect(classifyPointerDown(playing(), { x: 100, y: 10 }, false, null)).toBe('pan')
  })

  it('collects when armed and a ball is under the pointer', () => {
    expect(classifyPointerDown(playing(), { x: 10, y: 10 }, true, 3)).toBe('collect')
  })

  it('does not collect when armed without a ball under the pointer', () => {
    expect(classifyPointerDown(playing(), { x: 10, y: 10 }, true, null)).toBe('aim')
  })

  it('does not collect when not armed', () => {
    expect(classifyPointerDown(playing(), { x: 10, y: 10 }, false, 3)).toBe('aim')
  })

  it('pans when finished', () => {
    const s = playing()
    s.phase = 'finished'
    expect(classifyPointerDown(s, { x: 10, y: 10 }, true, 3)).toBe('pan')
  })
})

describe('nearestBall', () => {
  const balls = [makeBall(1, 10, 10, 0, 1), makeBall(2, 12, 10, 0, 1)]

  it('returns the closest ball within reach', () => {
    expect(nearestBall(balls, 11.9, 10.5, 1)).toBe(2)
  })

  it('returns null when nothing is within reach', () => {
    expect(nearestBall(balls, 20, 20, 1)).toBeNull()
  })

  it('includes a ball exactly at the reach distance', () => {
    expect(nearestBall(balls, 10.5, 11.5, 1)).toBe(1)
  })
})

describe('aimAngle', () => {
  it('measures from the launch cell centre to the point', () => {
    expect(aimAngle({ x: 10, y: 10 }, { x: 12.5, y: 10.5 })).toBeCloseTo(0)
    expect(aimAngle({ x: 10, y: 10 }, { x: 10.5, y: 12.5 })).toBeCloseTo(Math.PI / 2)
  })
})
