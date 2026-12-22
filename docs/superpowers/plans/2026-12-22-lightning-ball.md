# Lightning Ball Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the "Bolita Rayo" per the spec.

**Spec:** `docs/superpowers/specs/2026-12-22-lightning-ball-design.md`

## Global Constraints
- Speed BALL_SPEED × (0.5 + 0.375·speed.lightning) (0.5..2). Own contact damage 0 (reveal only).
- Frontier radius 4 cells; roll every 0.25 s game time per ball (accumulate per-ball timer in game time from physics dt); chance 1/20 via the game rng; bolt range 6 cells; bolt count 4 (+1 at R3, +1 at R4); bolt damage 4/7/10 quarters (R0/R1/R2+); reveal-first for bolt targets; bolts never break the golden; bolt targets exclude Empty and White.
- Rayo cost 30 requires seer; tracks speed:lightning and bolts:lightning cost 8/15/30/60.
- v3 saves without lightning fields load as false/0.
- Branch `feature/lightning-ball` from develop. English code/commits `type(scope): subject`, Spanish UI copy, no comments except one-line "why".

## Review Focus
1. Bolt on a hidden cell only reveals; a second bolt damages (Task 1).
2. Bolt never breaks a golden, revealed or not (Task 1).
3. Deterministic: same seed → same bolts; predictGoldenImpact unaffected by bolts (they can't break golden) (Task 1).
4. Away from the frontier (> 4 cells) no rolls happen (Task 1).
5. Many lightning balls at ×10 boost: bolt events don't flood audio/visuals (rate-limit / cap) (Task 2).

---

### Task 1: Core and physics
**Files:** `src/physics/ball.ts`, `src/physics/step.ts`, `src/core/board.ts` (helpers), `src/core/skills.ts`, `src/core/game.ts`, `src/core/events.ts` (`bolt` event {from x,y; to x,y}), `src/persistence/progress.ts`, `src/core/config.ts`, tests.
- [x] **Step 1: Failing tests** for Review Focus 1–4 + catalogue/tracks/costs, launch refused without skill, speed per level, bolt count/damage per level, targets nearest within 6 distinct, silver coin and scoring via bolts.
- [x] **Step 2–4:** RED → implement → GREEN.
- [x] **Step 5: Commit** `feat(core): lightning ball with frontier bolts`.

### Task 2: Tree, HUD, visuals, audio
**Files:** `src/ui/treeLayout.ts` (6th column; tracks Velocidad ↑ and Rayos ⚡), `src/ui/SkillTree.tsx`, `src/ui/Hud.tsx`, `src/ui/useGame.ts`, `src/ui/useCeremony.ts` (bolt fx, capped), `src/render/renderer.ts`, `src/audio/synth.ts`, tests.
- [x] **Step 1:** Failing layout/fx tests → implement → green.
- [x] **Step 2:** UI chip "Rayo", yellow ball, zigzag bolts, crackle sound rate-limited.
- [x] **Step 3:** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
- [x] **Step 4:** Controller browser check.
- [x] **Step 5: Commit** `feat(ui): lightning ball in the tree, HUD, renderer and audio`.

### Task 3: Close out
- [ ] Whole-branch review, push, PR. Merge only with user confirmation.
