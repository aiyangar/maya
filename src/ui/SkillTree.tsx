import { useEffect } from 'react'
import { SKILL_NODES, canBuy, isUnlocked, maxLevel, nextCost, nodeLevel } from '../core/skills'
import type { NodeId, SkillNode, SkillState } from '../core/skills'

const TRUNKS: { id: SkillNode['trunk']; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'balls', label: 'Bolitas' },
]

const fmt = (n: number) => n.toLocaleString('es')

const button =
  'rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/90 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40'

type SkillTreeProps = {
  coins: number
  skills: SkillState
  onBuy(id: NodeId): void
  onClose(): void
}

function SkillCard({
  node,
  coins,
  skills,
  onBuy,
}: {
  node: SkillNode
  coins: number
  skills: SkillState
  onBuy(id: NodeId): void
}) {
  const cost = nextCost(skills, node.id)
  const level = nodeLevel(skills, node.id)
  const max = maxLevel(node.id)
  const leveled = max > 1
  const unlocked = isUnlocked(skills, node.id)
  return (
    <div className={`flex flex-col gap-2 rounded-lg bg-black/45 p-3 text-xs ${unlocked ? '' : 'opacity-50'}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-white/90">{node.name}</span>
        {leveled && (
          <span className="tabular-nums text-white/60">
            [{level}/{max}]
          </span>
        )}
      </div>
      <p className="text-white/60">{node.describe(cost === null ? level : level + 1)}</p>
      {cost === null ? (
        <span className="text-amber-200/80">{leveled ? 'Máximo' : 'Comprada'}</span>
      ) : (
        <button className={button} disabled={!canBuy(skills, node.id, coins)} onClick={() => onBuy(node.id)}>
          {unlocked ? `Comprar (${fmt(cost)} monedas)` : 'Bloqueada'}
        </button>
      )}
    </div>
  )
}

export function SkillTree({ coins, skills, onBuy, onClose }: SkillTreeProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const columns = TRUNKS.map((t) => ({ ...t, nodes: SKILL_NODES.filter((n) => n.trunk === t.id) }))

  return (
    <div className="absolute inset-0 overflow-y-auto bg-black/60 backdrop-blur-sm select-none">
      <div className="mx-auto flex min-h-full max-w-4xl flex-col items-center justify-center gap-6 px-4 py-8 text-white/90">
        <h1 className="text-2xl font-light tracking-wide">Habilidades</h1>
        <div className="flex items-center gap-6 text-sm text-white/60">
          <span>
            Monedas: <span className="tabular-nums text-white/90">{fmt(coins)}</span>
          </span>
          <button className={button} onClick={onClose}>
            Cerrar
          </button>
        </div>
        <div className="flex w-full flex-wrap justify-center gap-4">
          {columns.map((c) => (
            <section key={c.id} className="flex w-56 flex-col gap-3">
              <h2 className="text-xs tracking-wider text-white/55 uppercase">{c.label}</h2>
              {c.nodes.map((n) => (
                <SkillCard key={n.id} node={n} coins={coins} skills={skills} onBuy={onBuy} />
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
