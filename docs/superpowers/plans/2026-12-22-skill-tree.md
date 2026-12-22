# Skill Tree (+ silver glow) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A data-driven skill tree (Recoger, Acelerar tiempo, red Fuerza/Velocidad, Penetrante, Explosiva) with a tree screen and ball types chosen at launch; plus a glow on revealed silver pixels.

**Architecture:** `src/core/skills.ts` catalogue drives purchase rules, the tree UI and persistence. Balls carry their own `damage`/`strength` so physics stays independent of game state; each `BallKind` has a contact policy in physics. Real-time cooldowns and the time boost live in pure UI-layer state machines next to the ceremony.

**Tech Stack:** existing — TypeScript strict, React, Tailwind, Canvas, Web Audio, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-skill-tree-design.md`

## Global Constraints

- Costs: Recoger 3; Acelerar tiempo 8; Fuerza ×2/×3/×4 = 5/10/20; Velocidad ×2/×3/×4 = 5/10/20; Penetrante 10; Explosiva 15. Levels bought in order. Paid once; unlimited use.
- Recoger: random flying ball → hand; select skill then right-click on the board (touch: tap the selected button again); cooldown 10 s **real time**.
- Acelerar: 6 s real at ×10 game time; cooldown 60 s real; ends immediately when a ceremony starts; while a revealed golden exists, game time per frame ≤ 0.25 s.
- Fuerza/Velocidad apply to red balls only (including red balls already flying when bought).
- First hit on a hidden cell only reveals, for every ball type. Multi-colour drop scores Σ(colour+1) per colour peeled. Every destroyed cell counts toward Fibonacci.
- Piercing: strength 2; hidden → reveal + bounce; revealed colour → drop min(strength, colour), strength −= dropped; broke & strength > 0 → pass through; strength 0 → bounce + reset; revealed silver/golden cost 1; white → bounce; any bounce (incl. edge) resets strength.
- Explosive: hit cell + 8 neighbours each take one hit (damage 1), then bounce; explosion hits are real hits (golden breaks → ceremony on the golden; silver pays coin) and every affected cell is reported as a collision.
- `maya.progress` v2 skills `{ collect, timeBoost, redStrength 1..4, redSpeed 1..4, piercing, explosive }`; v1 migrates.
- Tree screen opens from selector and HUD; pauses the game (cooldowns/boost frozen). Only delivered skills are shown.
- Branches stacked in order: `update/silver-glow` (from develop, independent), `feature/skill-tree` (from develop), `feature/time-boost`, `feature/red-ball-upgrades`, `feature/piercing-ball`, `feature/explosive-ball` (each from the previous). English code/commits `type(scope): subject`, Spanish UI copy, no comments except one-line "why".

## Review Focus

1. Piercing ball at high speed must never tunnel or end inside a solid cell (invariant test in Task 8).
2. Explosion next to the board edge / white glyph cells: off-board skipped, white only revealed, no throw (test in Task 10).
3. v1 progress with `collect: true` keeps Recoger after migration (test in Task 2).
4. Boost + revealed golden at low fps: a golden break is still predicted (test on the frame-cap helper in Task 5).
5. Buying Velocidad mid-level rescales red balls already flying, without changing direction (test in Task 7).

---

### Task 0: Silver glow (`update/silver-glow`, from develop)

**Files:** Modify `src/render/renderer.ts`.
- [ ] **Step 1:** Draw a soft silver halo around every revealed silver cell (same technique as the golden halo but smaller and cooler: radius 0.9–1.3 cells pulsing with t, `rgba(220,230,245,0.55)` → transparent, `'lighter'` composite restored). Iterate silver cells efficiently (scan only once per frame; ~40 cells).
- [ ] **Step 2:** `pnpm test && pnpm typecheck && pnpm lint && pnpm build` → PASS.
- [ ] **Step 3:** Controller browser check (screenshot with a revealed silver).
- [ ] **Step 4: Commit** `update(render): glow on revealed silver pixels`.

### Task 1: Skill catalogue (`feature/skill-tree`)

**Files:** Create `src/core/skills.ts`, `tests/core/skills.test.ts`.

**Interfaces:**
- `type SkillState = { collect: boolean; timeBoost: boolean; redStrength: number; redSpeed: number; piercing: boolean; explosive: boolean }`
- `type SkillId = 'collect' | 'timeBoost' | 'redStrength' | 'redSpeed' | 'piercing' | 'explosive'`
- `type SkillEntry = { id: SkillId; branch: 'general' | 'red' | 'piercing' | 'explosive'; name: string; description: string; costs: number[] }` (one cost per purchasable level; boolean skills have one)
- `SKILLS: readonly SkillEntry[]`, `defaultSkills(): SkillState`, `skillLevel(s: SkillState, id): number` (booleans 0/1; red levels 1..4 map to purchased count level−1), `nextCost(s, id): number | null`, `canBuy(s, id, coins): boolean`, `buy(s, id): SkillState` (pure).
- `deliveredSkills: ReadonlySet<SkillId>` (the tree shows only these; this task: `collect`).
- [x] **Step 1: Failing tests:** costs exactly per Global Constraints; `nextCost` for redStrength 1→5, 2→10, 3→20, 4→null; `canBuy` false without coins or when maxed; `buy` increments / sets true and is pure.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** (names/descriptions in Spanish). **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(core): data-driven skill catalogue`.

