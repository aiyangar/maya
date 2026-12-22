import type { ReactNode } from 'react'
import type { BallKind } from '../physics/ball'
import type { HudSnapshot } from './useGame'

type HudProps = {
  hud: HudSnapshot
  showComplete: boolean
  onOpenSkills(): void
  onToggleCollect(): void
  onBoost(): void
  onSelectBallKind(kind: BallKind): void
  onFollowCamera(): void
  onNextLevel(): void
  onDismissComplete(): void
  onLevels(): void
}

const fmt = (n: number) => n.toLocaleString('es')

const panel = 'rounded-lg bg-black/45 px-3 py-2 text-white/85 backdrop-blur-sm'
const button =
  'pointer-events-auto rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/90 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40'

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-white/55">{label}</span>
      <span className="tabular-nums">{children}</span>
    </div>
  )
}

const KIND_DOT: Record<BallKind, string> = {
  red: 'bg-[#ff5a4e]',
  piercing: 'bg-[#cfe3ff]',
  explosive: 'bg-[#ffb347]',
  rook: 'bg-[#2fd4c4]',
  seer: 'bg-[#b48cff]',
  lightning: 'bg-[#ffe14d]',
}

function BallKindChips({ hud, onSelect }: { hud: HudSnapshot; onSelect(kind: BallKind): void }) {
  const kinds: { kind: BallKind; label: string }[] = [{ kind: 'red', label: 'Roja' }]
  if (hud.piercingOwned) kinds.push({ kind: 'piercing', label: 'Penetrante' })
  if (hud.explosiveOwned) kinds.push({ kind: 'explosive', label: 'Explosiva' })
  if (hud.rookOwned) kinds.push({ kind: 'rook', label: 'Torre' })
  if (hud.seerOwned) kinds.push({ kind: 'seer', label: 'Vidente' })
  if (hud.lightningOwned) kinds.push({ kind: 'lightning', label: 'Rayo' })
  if (kinds.length < 2) return null
  return (
    <div className="mt-1.5 flex flex-wrap gap-1">
      {kinds.map(({ kind, label }) => (
        <button
          key={kind}
          className={`${button} flex items-center gap-1.5 px-2 py-1 ${hud.ballKind === kind ? 'bg-white/25! ring-1 ring-white/50' : ''}`}
          disabled={hud.locked}
          aria-pressed={hud.ballKind === kind}
          onClick={() => onSelect(kind)}
        >
          <span className={`inline-block h-2 w-2 rounded-full ${KIND_DOT[kind]}`} />
          {label}
        </button>
      ))}
    </div>
  )
}

function CollectButton({ hud, onToggle }: { hud: HudSnapshot; onToggle(): void }) {
  if (!hud.collectOwned) return null
  if (hud.collectCooldown > 0) {
    return (
      <button className={button} disabled>
        Recoger ({hud.collectCooldown} s)
      </button>
    )
  }
  return (
    <button
      className={`${button} ${hud.armedCollect ? 'bg-amber-300/30! ring-1 ring-amber-200/60' : ''}`}
      disabled={hud.locked || hud.phase !== 'playing'}
      aria-pressed={hud.armedCollect}
      onClick={onToggle}
    >
      Recoger
    </button>
  )
}

function BoostButton({ hud, onBoost }: { hud: HudSnapshot; onBoost(): void }) {
  if (!hud.boostOwned) return null
  if (hud.boostActive > 0) {
    return (
      <button className={`${button} bg-sky-300/30! ring-1 ring-sky-200/60`} disabled aria-pressed>
        Acelerando… {hud.boostActive} s
      </button>
    )
  }
  if (hud.boostCooldown > 0) {
    return (
      <button className={button} disabled>
        Acelerar ({hud.boostCooldown} s)
      </button>
    )
  }
  return (
    <button className={button} disabled={hud.locked || hud.phase !== 'playing'} onClick={onBoost}>
      Acelerar
    </button>
  )
}

export function Hud(props: HudProps) {
  const { hud } = props

  const hint =
    hud.phase === 'placingMine'
      ? 'Elige dónde detonar la mina'
      : hud.tray === 0
        ? 'Escucha… las bolitas siguen rompiendo'
        : 'Arrastra desde un hueco abierto para lanzar'

  return (
    <div className="pointer-events-none absolute inset-0 text-xs select-none">
      <div className={`absolute top-3 left-3 w-44 space-y-0.5 ${panel}`}>
        <div className="mb-1 text-sm font-medium text-white/90">Nivel {hud.level}</div>
        <Stat label="Puntos">{fmt(hud.score)}</Stat>
        <Stat label="Total">{fmt(hud.total)}</Stat>
        <Stat label="Monedas">{fmt(hud.coins)}</Stat>
        <Stat label="Bolitas">{fmt(hud.tray)}</Stat>
        <BallKindChips hud={hud} onSelect={props.onSelectBallKind} />
      </div>

      <div className="absolute top-3 right-3 flex flex-col items-end gap-2">
        <button className={button} disabled={hud.locked} onClick={props.onLevels}>
          Niveles
        </button>
        <button className={button} disabled={hud.locked} onClick={props.onOpenSkills}>
          Habilidades
        </button>
        <CollectButton hud={hud} onToggle={props.onToggleCollect} />
        <BoostButton hud={hud} onBoost={props.onBoost} />
        {hud.cameraManual && (
          <button className={button} disabled={hud.locked} onClick={props.onFollowCamera}>
            Seguir cámara
          </button>
        )}
        {hud.goldenFound && !props.showComplete && (
          <button className={button} disabled={hud.locked} onClick={props.onNextLevel}>
            Siguiente nivel
          </button>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-4 flex flex-col items-center gap-3">
        {props.showComplete && (
          <div className={`pointer-events-auto flex flex-col items-center gap-2 ${panel}`}>
            <p className="text-sm text-amber-200/90">¡Encontraste el Pixel Dorado!</p>
            <div className="flex gap-2">
              <button className={button} onClick={props.onNextLevel}>
                Siguiente nivel
              </button>
              <button className={button} onClick={props.onDismissComplete}>
                Seguir rompiendo
              </button>
              <button className={button} onClick={props.onLevels}>
                Niveles
              </button>
            </div>
          </div>
        )}
        <p className="rounded-full bg-black/35 px-3 py-1 text-white/60">{hint}</p>
      </div>
    </div>
  )
}

export function ClosingScreen({ lifetimeScore, onLevels }: { lifetimeScore: number; onLevels(): void }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4 text-center text-white/90">
        <h1 className="text-2xl font-light tracking-wide">Completaste todos los niveles</h1>
        <p className="text-sm text-white/60">
          Puntuación total: <span className="tabular-nums text-white/90">{fmt(lifetimeScore)}</span>
        </p>
        <button className={button} onClick={onLevels}>
          Niveles
        </button>
      </div>
    </div>
  )
}
