# Hit Rules + Level Select Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** n+1 hits per colour stage with reveal-first, points per hit (n+1), then a fresh-game-per-visit model with a Maya-numeral level selector and saved progress.

**Architecture:** Part 1 changes pure core rules (`board.ts`, `progress.ts`, `game.ts`). Part 2 replaces board persistence with a small progress record, lets the core start any level with carried coins/skills/score, and adds a React selector screen.

**Tech Stack:** existing — TypeScript strict, React, Tailwind, Canvas, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-hit-rules-and-level-select-design.md`

## Global Constraints

- Colour n withstands n + 1 hits per stage (`hitsToDrop(n) = n + 1`); first hit reveals and counts in the first stage. Red total 2, violet total 35.
- Hidden silver: reveal hit (`silverRevealed`) then break hit; proximity-activated silver: 1 hit. Golden and white unchanged.
- Points: each hit on a colour block = n + 1 (n = colour before the hit); white/silver/golden hits = 0; mine-destroyed colour cell = n + 1, silver 0. Fibonacci still counts ball-destroyed pixels.
- Progress key `maya.progress` = `{ version: 1, highestUnlocked: 0..20, coins, skills: { collect }, lifetimeScore }`; legacy `maya.save` removed on load. Storage access never throws (blocked storage → defaults).
- Unlock L+1 when the golden of level L breaks (L < 20), saved immediately.
- Branches: Tasks 1–2 on `update/hit-rules` (from develop); Tasks 3–5 on `feature/level-select` (from `update/hit-rules`). English code/commits, Spanish UI copy, no comments except one-line "why".

## Review Focus

1. Hidden silver adjacent to a destroyed cell is activated by proximity first → must break in one hit (test in Task 1).
2. A violet stage drop: points use the colour before the hit (8 for the hit that drops violet to indigo) (test in Task 2).
3. Corrupt / old-version `maya.progress`, or blocked storage → defaults, never crash (test in Task 3).
4. `highestUnlocked` never exceeds 20 and never decreases when replaying an earlier level (test in Task 4).
5. Leaving a level via "Niveles" mid-ceremony is impossible (input locked) and mid-play keeps coins earned so far (Task 5 manual check).

---

### Task 1: n+1 hit rule and silver reveal hit (`update/hit-rules`)

**Files:** Modify `src/core/board.ts`, `src/core/types.ts` (HitOutcome), `src/core/game.ts`. Tests: `tests/core/board.test.ts`, `tests/core/game.test.ts`, `tests/physics/step.test.ts` / `tests/core/predict.test.ts` only where they encode old hit counts.

**Interfaces:** `hitsToDrop(colour) = colour + 1`. `HitOutcome` adds `'silverRevealed'`; `physicsStep` maps it to the existing `{ type: 'silverRevealed', x, y }` event (no destroy bookkeeping).

- [ ] **Step 1: Failing tests:** `hitsToDrop(1..7)` = `[2,3,4,5,6,7,8]`; violet: exactly 35 hits to Empty with 6 `'drop'` and last `'break'`; red: 2 hits (first `'hit'` with `firstReveal` true, second `'break'`); green after 5 hits → yellow, hits reset; hidden silver: first hit `'silverRevealed'` (kind stays Silver, revealed 1), second `'silver'` (Empty); revealed (proximity) silver: one hit `'silver'`; game: hidden silver first ball hit emits `silverRevealed` and no coin, second emits `silver` and +1 coin.
- [ ] **Step 2: Run** `pnpm test` → new expectations FAIL. **Step 3: Implement.** Update any other test that hard-codes 2n−1 counts. **Step 4: Run** `pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `update(core): n+1 hits per colour stage, reveal-first silver`.

### Task 2: Points per hit (`update/hit-rules`)

**Files:** Modify `src/core/progress.ts`, `src/core/game.ts`. Tests: `tests/core/progress.test.ts`, `tests/core/game.test.ts`.

**Interfaces:** `pointsForHit(colour: number): number` (colour 1..7 → colour + 1; anything else 0); `recordHit(stats: LevelStats, colour: number): number` (adds and returns points); `recordDestroyed` no longer touches `score`.

- [ ] **Step 1: Failing tests:** `pointsForHit` 1..7 → 2..8, White/Silver/Golden/Empty → 0; a ball hit on a fresh violet adds 8; the hit that drops violet→indigo adds 8 and the next adds 7; white/silver/golden hits add 0; `placeMine` on a known 3×3 of colours adds Σ(n+1) (silver 0); destroyed count still drives Fibonacci (13 ball-destroys → 6 balls) while score follows hits.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (hit/drop/break outcomes call `recordHit` with `colourBefore`; mine adds `pointsForHit(kind)` per destroyed cell before destroying — use `MineResult`/board data available; extend `MineResult` with `destroyedKinds: number[]` if needed). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `update(core): award n+1 points per hit`.

