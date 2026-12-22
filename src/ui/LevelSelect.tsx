import { useEffect, useRef } from 'react'
import { CONFIG } from '../core/config'
import type { Progress } from '../persistence/progress'
import { numeralThumbPixels } from '../render/numeralThumb'

const fmt = (n: number) => n.toLocaleString('es')

const THUMB_PX = 25
const STONE = '#1b2622'
const GLYPH = '#ffffff'
const LEVELS = Array.from({ length: CONFIG.MAX_LEVEL + 1 }, (_, i) => i)

function NumeralThumb({ level }: { level: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = STONE
    ctx.fillRect(0, 0, THUMB_PX, THUMB_PX)
    ctx.fillStyle = GLYPH
    const px = numeralThumbPixels(level, THUMB_PX)
    for (let i = 0; i < px.length; i++) {
      if (px[i]) ctx.fillRect(i % THUMB_PX, Math.floor(i / THUMB_PX), 1, 1)
    }
  }, [level])
  return (
    <canvas
      ref={ref}
      width={THUMB_PX}
      height={THUMB_PX}
      className="aspect-square w-full rounded-md [image-rendering:pixelated]"
    />
  )
}

type LevelSelectProps = {
  progress: Progress
  onSelect(level: number): void
  onOpenSkills(): void
}

export function LevelSelect({ progress, onSelect, onOpenSkills }: LevelSelectProps) {
  return (
    <div className="absolute inset-0 overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center gap-6 px-4 py-8 text-white/90">
        <h1 className="text-2xl font-light tracking-wide">Elige un nivel</h1>
        <div className="flex items-center gap-6 text-sm text-white/60">
          <span>
            Monedas: <span className="tabular-nums text-white/90">{fmt(progress.coins)}</span>
          </span>
          <span>
            Puntuación total: <span className="tabular-nums text-white/90">{fmt(progress.lifetimeScore)}</span>
          </span>
          <button
            onClick={onOpenSkills}
            className="rounded-md bg-white/10 px-3 py-1.5 text-xs text-white/90 transition-colors hover:bg-white/20"
          >
            Habilidades
          </button>
        </div>
        <div className="grid w-full grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7">
          {LEVELS.map((level) => {
            const unlocked = level <= progress.highestUnlocked
            const frontier = level === progress.highestUnlocked
            return (
              <button
                key={level}
                disabled={!unlocked}
                onClick={() => onSelect(level)}
                className={`flex flex-col items-center gap-1.5 rounded-lg bg-black/45 p-2 text-xs transition-colors enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35 ${
                  frontier ? 'ring-2 ring-[#f5c542]' : ''
                }`}
              >
                <NumeralThumb level={level} />
                <span className={frontier ? 'text-[#f5c542]' : 'text-white/75'}>Nivel {level}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
