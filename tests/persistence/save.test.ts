import { describe, expect, it } from 'vitest'
import { CONFIG } from '../../src/core/config'
import { launchBall, newGame, placeMine, tick } from '../../src/core/game'
import type { GameState } from '../../src/core/game'
import { deserialize, loadGame, saveGame, serialize } from '../../src/persistence/save'

function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? (m.get(k) as string) : null),
    key: (i) => Array.from(m.keys())[i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

function midLevelState(): GameState {
  const s = newGame(12345)
  placeMine(s, 50, 50)
  launchBall(s, 50, 50, 0.7)
  s.tray = 2
  launchBall(s, 50, 50, 2.1)
  for (let i = 0; i < 40; i++) tick(s, 1 / 30)
  return s
}

describe('save', () => {
  it('round-trips a mid-level state and continues identically', () => {
    const a = midLevelState()
    expect(a.balls.length).toBeGreaterThan(0)
    const b = deserialize(serialize(a))
    expect(b).toEqual(a)
    expect(b).not.toBeNull()
    for (let i = 0; i < 60; i++) {
      expect(tick(b as GameState, 1 / 30)).toEqual(tick(a, 1 / 30))
    }
    expect(b).toEqual(a)
  })

  it('rejects garbage, wrong shape and wrong versions', () => {
    const good = JSON.parse(serialize(newGame(1)))
    expect(deserialize('not json{')).toBeNull()
    expect(deserialize('{"a":1}')).toBeNull()
    expect(deserialize('null')).toBeNull()
    expect(deserialize(JSON.stringify({ ...good, version: 0 }))).toBeNull()
    expect(deserialize(JSON.stringify({ ...good, version: CONFIG.SAVE_VERSION + 1 }))).toBeNull()
    expect(deserialize(JSON.stringify({ version: CONFIG.SAVE_VERSION, state: {} }))).toBeNull()
  })

  it('rejects structurally invalid fields', () => {
    const good = JSON.parse(serialize(midLevelState()))
    const mutate = (fn: (st: any) => void) => {
      const c = JSON.parse(JSON.stringify(good))
      fn(c.state)
      return JSON.stringify(c)
    }
    expect(deserialize(mutate((st) => (st.board.kind = 'AAAA')))).toBeNull()
    expect(deserialize(mutate((st) => (st.board.size = 10)))).toBeNull()
    expect(deserialize(mutate((st) => (st.balls[0].x = null)))).toBeNull()
    expect(deserialize(mutate((st) => (st.balls[0].kind = 'bomb')))).toBeNull()
    expect(deserialize(mutate((st) => (st.phase = 'bogus')))).toBeNull()
    expect(deserialize(mutate((st) => (st.rng.state = 'x')))).toBeNull()
    expect(deserialize(mutate((st) => (st.coins = null)))).toBeNull()
    expect(deserialize(mutate((st) => (st.balls = {})))).toBeNull()
  })

  it('loadGame returns null on empty storage and on corrupt data', () => {
    const st = memoryStorage()
    expect(loadGame(st)).toBeNull()
    st.setItem('maya.save', 'garbage')
    expect(loadGame(st)).toBeNull()
  })

  it('saveGame then loadGame restores the state', () => {
    const st = memoryStorage()
    const s = midLevelState()
    saveGame(s, st)
    expect(loadGame(st)).toEqual(s)
  })

  it('saveGame swallows storage errors', () => {
    const st = memoryStorage()
    st.setItem = () => {
      throw new Error('quota')
    }
    expect(() => saveGame(newGame(1), st)).not.toThrow()
  })

  it('loadGame returns null when no localStorage exists', () => {
    expect(loadGame()).toBeNull()
  })
})

describe('blocked storage', () => {
  it('loadGame returns null and saveGame does not throw when localStorage access throws', () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      expect(loadGame()).toBeNull()
      expect(() => saveGame(newGame(1))).not.toThrow()
    } finally {
      if (desc) Object.defineProperty(globalThis, 'localStorage', desc)
      else delete (globalThis as { localStorage?: unknown }).localStorage
    }
  })
})
