# Seer Ball (Bolita Vidente) — Design

Status: approved by user 2026-12-22
Builds on: `2026-12-22-ball-upgrade-tree-design.md`, `2026-12-22-rook-ball-design.md`

## Rules
- Fixed Fuerza 0.5 = **2 quarters** per hit (no Fuerza track). Base speed (BALL_SPEED × Velocidad multiplier).
- **Videncia:** on every cell contact — **including the first** — it first reveals every hidden cell within a Euclidean radius R of the contact cell's centre, then applies its hit. Because the contact cell is revealed first, the hit already deals damage (no reveal-only hit for this ball). Board-edge bounces don't reveal.
- Reveal = set `revealed`: colours show, silver starts shining (`silverRevealed`), white glyph cells show (and can complete a glyph piece → `glyphRevealed`), a hidden golden becomes revealed (`goldenRevealed`; it still needs a direct hit to break). Revealing gives no points.
- Bounces like the basic ball; normal anti-lock.

## Tree, levels, costs
- Fifth ball after Torre: Básica — Penetrante — Explosiva — Torre — **Vidente** (requires Torre), cost **25**.
- Tracks: **Velocidad** V1–V4 (×1.75, ×2.5, ×3.25, ×4) and **Videncia** V1–V4: radius 5 → 6.25 → 7.5 → 8.75 → 10 cells (cap 10). Costs 8/15/30/60 each.

## Look and sound
- Lilac ball (#b48cff → rgba(180,140,255,0.35)); HUD chip "Vidente". On each reveal, a soft lilac ring expanding to R (≈0.4 s) and a very soft high shimmer (rate-limited, normal class).

## Persistence
- `maya.progress` v3 gains `skills.seer`, `speed.seer` and a `sight.seer` level; missing → false/0.

## Approaches
- New `BallKind 'seer'` whose contact handler reveals then hits, surfacing revealed cells as events (chosen).
- Reveal as a separate pass after physics — loses the "reveal before hit" ordering.
