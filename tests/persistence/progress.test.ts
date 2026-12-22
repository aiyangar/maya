import { describe, expect, it } from 'vitest'
import { defaultSkills } from '../../src/core/skills'
import { creditScore, defaultProgress, loadProgress, saveProgress, unlockAfter } from '../../src/persistence/progress'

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

const skillsV3 = {
  ...defaultSkills(),
  collect: true,
  piercing: true,
  rook: true,
  seer: true,
  lightning: true,
  speed: { red: 1, piercing: 4, explosive: 0, rook: 3, seer: 2, lightning: 1 },
  strength: { red: 2, piercing: 0, explosive: 0, rook: 1 },
  sight: { seer: 3 },
  bolts: { lightning: 4 },
}
const valid = { version: 3, highestUnlocked: 7, coins: 12, skills: skillsV3, lifetimeScore: 3400 }
const skillsV2 = { collect: true, timeBoost: false, redStrength: 4, redSpeed: 2, piercing: true, explosive: false }
const validV2 = { version: 2, highestUnlocked: 7, coins: 12, skills: skillsV2, lifetimeScore: 3400 }
const validV1 = { version: 1, highestUnlocked: 7, coins: 12, skills: { collect: true }, lifetimeScore: 3400 }

describe('progress persistence', () => {
  it('defaults on empty storage', () => {
    expect(loadProgress(memoryStorage())).toEqual({
      highestUnlocked: 0,
      coins: 0,
      skills: defaultSkills(),
      lifetimeScore: 0,
    })
  })

  it('round-trips saved progress', () => {
    const st = memoryStorage()
    const p = { highestUnlocked: 7, coins: 12, skills: skillsV3, lifetimeScore: 3400 }
    saveProgress(p, st)
    expect(JSON.parse(st.getItem('maya.progress')!).version).toBe(3)
    expect(loadProgress(st)).toEqual(p)
  })

  it('migrates v2 progress turning red multipliers into levels and keeping purchases and coins', () => {
    const st = memoryStorage()
    st.setItem('maya.progress', JSON.stringify(validV2))
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: {
        collect: true,
        timeBoost: false,
        piercing: true,
        explosive: false,
        rook: false,
        seer: false,
        lightning: false,
        speed: { red: 1, piercing: 0, explosive: 0, rook: 0, seer: 0, lightning: 0 },
        strength: { red: 3, piercing: 0, explosive: 0, rook: 0 },
        sight: { seer: 0 },
        bolts: { lightning: 0 },
      },
      lifetimeScore: 3400,
    })
  })

  it('falls back to default skills when v2 skills are invalid, keeping the rest', () => {
    const badSkills: unknown[] = [
      { ...skillsV2, redStrength: 5 },
      { ...skillsV2, redSpeed: 0 },
      { ...skillsV2, redSpeed: 1.5 },
      { ...skillsV2, piercing: 'yes' },
      null,
    ]
    for (const skills of badSkills) {
      const st = memoryStorage()
      st.setItem('maya.progress', JSON.stringify({ ...validV2, skills }))
      expect(loadProgress(st)).toEqual({ highestUnlocked: 7, coins: 12, skills: defaultSkills(), lifetimeScore: 3400 })
    }
  })

  it('migrates v1 progress to v3 keeping collect and defaulting the rest', () => {
    const st = memoryStorage()
    st.setItem('maya.progress', JSON.stringify(validV1))
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: { ...defaultSkills(), collect: true },
      lifetimeScore: 3400,
    })
  })

  it('rejects v1 progress with an invalid collect flag', () => {
    const st = memoryStorage()
    st.setItem('maya.progress', JSON.stringify({ ...validV1, skills: { collect: 'yes' } }))
    expect(loadProgress(st)).toEqual(defaultProgress())
  })

  it('falls back to default skills when v3 skills are invalid, keeping the rest', () => {
    const badSkills: unknown[] = [
      { ...skillsV3, piercing: 'yes' },
      { ...skillsV3, explosive: 1 },
      { ...skillsV3, speed: { red: 5, piercing: 0, explosive: 0 } },
      { ...skillsV3, speed: { red: 1, piercing: 0 } },
      { ...skillsV3, strength: { red: -1, piercing: 0, explosive: 0 } },
      { ...skillsV3, strength: { red: 1.5, piercing: 0, explosive: 0 } },
      { ...skillsV3, strength: null },
      { ...skillsV3, rook: 'yes' },
      { ...skillsV3, speed: { ...skillsV3.speed, rook: 5 } },
      { ...skillsV3, strength: { ...skillsV3.strength, rook: -1 } },
      { ...skillsV3, strength: { ...skillsV3.strength, rook: 0.5 } },
      { ...skillsV3, seer: 1 },
      { ...skillsV3, speed: { ...skillsV3.speed, seer: 5 } },
      { ...skillsV3, sight: { seer: -1 } },
      { ...skillsV3, sight: { seer: 1.5 } },
      { ...skillsV3, sight: null },
      { ...skillsV3, lightning: 'yes' },
      { ...skillsV3, speed: { ...skillsV3.speed, lightning: 5 } },
      { ...skillsV3, bolts: { lightning: -1 } },
      { ...skillsV3, bolts: { lightning: 2.5 } },
      { ...skillsV3, bolts: null },
      { ...skillsV2 },
      { collect: true },
      null,
    ]
    for (const skills of badSkills) {
      const st = memoryStorage()
      st.setItem('maya.progress', JSON.stringify({ ...valid, skills }))
      expect(loadProgress(st)).toEqual({ highestUnlocked: 7, coins: 12, skills: defaultSkills(), lifetimeScore: 3400 })
    }
  })

  it('loads a v3 save written before the rook with rook false and its levels at 0', () => {
    const st = memoryStorage()
    const { rook: _rook, seer: _seer, sight: _sight, ...flags } = skillsV3
    const legacySkills = {
      ...flags,
      speed: { red: 1, piercing: 4, explosive: 2 },
      strength: { red: 2, piercing: 0, explosive: 3 },
    }
    st.setItem('maya.progress', JSON.stringify({ ...valid, skills: legacySkills }))
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: {
        ...legacySkills,
        rook: false,
        seer: false,
        speed: { red: 1, piercing: 4, explosive: 2, rook: 0, seer: 0, lightning: 0 },
        strength: { red: 2, piercing: 0, explosive: 3, rook: 0 },
        sight: { seer: 0 },
      },
      lifetimeScore: 3400,
    })
  })

  it('loads a v3 save written before the seer with seer false and its levels at 0', () => {
    const st = memoryStorage()
    const { seer: _seer, sight: _sight, ...rest } = skillsV3
    const { seer: _speedSeer, ...speed } = skillsV3.speed
    st.setItem('maya.progress', JSON.stringify({ ...valid, skills: { ...rest, speed } }))
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: { ...skillsV3, seer: false, speed: { ...skillsV3.speed, seer: 0 }, sight: { seer: 0 } },
      lifetimeScore: 3400,
    })
  })

  it('loads a v3 save written before the lightning ball with lightning false and its levels at 0', () => {
    const st = memoryStorage()
    const { lightning: _lightning, bolts: _bolts, ...rest } = skillsV3
    const { lightning: _speedLightning, ...speed } = skillsV3.speed
    st.setItem('maya.progress', JSON.stringify({ ...valid, skills: { ...rest, speed } }))
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: { ...skillsV3, lightning: false, speed: { ...skillsV3.speed, lightning: 0 }, bolts: { lightning: 0 } },
      lifetimeScore: 3400,
    })
  })

  it('falls back to defaults on garbage, wrong version and out-of-range values', () => {
    const bad: unknown[] = [
      'not json{',
      'null',
      '[]',
      { ...valid, version: 4 },
      { ...valid, version: undefined },
      { ...valid, highestUnlocked: 25 },
      { ...valid, highestUnlocked: -1 },
      { ...valid, highestUnlocked: 1.5 },
      { ...valid, coins: -1 },
      { ...valid, coins: 2.5 },
      { ...valid, lifetimeScore: -5 },
      { ...valid, lifetimeScore: 0.1 },
    ]
    for (const b of bad) {
      const st = memoryStorage()
      st.setItem('maya.progress', typeof b === 'string' ? b : JSON.stringify(b))
      expect(loadProgress(st)).toEqual(defaultProgress())
    }
  })

  it('removes the legacy maya.save key on load', () => {
    const st = memoryStorage()
    st.setItem('maya.save', '{"version":1}')
    loadProgress(st)
    expect(st.getItem('maya.save')).toBeNull()
  })

  it('saveProgress swallows storage errors', () => {
    const st = memoryStorage()
    st.setItem = () => {
      throw new Error('quota')
    }
    expect(() => saveProgress(defaultProgress(), st)).not.toThrow()
  })

  it('returns defaults and does not throw when localStorage access throws', () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('denied', 'SecurityError')
      },
    })
    try {
      expect(loadProgress()).toEqual(defaultProgress())
      expect(() => saveProgress(defaultProgress())).not.toThrow()
    } finally {
      if (desc) Object.defineProperty(globalThis, 'localStorage', desc)
      else delete (globalThis as { localStorage?: unknown }).localStorage
    }
  })
})

