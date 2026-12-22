import { CONFIG } from './config'

export type BallKindId = 'red' | 'piercing' | 'explosive' | 'rook'

export type Track = 'speed' | 'strength'

type FlagId = 'collect' | 'timeBoost' | 'piercing' | 'explosive' | 'rook'

export type NodeId = FlagId | `${Track}:${BallKindId}`

export type SkillState = {
  collect: boolean
  timeBoost: boolean
  piercing: boolean
  explosive: boolean
  rook: boolean
  speed: Record<BallKindId, number>
  strength: Record<BallKindId, number>
}

export type SkillNode = {
  id: NodeId
  trunk: 'general' | 'balls'
  name: string
  costs: number[]
  requires: NodeId[]
  describe(level: number): string
  layout: { col: number; row: number }
}

export const BALL_KINDS: readonly BallKindId[] = ['red', 'piercing', 'explosive', 'rook']

export function levelMultiplier(level: number): number {
  return 1 + 0.75 * level
}

const fmtNum = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 2 })

const BALL_COL: Record<BallKindId, number> = { red: 0, piercing: 1, explosive: 2, rook: 3 }
const BALL_NAME: Record<BallKindId, string> = {
  red: 'básica',
  piercing: 'penetrante',
  explosive: 'explosiva',
  rook: 'torre',
}
const TRACK_COSTS: Record<BallKindId, number[]> = {
  red: [5, 10, 20, 40],
  piercing: [8, 15, 30, 60],
  explosive: [8, 15, 30, 60],
  rook: [8, 15, 30, 60],
}

function describeStrength(kind: BallKindId, level: number): string {
  const mult = fmtNum(levelMultiplier(level))
  if (kind === 'piercing') return `Fuerza ${fmtNum((CONFIG.PIERCING_STRENGTH + CONFIG.PIERCING_STRENGTH_PER_LEVEL * level) / CONFIG.QUARTERS_PER_STAGE)}`
  if (kind === 'explosive') return `Cada celda de la explosión baja ${mult} colores`
  return `Baja ${mult} colores por golpe`
}

function trackNodes(kind: BallKindId): SkillNode[] {
  const requires: NodeId[] = kind === 'red' ? [] : [kind]
  const col = BALL_COL[kind]
  return [
    {
      id: `speed:${kind}`,
      trunk: 'balls',
      name: `Velocidad (${BALL_NAME[kind]})`,
      costs: TRACK_COSTS[kind],
      requires,
      describe: (level) => `Se mueve ×${fmtNum(levelMultiplier(level))}`,
      layout: { col, row: -1 },
    },
    {
      id: `strength:${kind}`,
      trunk: 'balls',
      name: `Fuerza (${BALL_NAME[kind]})`,
      costs: TRACK_COSTS[kind],
      requires,
      describe: (level) => describeStrength(kind, level),
      layout: { col, row: 1 },
    },
  ]
}

export const SKILL_NODES: readonly SkillNode[] = [
  {
    id: 'collect',
    trunk: 'general',
    name: 'Recoger',
    costs: [3],
    requires: [],
    describe: () => 'Devuelve a tu mano una bolita al azar. Clic derecho para usarla. Espera 10 s.',
    layout: { col: 0, row: 0 },
  },
  {
    id: 'timeBoost',
    trunk: 'general',
    name: 'Acelerar tiempo',
    costs: [8],
    requires: ['collect'],
    describe: () => 'Durante 6 s el tiempo corre ×10. Espera 60 s.',
    layout: { col: 0, row: 1 },
  },
  {
    id: 'piercing',
    trunk: 'balls',
    name: 'Bolita penetrante',
    costs: [10],
    requires: [],
    describe: () => 'Atraviesa bloques revelados gastando su fuerza.',
    layout: { col: 1, row: 0 },
  },
  {
    id: 'explosive',
    trunk: 'balls',
    name: 'Bolita explosiva',
    costs: [15],
    requires: ['piercing'],
    describe: () => 'Su golpe alcanza a las 8 celdas vecinas.',
    layout: { col: 2, row: 0 },
  },
  {
    id: 'rook',
    trunk: 'balls',
    name: 'Bolita torre',
    costs: [20],
    requires: ['explosive'],
    describe: () => 'Solo se mueve en horizontal o vertical. Si se atora, espera a que la recojas.',
    layout: { col: 3, row: 0 },
  },
  ...BALL_KINDS.flatMap(trackNodes),
]

export function defaultSkills(): SkillState {
  return {
    collect: false,
    timeBoost: false,
    piercing: false,
    explosive: false,
    rook: false,
    speed: { red: 0, piercing: 0, explosive: 0, rook: 0 },
    strength: { red: 0, piercing: 0, explosive: 0, rook: 0 },
  }
}

export function cloneSkills(s: SkillState): SkillState {
  return { ...s, speed: { ...s.speed }, strength: { ...s.strength } }
}

export function trackOf(id: NodeId): { track: Track; ball: BallKindId } | null {
  const sep = id.indexOf(':')
  if (sep < 0) return null
  return { track: id.slice(0, sep) as Track, ball: id.slice(sep + 1) as BallKindId }
}

function nodeFor(id: NodeId): SkillNode {
  return SKILL_NODES.find((n) => n.id === id)!
}

export function nodeLevel(s: SkillState, id: NodeId): number {
  const t = trackOf(id)
  if (t) return s[t.track][t.ball]
  return s[id as FlagId] ? 1 : 0
}

export function maxLevel(id: NodeId): number {
  return nodeFor(id).costs.length
}

export function isUnlocked(s: SkillState, id: NodeId): boolean {
  return nodeFor(id).requires.every((r) => nodeLevel(s, r) > 0)
}

export function nextCost(s: SkillState, id: NodeId): number | null {
  return nodeFor(id).costs[nodeLevel(s, id)] ?? null
}

export function canBuy(s: SkillState, id: NodeId, coins: number): boolean {
  const cost = nextCost(s, id)
  return cost !== null && coins >= cost && isUnlocked(s, id)
}

export function buy(s: SkillState, id: NodeId): SkillState {
  const next = cloneSkills(s)
  const t = trackOf(id)
  if (t) next[t.track][t.ball] += 1
  else next[id as FlagId] = true
  return next
}

export function sameSkills(a: SkillState, b: SkillState): boolean {
  return SKILL_NODES.every((n) => nodeLevel(a, n.id) === nodeLevel(b, n.id))
}
