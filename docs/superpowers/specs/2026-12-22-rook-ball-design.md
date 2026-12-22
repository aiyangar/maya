# Rook Ball (Bolita Torre) — Design

Status: approved by user 2026-12-22
Builds on: `2026-12-22-ball-upgrade-tree-design.md`

## Rules
- Moves only along the axes (0°, 90°, 180°, 270°). The launch angle snaps to the nearest axis; the aim line shows the snapped direction.
- Hits like the basic ball: bounces on every cell contact and applies its Fuerza (quarter units, same formula as red: 4 × multiplier).
- **No anti-lock:** if it keeps bouncing forever (e.g. between two white walls) it stays stuck until the player uses Recoger.
- Launched from a cell centre along an axis it never meets an exact corner, so reflections keep it on its axis.
- Points, Fibonacci, golden (direct hit → ceremony) as for every ball.

## Tree and costs
- Fourth ball at the end of the ball row: Básica — Penetrante — Explosiva — **Torre** (requires Explosiva), cost **20**.
- Own Velocidad V1–V4 and Fuerza F1–F4 tracks, costs 8/15/30/60, multiplier 1 + 0.75n.

## Look
- Turquoise ball (#2fd4c4 → rgba(47,212,196,0.35)); HUD chip "Torre" with a turquoise dot.

## Persistence
- `maya.progress` v3 gains `skills.rook: boolean` and `speed.rook` / `strength.rook`; v3 saves without them load with false/0 (no version bump).

## Approaches
- New `BallKind 'rook'` with its own behaviour flag `antiLock: false` and launch-time snapping (chosen) — fits the existing per-kind behaviour table.
- Clamping velocity every physics step — redundant (axis motion is preserved by reflection) and costlier.