### Task 2: Skills in state and progress v2 (`feature/skill-tree`)

**Files:** Modify `src/core/game.ts`, `src/persistence/progress.ts`, `src/ui/useGame.ts` (sync), tests.

**Interfaces:** `GameState.skills: SkillState`; `buySkill(s: GameState, id: SkillId): boolean` (uses `canBuy`/`buy`, deducts `nextCost`); carry `skills: SkillState`; `Progress.skills: SkillState`, version 2, v1 migration.
- [ ] **Step 1: Failing tests:** buySkill deducts the right cost per level and refuses when maxed/insufficient; progress round-trip v2; v1 `{collect:true}` → v2 with collect true and other defaults (Review Focus 3); invalid v2 (redStrength 5, piercing "yes") → defaults.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; update the wallet sync in useGame to compare/copy the full `SkillState`. **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): skill state in game and progress v2`.

### Task 3: Recoger rework (`feature/skill-tree`)

**Files:** Modify `src/core/game.ts`, `src/core/config.ts` (`COLLECT_COOLDOWN_S: 10`), `src/ui/input.ts`, `src/ui/GameCanvas.tsx`, `src/ui/useGame.ts`, `src/ui/Hud.tsx`; tests.

**Interfaces:** `collectRandomBall(s: GameState, nowReal: number): number | null` (returns removed ball id; requires playing, skill owned, `nowReal >= s.collectReadyAtReal`, ≥1 ball; picks with `nextInt(s.rng, n)`; tray +1; `collectReadyAtReal = nowReal + 10`). Remove the old targeted `collectBall`, `armedCollect` ball-under-pointer flow and `classifyPointerDown`'s `'collect'` action.
- [x] **Step 1: Failing tests:** random collect removes exactly one ball and adds one to tray; refused before cooldown, without skill, with no balls; deterministic with seed; cooldown is in the supplied real clock (tick advancing game time does not shorten it).
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** core; UI: Recoger button toggles "selected"; while selected, `contextmenu`/right-button pointerdown on the canvas triggers `collectRandomBall(state, performance.now()/1000)` and deselects; on touch devices tapping the selected button again triggers it. HUD shows real-time cooldown.
- [x] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm lint` → PASS.
- [x] **Step 5: Commit** `feat: Recoger takes a random ball with a 10 s real-time cooldown`.

### Task 4: Skill tree screen (`feature/skill-tree`)

**Files:** Create `src/ui/SkillTree.tsx`; modify `src/ui/useGame.ts`, `src/ui/Hud.tsx`, `src/ui/LevelSelect.tsx`, `src/App.tsx`.
- [x] **Step 1:** Overlay screen "Habilidades": columns General / Bolita roja / Penetrante / Explosiva (only branches with delivered skills), cards with name, description, cost or "Comprada"/"Nivel N", buy button (disabled when unaffordable). Coins shown on top. Opened from LevelSelect ("Habilidades" button) and the HUD; in-game it pauses the simulation (skip tick, freeze real-time cooldown clocks by tracking paused duration). Buying → `buySkill` in-game (or progress-only from the selector) → save progress.
- [x] **Step 2:** Remove the old "Recoger (3 monedas)" buy path from the HUD (buying now happens in the tree).
- [x] **Step 3: Verify** `pnpm test && pnpm typecheck && pnpm lint && pnpm build`.
- [x] **Step 4:** Controller browser check (fresh dev server port if :5173 CSS is stale): open tree from selector and HUD, buy Recoger with rigged coins, pause/resume, right-click collect works.
- [x] **Step 5: Commit** `feat(ui): skill tree screen`.

### Task 5: Time boost (`feature/time-boost`)

**Files:** Create `src/ui/boost.ts` (pure) + `tests/ui/boost.test.ts`; modify `src/core/skills.ts` (deliver `timeBoost`), `src/core/game.ts` (tick clamp accepts a max), `src/ui/useGame.ts`, `src/ui/Hud.tsx`.

**Interfaces:** `type Boost = { activeUntil: number; readyAt: number }`; `activateBoost(b, nowReal): Boost | null` (needs ready); `boostScale(b, nowReal): number` (10 while active else 1); `cancelBoost(b, nowReal): Boost`; `frameGameDt(realDt: number, scale: number, goldenRevealed: boolean): number` = min(realDt, MAX_FRAME_DT) × scale, capped at 0.25 when goldenRevealed. `tick(s, dt, maxDt = CONFIG.MAX_FRAME_DT)`.
- [x] **Step 1: Failing tests:** activation only when ready; active 6 s; cooldown 60 s from activation; cancel ends now and keeps readyAt; `frameGameDt(0.1, 10, true)` = 0.25, `(0.1, 10, false)` = 1.0, `(0.5, 1, false)` = 0.25 (Review Focus 4).
- [x] **Step 2: Run** → FAIL. **Step 3: Implement**; UI: effective scale = ceremony active ? ceremony timeScale : boostScale; ceremony start cancels the boost; "Acelerar" button with cooldown/active indicator; paused while tree open.
- [x] **Step 4: Verify** suite + browser check. **Step 5: Commit** `feat: time boost skill`.