### Task 3: Progress persistence (`feature/level-select`)

**Files:** Create `src/persistence/progress.ts`, `tests/persistence/progress.test.ts`. Delete `src/persistence/save.ts`, `tests/persistence/save.test.ts`.

**Interfaces:** `type Progress = { highestUnlocked: number; coins: number; skills: { collect: boolean }; lifetimeScore: number }`, `defaultProgress(): Progress`, `loadProgress(storage?: Storage): Progress` (removes legacy `maya.save`; invalid/blocked → default), `saveProgress(p: Progress, storage?: Storage): void` (never throws), `unlockAfter(p: Progress, level: number): Progress` (highestUnlocked = min(20, max(current, level + 1))).

- [ ] **Step 1: Failing tests:** round trip; garbage / wrong version / out-of-range (highestUnlocked 25, negative coins, non-integers) → default; throwing `localStorage` getter → default load, silent save; legacy `maya.save` removed by `loadProgress`; `unlockAfter` caps at 20 and never decreases (replaying level 2 when 5 is unlocked keeps 5).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Remove `save.ts` and its test; fix imports (UI wiring comes in Task 5 — keep the app compiling by temporarily loading `newGame` in `useGame` if needed). **Step 4: Run** `pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(persistence): progress record replaces board autosave`.

### Task 4: Start any level with carried progress (`feature/level-select`)

**Files:** Modify `src/core/game.ts`. Test: `tests/core/game.test.ts`.

**Interfaces:** `newGame(seed: number, level = 0, carry?: { coins: number; skills: { collect: boolean }; lifetimeScore: number }): GameState`. `nextLevel` unchanged in behaviour (level 20 → finished).

- [ ] **Step 1: Failing tests:** `newGame(7, 5, carry)` → level 5 board (white cells equal `numeralMask(5)`), phase `placingMine`, coins/skills/lifetimeScore from carry; default args equal previous behaviour; throws for level outside 0..20.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): start a game at any level with carried progress`.

### Task 5: Level selector UI and wiring (`feature/level-select`)

**Files:** Create `src/ui/LevelSelect.tsx`, `src/render/numeralThumb.ts` (pure: `numeralThumbPixels(level, px): Uint8Array` downsampled mask) + test `tests/render/numeralThumb.test.ts`. Modify `src/ui/useGame.ts`, `src/ui/Hud.tsx`, `src/App.tsx`.

- [ ] **Step 1: Failing test** for `numeralThumbPixels`: length px², level 0 non-empty, level 1 has fewer lit pixels than level 19, deterministic.
- [ ] **Step 2: Run** → FAIL; implement the helper → PASS.
- [ ] **Step 3: UI:**
  - App shows `LevelSelect` when no level is active (on open). Grid of 21 tiles (canvas thumbnails from the helper, white glyph on dark stone), label "Nivel N". Selectable if `level <= highestUnlocked`; frontier tile (== highestUnlocked) highlighted gold; locked dimmed and disabled. Shows coins and lifetime score. Title "Elige un nivel".
  - Choosing a level → `newGame(Date.now() >>> 0, level, carry from progress)`, camera reset to whole board.
  - `useGame`: load progress on mount (`loadProgress`), no board load/save. On `levelComplete` → `progress = unlockAfter(progress, level)` + save. On coin change / skill purchase → save. On leaving a level ("Niveles"), level complete, and `pagehide` → add the level's unsaved score delta to `lifetimeScore` and save (avoid double counting: track the score already credited).
  - HUD: "Niveles" button (disabled while ceremony locked). Golden panel: "Siguiente nivel", "Seguir rompiendo", "Niveles". Closing screen button → "Niveles" (back to selector).
- [ ] **Step 4: Verify** `pnpm test && pnpm typecheck && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Manual browser check** (controller, headless Chrome on :5173 with isolated storage): selector on open; level 0 only unlocked on a fresh profile; play → rig golden break → level 1 unlocked and persisted across reload; reload starts at selector (no board resume); "Niveles" mid-level keeps coins; replay level 0 keeps highestUnlocked.
- [ ] **Step 6: Commit** `feat(ui): level selector and fresh game per visit`.

### Task 6: Close out
- [ ] Per branch: whole-branch review, push, PR (`update/hit-rules` → develop; `feature/level-select` → base `update/hit-rules`). No merge without user confirmation.
