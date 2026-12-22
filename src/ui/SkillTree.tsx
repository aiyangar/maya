import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { SKILL_NODES, canBuy, isUnlocked, maxLevel, nextCost, nodeLevel } from '../core/skills'
import type { BallKindId, NodeId, SkillNode, SkillState } from '../core/skills'
import { boxState, treeLayout } from './treeLayout'
import type { Box, BoxState, Edge } from './treeLayout'

const fmt = (n: number) => n.toLocaleString('es')

const button =
  'rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/90 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40'

const GOLD = '#f5c542'
const BALL_COLOR: Record<BallKindId, string> = { red: '#e0503e', piercing: '#cfe3ff', explosive: '#ffb347' }
const BALL_TITLE: Record<BallKindId, string> = {
  red: 'Bolita básica',
  piercing: 'Bolita penetrante',
  explosive: 'Bolita explosiva',
}
const RED_DESCRIPTION = 'Tu bolita de siempre. Rebota y baja colores.'
const TRACK_LABEL = { speed: 'Velocidad', strength: 'Fuerza' } as const
const TRACK_MARK = { speed: '↑', strength: '✦' } as const
const GENERAL_ICON: Partial<Record<NodeId, string>> = { collect: '↩', timeBoost: '»' }

const TRUNKS: { id: SkillNode['trunk']; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'balls', label: 'Bolitas' },
]

const STATE_CLASS: Record<BoxState, string> = {
  owned: 'border-[#f5c542]',
  buyable: 'border-white/60 hover:border-white/90',
  locked: 'border-white/15 opacity-35 hover:opacity-60',
}

const gridVars = {
  '--row': 'max(36px, min(68px, calc((100dvh - 180px) / 9)))',
  '--col': 'calc(var(--row) * 1.5)',
  '--box': 'calc(var(--row) * 0.8)',
} as CSSProperties

const nodeById = (id: NodeId) => SKILL_NODES.find((n) => n.id === id)!

function ballOf(box: Box): BallKindId | null {
  if (box.node === 'red' || box.node === 'piercing' || box.node === 'explosive') return box.node
  const kind = box.node.split(':')[1]
  return kind ? (kind as BallKindId) : null
}

function trackOf(box: Box): keyof typeof TRACK_LABEL | null {
  const track = box.node.split(':')[0]
  return track === 'speed' || track === 'strength' ? track : null
}

type Detail = { title: string; description: string; status: string; lock: string | null; cost: number | null }

function detailFor(box: Box, skills: SkillState): Detail {
  if (box.node === 'red') {
    return { title: BALL_TITLE.red, description: RED_DESCRIPTION, status: 'Comprada', lock: null, cost: null }
  }
  const node = nodeById(box.node)
  const level = nodeLevel(skills, node.id)
  const max = maxLevel(node.id)
  const cost = nextCost(skills, node.id)
  const unlocked = isUnlocked(skills, node.id)
  const lock =
    cost !== null && !unlocked ? `Bloqueada: requiere ${node.requires.map((r) => nodeById(r).name).join(', ')}` : null
  const track = trackOf(box)
  const ball = ballOf(box)
  if (track && ball) {
    const shown = Math.min(level + 1, max)
    return {
      title: `${TRACK_LABEL[track]} ${shown} · ${BALL_TITLE[ball]}`,
      description: node.describe(shown),
      status: cost === null ? `[${level}/${max}] · Máximo` : `[${level}/${max}]`,
      lock,
      cost,
    }
  }
  return {
    title: node.name,
    description: node.describe(1),
    status: level > 0 ? 'Comprada' : unlocked ? 'Disponible' : '',
    lock,
    cost,
  }
}

function BoxIcon({ box }: { box: Box }) {
  const ball = ballOf(box)
  const track = trackOf(box)
  if (!ball) return <span className="text-lg text-white/80">{GENERAL_ICON[box.node as NodeId] ?? '•'}</span>
  if (!track) {
    return <span className="h-[45%] w-[45%] rounded-full" style={{ background: BALL_COLOR[ball] }} />
  }
  return (
    <>
      <span className="flex items-center gap-0.5">
        <span className="h-[0.7rem] w-[0.7rem] rounded-full" style={{ background: BALL_COLOR[ball] }} />
        <span className="text-sm leading-none text-white/85">{TRACK_MARK[track]}</span>
      </span>
      <span className="absolute right-1 bottom-0.5 text-[10px] leading-none tabular-nums text-white/55">
        {box.level}
      </span>
    </>
  )
}

