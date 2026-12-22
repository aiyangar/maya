export type SkillId = 'collect' | 'timeBoost' | 'redStrength' | 'redSpeed' | 'piercing' | 'explosive'

export type SkillState = {
  collect: boolean
  timeBoost: boolean
  redStrength: number
  redSpeed: number
  piercing: boolean
  explosive: boolean
}

export type SkillEntry = {
  id: SkillId
  branch: 'general' | 'red' | 'piercing' | 'explosive'
  name: string
  description: string
  costs: number[]
}

export const SKILLS: readonly SkillEntry[] = [
  {
    id: 'collect',
    branch: 'general',
    name: 'Recoger',
    description: 'Devuelve a tu mano una bolita al azar. Clic derecho para usarla. Espera 10 s.',
    costs: [3],
  },
  {
    id: 'timeBoost',
    branch: 'general',
    name: 'Acelerar tiempo',
    description: 'Durante 6 s el tiempo corre ×10. Espera 60 s.',
    costs: [8],
  },
  {
    id: 'redStrength',
    branch: 'red',
    name: 'Fuerza',
    description: 'Las bolitas rojas bajan más colores por golpe.',
    costs: [5, 10, 20],
  },
  {
    id: 'redSpeed',
    branch: 'red',
    name: 'Velocidad',
    description: 'Las bolitas rojas se mueven más rápido.',
    costs: [5, 10, 20],
  },
  {
    id: 'piercing',
    branch: 'piercing',
    name: 'Bolita penetrante',
    description: 'Atraviesa bloques revelados gastando su fuerza.',
    costs: [10],
  },
  {
    id: 'explosive',
    branch: 'explosive',
    name: 'Bolita explosiva',
    description: 'Su golpe alcanza a las 8 celdas vecinas.',
    costs: [15],
  },
]

export const deliveredSkills: ReadonlySet<SkillId> = new Set<SkillId>(['collect', 'timeBoost', 'redStrength', 'redSpeed', 'piercing', 'explosive'])

export function defaultSkills(): SkillState {
  return {
    collect: false,
    timeBoost: false,
    redStrength: 1,
    redSpeed: 1,
    piercing: false,
    explosive: false,
  }
}

export function skillLevel(s: SkillState, id: SkillId): number {
  const v = s[id]
  return typeof v === 'boolean' ? (v ? 1 : 0) : v
}

function entryFor(id: SkillId): SkillEntry {
  return SKILLS.find((e) => e.id === id)!
}

export function nextCost(s: SkillState, id: SkillId): number | null {
  const v = s[id]
  const costs = entryFor(id).costs
  const bought = typeof v === 'boolean' ? (v ? 1 : 0) : v - 1
  return costs[bought] ?? null
}

export function canBuy(s: SkillState, id: SkillId, coins: number): boolean {
  const cost = nextCost(s, id)
  return cost !== null && coins >= cost
}

export function buy(s: SkillState, id: SkillId): SkillState {
  const v = s[id]
  return { ...s, [id]: typeof v === 'boolean' ? true : v + 1 }
}

export function sameSkills(a: SkillState, b: SkillState): boolean {
  return (Object.keys(a) as SkillId[]).every((k) => a[k] === b[k])
}
