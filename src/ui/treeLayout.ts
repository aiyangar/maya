import { SKILL_NODES, canBuy, isUnlocked, maxLevel, nextCost, nodeLevel, trackOf } from '../core/skills'
import type { BallKindId, NodeId, SkillNode, SkillState } from '../core/skills'

export type Box = {
  key: string
  node: NodeId | 'red'
  level?: number
  trunk: SkillNode['trunk']
  col: number
  row: number
}

export type Edge = { from: string; to: string }

export type BoxState = 'owned' | 'buyable' | 'locked'

const isTrack = (n: SkillNode) => trackOf(n.id) !== null

export function treeLayout(nodes: readonly SkillNode[] = SKILL_NODES): { boxes: Box[]; edges: Edge[] } {
  const boxes: Box[] = []
  const edges: Edge[] = []
  for (const trunk of ['general', 'balls'] as const) {
    if (trunk === 'balls') boxes.push({ key: 'red', node: 'red', trunk, col: 0, row: 0 })
    for (const n of nodes.filter((n) => n.trunk === trunk && !isTrack(n))) {
      boxes.push({ key: n.id, node: n.id, trunk, col: n.layout.col, row: n.layout.row })
      const parents = trunk === 'balls' && n.requires.length === 0 ? ['red'] : n.requires
      for (const p of parents) edges.push({ from: p, to: n.id })
    }
  }
  for (const n of nodes.filter(isTrack)) {
    const ball = trackOf(n.id)!.ball
    const dir = Math.sign(n.layout.row)
    for (let level = 1; level <= n.costs.length; level++) {
      const key = `${n.id}:${level}`
      boxes.push({ key, node: n.id, level, trunk: n.trunk, col: n.layout.col, row: dir * level })
      edges.push({ from: level === 1 ? ball : `${n.id}:${level - 1}`, to: key })
    }
  }
  return { boxes, edges }
}

export function boxState(box: Box, skills: SkillState): BoxState {
  if (box.node === 'red') return 'owned'
  const level = nodeLevel(skills, box.node)
  const k = box.level ?? 1
  if (level >= k) return 'owned'
  return level === k - 1 && isUnlocked(skills, box.node) ? 'buyable' : 'locked'
}

export const BALL_TITLE: Record<BallKindId, string> = {
  red: 'Bolita básica',
  piercing: 'Bolita penetrante',
  explosive: 'Bolita explosiva',
  rook: 'Bolita torre',
  seer: 'Bolita vidente',
  lightning: 'Bolita rayo',
}
export const TRACK_LABEL = { speed: 'Velocidad', strength: 'Fuerza', sight: 'Videncia', bolts: 'Rayos' } as const
const RED_DESCRIPTION = 'Tu bolita de siempre. Rebota y baja colores.'

export type Panel = {
  title: string
  description: string
  status: string
  lock: string | null
  cost: number | null
  buyId: NodeId | null
}

const nodeById = (id: NodeId) => SKILL_NODES.find((n) => n.id === id)!

export function panelFor(skills: SkillState, coins: number, box: Box): Panel {
  if (box.node === 'red') {
    return { title: BALL_TITLE.red, description: RED_DESCRIPTION, status: 'Comprada', lock: null, cost: null, buyId: null }
  }
  const node = nodeById(box.node)
  const level = nodeLevel(skills, node.id)
  const unlocked = isUnlocked(skills, node.id)
  const track = trackOf(node.id)
  if (track) {
    const k = box.level ?? 1
    const label = TRACK_LABEL[track.track]
    const base = { title: `${label} ${k} · ${BALL_TITLE[track.ball]}`, description: node.describe(k) }
    if (k <= level) return { ...base, status: 'Comprada', lock: null, cost: null, buyId: null }
    if (k > level + 1) {
      return { ...base, status: `Requiere ${label} ${k - 1}`, lock: null, cost: node.costs[k - 1], buyId: null }
    }
    return {
      ...base,
      status: `[${level}/${maxLevel(node.id)}]`,
      lock: unlocked ? null : `Bloqueada: requiere ${node.requires.map((r) => nodeById(r).name).join(', ')}`,
      cost: nextCost(skills, node.id),
      buyId: canBuy(skills, node.id, coins) ? node.id : null,
    }
  }
  const cost = nextCost(skills, node.id)
  return {
    title: node.name,
    description: node.describe(1),
    status: level > 0 ? 'Comprada' : unlocked ? 'Disponible' : '',
    lock: cost !== null && !unlocked ? `Bloqueada: requiere ${node.requires.map((r) => nodeById(r).name).join(', ')}` : null,
    cost,
    buyId: canBuy(skills, node.id, coins) ? node.id : null,
  }
}
