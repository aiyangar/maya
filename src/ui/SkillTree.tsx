import { useEffect } from 'react'
import { SKILLS, canBuy, deliveredSkills, nextCost, skillLevel } from '../core/skills'
import type { SkillEntry, SkillId, SkillState } from '../core/skills'

type Branch = SkillEntry['branch']

const BRANCHES: { id: Branch; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'red', label: 'Bolita roja' },
  { id: 'piercing', label: 'Penetrante' },
  { id: 'explosive', label: 'Explosiva' },
]

const fmt = (n: number) => n.toLocaleString('es')

const button =
  'rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/90 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40'

type SkillTreeProps = {
  coins: number
  skills: SkillState
  onBuy(id: SkillId): void
  onClose(): void
}

function SkillCard({
  entry,
  coins,
  skills,
  onBuy,
}: {
  entry: SkillEntry
  coins: number
  skills: SkillState
  onBuy(id: SkillId): void
}) {
  const cost = nextCost(skills, entry.id)
  const leveled = typeof skills[entry.id] === 'number'
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-black/45 p-3 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm text-white/90">{entry.name}</span>
        {leveled && <span className="tabular-nums text-white/60">Nivel ×{skillLevel(skills, entry.id)}</span>}
      </div>
      <p className="text-white/60">{entry.description}</p>
      {cost === null ? (
        <span className="text-amber-200/80">{leveled ? 'Máximo' : 'Comprada'}</span>
      ) : (
        <button className={button} disabled={!canBuy(skills, entry.id, coins)} onClick={() => onBuy(entry.id)}>
          Comprar ({fmt(cost)} monedas)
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

  const columns = BRANCHES.map((b) => ({
    ...b,
    entries: SKILLS.filter((e) => e.branch === b.id && deliveredSkills.has(e.id)),
  })).filter((c) => c.entries.length > 0)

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
              {c.entries.map((e) => (
                <SkillCard key={e.id} entry={e} coins={coins} skills={skills} onBuy={onBuy} />
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
