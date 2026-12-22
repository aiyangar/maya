# Ball Upgrade Tree Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Per-ball Velocidad/Fuerza (levels 0..4, ×(1+0.75n)) with quarter-unit damage, prerequisites, progress v3, and a node-graph tree screen with two trunks and a side panel.

**Architecture:** `skills.ts` becomes a node catalogue (id, trunk, level costs, `requires`, layout position). Damage/strength move to quarter units end to end (board keeps partial quarters per cell). The tree screen renders nodes and edges from catalogue layout data.

**Tech Stack:** existing — TypeScript strict, React, Tailwind, Canvas/SVG, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-ball-upgrade-tree-design.md`

## Global Constraints

- Level n ∈ 0..4; multiplier `1 + 0.75·n`. Velocidad: speed = BALL_SPEED × mult for each kind. Fuerza: red damage = 4·mult quarters (4,7,10,13,16); explosive per-cell damage = same; piercing strength = 8 + 3·n quarters (8..20).
- Each colour stage = 4 quarters; cells keep partial quarters; first hit on a hidden cell only reveals (no damage). Any hit on a revealed silver/golden breaks it (one stage); piercing spends 4 quarters on them.
- Costs: Básica tracks 5/10/20/40; Penetrante & Explosiva tracks 8/15/30/60; Penetrante 10 (requires Básica, always owned); Explosiva 15 (requires Penetrante); Recoger 3; Acelerar 8 (requires Recoger). Track level k requires level k−1 and the ball.
- Progress v3 `skills = { collect, timeBoost, piercing, explosive, speed: {red,piercing,explosive}, strength: {red,piercing,explosive} }`; v2 `redSpeed/redStrength` m → level m−1; v1 still migrates.
- Branch `feature/ball-upgrade-tree` (from develop). English code/commits `type(scope): subject`, Spanish UI copy, no comments except one-line "why".

## Review Focus

1. Quarter damage must keep damage-1 behaviour identical to today (4 quarters = 1 colour, every existing hit-rule test green).
2. Piercing with fractional strength never loops forever / never ends inside a solid cell (invariant test, Task 2).
3. v2 save with `redStrength: 4` migrates to strength.red = 3 and keeps coins (Task 1).
4. Buying a Velocidad level mid-level rescales only balls of that kind (Task 2).
5. A locked node cannot be bought from the panel even with enough coins (Task 1 core + Task 3 UI).

---

### Task 1: Node catalogue, prerequisites, progress v3

**Files:** Modify `src/core/skills.ts`, `src/core/game.ts` (buySkill), `src/persistence/progress.ts`, `src/ui/useGame.ts` (wallet sync types), tests.

**Interfaces:**
- `type BallKindId = 'red' | 'piercing' | 'explosive'`; `type SkillState` per Global Constraints.
- `type NodeId = 'collect' | 'timeBoost' | 'piercing' | 'explosive' | \`speed:${BallKindId}\` | \`strength:${BallKindId}\``.
- `type SkillNode = { id: NodeId; trunk: 'general' | 'balls'; name: string; costs: number[]; requires: NodeId[]; describe(level: number): string; layout: { col: number; row: number } }` (`row` negative above the ball row, positive below; for tracks the UI expands one cell per level).
- `SKILL_NODES`, `defaultSkills()`, `nodeLevel(s, id): number` (booleans 0/1; tracks 0..4; red ball is always owned), `maxLevel(id)`, `isUnlocked(s, id): boolean` (every `requires` node owned; a ball track requires its ball — red is always owned), `nextCost(s, id): number | null`, `canBuy(s, id, coins)`, `buy(s, id)`, `sameSkills(a, b)`, `levelMultiplier(n) = 1 + 0.75n`.
- `buySkill(s, id: NodeId)` in game.ts.
- [ ] **Step 1: Failing tests:** costs per Global Constraints; Explosiva locked until Penetrante; Acelerar locked until Recoger; speed:piercing locked until piercing owned; track nextCost walks 8/15/30/60/null; v2 migration (Review Focus 3) and v1 migration; invalid v3 → default skills keeping other fields.
- [ ] **Step 2–4:** RED → implement → GREEN (`pnpm test && pnpm typecheck`). Remove old `redStrength`/`redSpeed` ids everywhere (UI may temporarily show nothing new — Task 3 rebuilds the screen; keep the app compiling).
- [ ] **Step 5: Commit** `feat(core): node-based skill catalogue with prerequisites and progress v3`.

### Task 2: Quarter-unit damage and per-kind upgrades

**Files:** Modify `src/core/board.ts` (applyHit takes quarters; `hits` stores partial quarters for colour cells), `src/core/config.ts`, `src/physics/ball.ts`, `src/physics/step.ts` if needed, `src/core/game.ts` (launch per kind: speed and damage/strength from levels; buySkill rescales flying balls of that kind; damage updates), tests (board, step, game, predict).
- [ ] **Step 1: Failing tests:** damage 4 quarters ≡ today's single-colour drop (all existing expectations, adapted to quarters, stay); 7-quarter hits on a revealed violet: drops 1 then 2 colours (7, 14 → floor/4 accounting with leftover); reveal hit deals no damage regardless of quarters; scoring = Σ colours peeled (pointsForDrop) unchanged; piercing strength 11 quarters through revealed reds (4 each): passes two, third red takes 3 quarters (partial), bounces and recharges to 11; invariant: random piercing/explosive/red launches with fractional levels never end inside a solid cell (Review Focus 2); buying speed:piercing rescales only piercing balls (Review Focus 4); explosive per-cell damage uses its strength level.
- [ ] **Step 2–4:** RED → implement → GREEN. Prediction keeps working (balls carry their own quarters).
- [ ] **Step 5: Commit** `feat: quarter-unit damage and per-ball speed/strength upgrades`.

### Task 3: Node-graph tree screen

**Files:** Rewrite `src/ui/SkillTree.tsx` (+ small `src/ui/treeLayout.ts` pure helper with a test), touch `src/ui/useGame.ts` / `src/App.tsx` only as needed.
- [ ] **Step 1: Failing test** for `treeLayout(nodes)`: returns node boxes (one per level for tracks: V1 nearest the ball, V4 farthest; F1 nearest below) and edges (ball↔ball chain, ball→V1→…→V4, ball→F1→…→F4, Recoger→Acelerar) with integer grid coordinates; deterministic.
- [ ] **Step 2: Implement** the screen: two trunks (General left, Bolitas right) on an SVG/absolute grid, square icon nodes (ball colour dot; ↑ Velocidad, ✦ Fuerza, level digit), lines between nodes, states owned (gold border) / buyable (light border) / locked (dimmed). Clicking a node selects it; right panel shows name, `describe(next level)`, `[n/4]` or "Comprada", cost and "Comprar" (disabled if locked or unaffordable). Keep "Cerrar"/Escape, coins display, in-game pause.
- [ ] **Step 3:** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
- [ ] **Step 4:** Controller browser check (fresh dev server): layout matches the spec diagram, buying walks levels, locked nodes refuse, panel updates.
- [ ] **Step 5: Commit** `feat(ui): node-graph skill tree with two trunks and detail panel`.

### Task 4: Close out
- [ ] Whole-branch review, push, PR to develop. Merges only with user confirmation.