### Task 6: Multi-colour damage scoring (`feature/red-ball-upgrades`)

**Files:** Modify `src/core/types.ts` (`HitResult.colourAfter: number`), `src/core/board.ts`, `src/core/progress.ts` (`pointsForDrop(before, after)`), `src/core/game.ts`; tests.
- [x] **Step 1: Failing tests:** revealed violet hit with damage 3 → drop to green, `colourAfter` 4, points 8+7+6 = 21; damage ≥ colour → break, points Σ down to red; reveal hit points n+1 (unchanged).
- [x] **Step 2–4:** RED → implement → GREEN. **Step 5: Commit** `update(core): score every colour peeled by a hit`.

### Task 7: Red Fuerza and Velocidad (`feature/red-ball-upgrades`)

**Files:** Modify `src/physics/ball.ts` (`Ball.damage`), `src/physics/step.ts` (use `ball.damage`), `src/core/game.ts`, `src/core/skills.ts` (deliver redStrength, redSpeed); tests.

**Interfaces:** launch sets red `damage = redStrength`, speed `BALL_SPEED × redSpeed`; `buySkill` for redStrength/redSpeed updates red balls already flying (damage; velocity rescaled keeping direction).
- [x] **Step 1: Failing tests:** launched red ball damage/speed follow levels; buying Velocidad mid-level rescales existing red balls' |v| and preserves direction (Review Focus 5); a red ball with damage 3 drops 3 colours on a revealed cell.
- [x] **Step 2–4:** RED → implement → GREEN (prediction still uses balls' own damage, no game-state coupling).
- [x] **Step 5: Commit** `feat: red ball strength and speed upgrades`.

### Task 8: Piercing physics (`feature/piercing-ball`)

**Files:** Modify `src/physics/ball.ts` (`BallKind = 'red' | 'piercing' | 'explosive'`, rename `'standard'`→`'red'`, `Ball.strength`), `src/physics/step.ts`, `src/core/game.ts` (`launchBall(s, x, y, angle, kind = 'red')` refuses locked kinds), `src/core/skills.ts` (deliver piercing); tests.
- [x] **Step 1: Failing tests:** piercing through a row of revealed reds: breaks the first, passes through, breaks the second (strength 0) and bounces back with strength reset to 2; hidden cell → reveal + bounce, strength unchanged at 2; revealed violet → drops 2 colours then bounces; white → bounce; edge bounce resets strength; invariant: seeded random piercing launches for 2000 steps never end a step inside a non-Empty cell (Review Focus 1); launching piercing without the skill is refused.
- [x] **Step 2–4:** RED → implement (pass-through continues within the same step distance; still at most one *bounce* per step; keep the corner/inset rules) → GREEN.
- [x] **Step 5: Commit** `feat(physics): piercing ball`.

### Task 9: Ball type selector and piercing visuals (`feature/piercing-ball`)

**Files:** Modify `src/ui/Hud.tsx`, `src/ui/useGame.ts`, `src/ui/GameCanvas.tsx`, `src/render/renderer.ts`.
- [x] **Step 1:** HUD chips for unlocked kinds ("Roja", "Penetrante", "Explosiva" when delivered), selected kind used by launches; renderer draws piercing balls pale silver-blue with a short streak along −v.
- [x] **Step 2:** Verify suite + controller browser check. **Step 3: Commit** `feat(ui): choose the ball type before launching`.

### Task 10: Explosive ball (`feature/explosive-ball`)

**Files:** Modify `src/physics/step.ts`, `src/core/skills.ts` (deliver explosive), `src/render/renderer.ts` (orange pulsing ball + small blast ring on contact via a collision-driven fx), `src/core/game.ts` if needed; tests.
- [ ] **Step 1: Failing tests:** contact on a revealed red surrounded by 8 revealed reds → all 9 destroyed, 9 collisions reported, ball bounced; hidden neighbours only revealed; off-board neighbours skipped at a corner and white neighbours revealed only, no throw (Review Focus 2); revealed golden neighbour breaks and `predictGoldenImpact` sees it; revealed silver neighbour pays a coin in game.
- [ ] **Step 2–4:** RED → implement → GREEN.
- [ ] **Step 5:** Verify suite + controller browser check. **Step 6: Commit** `feat: explosive ball`.

### Task 11: Close out
- [ ] Per branch: whole-branch review, push, PR (stacked bases). No merge without user confirmation.