describe('unlockAfter', () => {
  it('unlocks the next level', () => {
    expect(unlockAfter(defaultProgress(), 0).highestUnlocked).toBe(1)
    expect(unlockAfter(defaultProgress(), 3).highestUnlocked).toBe(4)
  })

  it('caps at 20', () => {
    expect(unlockAfter({ ...defaultProgress(), highestUnlocked: 20 }, 20).highestUnlocked).toBe(20)
    expect(unlockAfter(defaultProgress(), 19).highestUnlocked).toBe(20)
  })

  it('never decreases when replaying an earlier level', () => {
    expect(unlockAfter({ ...defaultProgress(), highestUnlocked: 5 }, 2).highestUnlocked).toBe(5)
  })

  it('does not mutate its input and keeps other fields', () => {
    const p = { highestUnlocked: 1, coins: 4, skills: skillsV3, lifetimeScore: 9 }
    const q = unlockAfter(p, 1)
    expect(p.highestUnlocked).toBe(1)
    expect(q).toEqual({ ...p, highestUnlocked: 2 })
  })
})

describe('loadProgress legacy cleanup', () => {
  it('still loads saved progress when removing the legacy key throws', () => {
    const st = memoryStorage()
    st.setItem('maya.progress', JSON.stringify(valid))
    st.removeItem = () => {
      throw new Error('denied')
    }
    expect(loadProgress(st)).toEqual({
      highestUnlocked: 7,
      coins: 12,
      skills: skillsV3,
      lifetimeScore: 3400,
    })
  })
})

describe('creditScore', () => {
  it('adds the score once when credited twice', () => {
    const a = creditScore(defaultProgress(), 10, 0)
    const b = creditScore(a.progress, 10, a.credited)
    expect(b.progress.lifetimeScore).toBe(10)
    expect(b.credited).toBe(10)
  })

  it('credits only the delta for a growing score', () => {
    const a = creditScore(defaultProgress(), 10, 0)
    const b = creditScore(a.progress, 25, a.credited)
    expect(b.progress.lifetimeScore).toBe(25)
    expect(b.credited).toBe(25)
  })

  it('returns the same progress object for zero or negative delta', () => {
    const p = defaultProgress()
    expect(creditScore(p, 0, 0)).toEqual({ progress: p, credited: 0 })
    expect(creditScore(p, 0, 0).progress).toBe(p)
    expect(creditScore(p, 5, 9).progress).toBe(p)
  })
})
