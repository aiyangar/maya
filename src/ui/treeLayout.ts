import { SKILL_NODES, isUnlocked, nodeLevel } from '../core/skills'
import type { NodeId, SkillNode, SkillState } from '../core/skills'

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

const isTrack = (n: SkillNode) => n.id.includes(':')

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
    const ball = n.id.split(':')[1]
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