function Trunk({
  label,
  boxes,
  edges,
  skills,
  selected,
  onSelect,
}: {
  label: string
  boxes: Box[]
  edges: Edge[]
  skills: SkillState
  selected: string
  onSelect(key: string): void
}) {
  const minCol = Math.min(...boxes.map((b) => b.col))
  const minRow = Math.min(...boxes.map((b) => b.row))
  const cols = Math.max(...boxes.map((b) => b.col)) - minCol + 1
  const rows = Math.max(...boxes.map((b) => b.row)) - minRow + 1
  const byKey = new Map(boxes.map((b) => [b.key, b]))
  const states = new Map(boxes.map((b) => [b.key, boxState(b, skills)]))
  const center = (b: Box) => ({ x: b.col - minCol + 0.5, y: b.row - minRow + 0.5 })

  return (
    <section className="flex flex-col items-center gap-2">
      <h2 className="text-xs tracking-wider text-white/55 uppercase">{label}</h2>
      <div
        className="relative"
        style={{ width: `calc(${cols} * var(--col))`, height: `calc(${rows} * var(--row))` }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${cols} ${rows}`}
          preserveAspectRatio="none"
        >
          {edges.map((e) => {
            const a = center(byKey.get(e.from)!)
            const b = center(byKey.get(e.to)!)
            const lit = states.get(e.from) === 'owned' && states.get(e.to) === 'owned'
            return (
              <line
                key={`${e.from}>${e.to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={lit ? GOLD : 'rgba(255,255,255,0.18)'}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
        </svg>
        {boxes.map((b) => {
          const state = states.get(b.key)!
          const isSelected = b.key === selected
          return (
            <div
              key={b.key}
              className="absolute flex items-center justify-center"
              style={{
                left: `calc(${b.col - minCol} * var(--col))`,
                top: `calc(${b.row - minRow} * var(--row))`,
                width: 'var(--col)',
                height: 'var(--row)',
              }}
            >
              <button
                aria-label={detailFor(b, skills).title}
                aria-pressed={isSelected}
                onClick={() => onSelect(b.key)}
                className={`relative flex h-(--box) w-(--box) items-center justify-center rounded-lg border-2 bg-[#121a18] transition ${STATE_CLASS[state]} ${
                  isSelected ? 'opacity-100! shadow-[0_0_18px_rgba(245,197,66,0.45)] ring-4 ring-white/20' : ''
                }`}
              >
                <BoxIcon box={b} />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function DetailPanel({
  box,
  coins,
  skills,
  onBuy,
}: {
  box: Box
  coins: number
  skills: SkillState
  onBuy(id: NodeId): void
}) {
  const d = detailFor(box, skills)
  const id = box.node === 'red' ? null : box.node
  return (
    <aside className="flex w-full flex-col gap-3 rounded-lg bg-black/45 p-4 text-sm lg:w-[280px] lg:shrink-0">
      <h3 className="text-base text-white/90">{d.title}</h3>
      <p className="text-white/65">{d.description}</p>
      {d.status && <span className="tabular-nums text-amber-200/80">{d.status}</span>}
      {d.lock && <span className="text-white/50">{d.lock}</span>}
      {id && d.cost !== null && (
        <>
          <span className="text-white/60">
            Costo: <span className="tabular-nums text-white/90">{fmt(d.cost)} monedas</span>
          </span>
          <button className={button} disabled={!canBuy(skills, id, coins)} onClick={() => onBuy(id)}>
            Comprar ({fmt(d.cost)} monedas)
          </button>
        </>
      )}
    </aside>
  )
}

type SkillTreeProps = {
  coins: number
  skills: SkillState
  onBuy(id: NodeId): void
  onClose(): void
}

export function SkillTree({ coins, skills, onBuy, onClose }: SkillTreeProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const { boxes, edges } = useMemo(() => treeLayout(), [])
  const [selected, setSelected] = useState(
    () => boxes.find((b) => boxState(b, skills) === 'buyable')?.key ?? 'red',
  )
  const selectedBox = boxes.find((b) => b.key === selected)!

  return (
    <div className="absolute inset-0 overflow-y-auto bg-black/60 backdrop-blur-sm select-none" style={gridVars}>
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-4 px-6 py-5 text-white/90">
        <header className="flex items-center justify-between gap-6">
          <h1 className="text-2xl font-light tracking-wide">Habilidades</h1>
          <div className="flex items-center gap-6 text-sm text-white/60">
            <span>
              Monedas: <span className="tabular-nums text-white/90">{fmt(coins)}</span>
            </span>
            <button className={button} onClick={onClose}>
              Cerrar
            </button>
          </div>
        </header>
        <div className="flex flex-1 flex-col items-center gap-6 lg:flex-row lg:items-start">
          <div className="flex flex-1 items-start justify-center gap-16">
            {TRUNKS.map((t) => {
              const trunkBoxes = boxes.filter((b) => b.trunk === t.id)
              const keys = new Set(trunkBoxes.map((b) => b.key))
              return (
                <Trunk
                  key={t.id}
                  label={t.label}
                  boxes={trunkBoxes}
                  edges={edges.filter((e) => keys.has(e.from) && keys.has(e.to))}
                  skills={skills}
                  selected={selected}
                  onSelect={setSelected}
                />
              )
            })}
          </div>
          <DetailPanel box={selectedBox} coins={coins} skills={skills} onBuy={onBuy} />
        </div>
      </div>
    </div>
  )
}
