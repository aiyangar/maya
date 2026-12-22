# Maya Pixel Breaker MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-playable, relaxing Breakout-like game: 21 levels (0–20) on a fogged 100×100 board, find the hidden Golden Pixel, balls never stop, Lydian music, Collect skill, autosave.

**Architecture:** Pure, deterministic TypeScript core (board, rules, generation, physics, game state) with no DOM, driven by a fixed-timestep loop. Canvas 2D renders the board through a camera; Web Audio synthesizes notes from core events; React + Tailwind only for HUD/menus. All tunables in one config module.

**Tech Stack:** Vite, TypeScript (strict), React, Tailwind CSS v4 (`@tailwindcss/vite`), Vitest, pnpm, Canvas 2D, Web Audio.

**Spec:** `docs/superpowers/specs/2026-12-22-maya-pixel-breaker-design.md`

## Global Constraints

- Board 100×100; numeral inside centred 80×80 box (cells 10..89 inclusive on both axes).
- Colours n = 1..7 (red, orange, yellow, green, blue, indigo, violet); colour n takes 2n−1 hits then drops to n−1; red breaks on its hit.
- Colour weights: `weight(n) = exp(-k(t)*(n-1))`, `k(t) = lerp(1.2, -0.4, t)`, `t = L/20`.
- Golden: exactly 1, placed after the mine, outside crater, 1 hit, completes level, play may continue.
- Silver: 0.5% of non-white cells, 1 hit, +1 coin, revealed when a cell within Euclidean radius 10 is destroyed.
- Mine: exactly 9 breakable cells destroyed; white cells in the 3×3 are revealed and replaced by random nearest breakable cells.
- Fibonacci ball thresholds on ball-destroyed cells: 1, 2, 3, 5, 8, 13, … ; mine cells score but don't count. Start each level with 1 ball in tray.
- Score +1 per destroyed cell. Collect skill: cost 3 coins, 30 s cooldown (simulation time).
- Audio C Lydian, red→violet = C4 D4 E4 F#4 G4 A4 B4.
- After level 20 is completed and the player continues → closing screen.
- No backend. Code, identifiers, commit messages in English. No code comments except one-line "why" comments.
- Git: never commit to `main`/`develop`; all work on `feature/maya-mvp`.

## Review Focus

1. Tab hidden then refocused → one huge `dt`; game must clamp it (max 0.25 s) instead of simulating seconds in one frame (test in Task 7).
2. Mine placed on an edge or corner cell → still exactly 9 breakable cells destroyed (test in Task 4).
3. 20+ balls hitting at once → audio stays pleasant: voices capped, identical notes rate-limited (test in Task 9).
4. Corrupt or older-version save in `localStorage` → start a new game, never crash (test in Task 8).
5. Ball launched at an exact axis angle (0°, 90°) into a white-walled corridor → must not loop forever (anti-lock test in Task 6).

---

### Task 0: Repository and scaffold

**Files:**
- Create: Vite React-TS scaffold at repo root (`package.json`, `index.html`, `vite.config.ts`, `tsconfig*.json`, `src/main.tsx`, `src/App.tsx`, `src/index.css`), `.gitignore`
- Create: `src/core/config.ts`, `src/core/rng.ts`
- Test: `tests/core/rng.test.ts`

**Interfaces:**
- Produces: `CONFIG` (readonly object), `type Rng = { state: number }`, `createRng(seed: number): Rng`, `nextFloat(rng: Rng): number` (0 ≤ x < 1, mutates `rng.state`), `nextInt(rng: Rng, maxExclusive: number): number`.

- [x] **Step 1: Git setup.** `git init -b main`; set local identity `user.name aiyangar`, `user.email ing.gustavo.cardenas@gmail.com`. The initial commit on `main` (only `.gitignore` + `docs/`) needs the user's explicit authorization — ask before running it. Then `git checkout -b develop` and `git checkout -b feature/maya-mvp`.
- [x] **Step 2: Scaffold** with `pnpm create vite@latest tmp-scaffold --template react-ts`, move its contents to the repo root, delete `tmp-scaffold`. Add `tailwindcss @tailwindcss/vite` and `vitest` dev deps; register the Tailwind plugin in `vite.config.ts`; `src/index.css` = `@import "tailwindcss";`. Ensure `"strict": true`. Scripts: `"test": "vitest run"`, `"typecheck": "tsc -b --noEmit"`.
- [x] **Step 3: `src/core/config.ts`** with: `BOARD_SIZE = 100`, `GLYPH_BOX = { min: 10, max: 89 }`, `COLOR_K_START = 1.2`, `COLOR_K_END = -0.4`, `MAX_LEVEL = 20`, `SILVER_RATE = 0.005`, `SILVER_REVEAL_RADIUS = 10`, `BALL_SPEED = 20` (cells/s), `BALL_DAMAGE = 1`, `PHYSICS_DT = 1/120`, `MAX_FRAME_DT = 0.25`, `ANTILOCK_BOUNCES = 64`, `ANTILOCK_MAX_RAD = 0.14`, `COLLECT_COST = 3`, `COLLECT_COOLDOWN_S = 30`, `MAX_VOICES = 12`, `SAME_NOTE_MIN_INTERVAL_S = 0.04`, `SAVE_VERSION = 1`.
- [x] **Step 4: Write failing tests** `tests/core/rng.test.ts`: same seed → identical 100-value sequence; `nextFloat` always in [0,1); `nextInt(rng, 7)` over 7000 draws hits every value 0..6; copying `{...rng}` and continuing both yields identical sequences (serializable state).
- [x] **Step 5: Run** `pnpm test` → FAIL (module missing).
- [x] **Step 6: Implement `src/core/rng.ts`** using mulberry32 over `rng.state` (uint32).
- [x] **Step 7: Verify** `pnpm test && pnpm typecheck && pnpm build` → all pass.
- [x] **Step 8: Commit** `chore: scaffold Vite React TS app with seeded RNG and config` (on `feature/maya-mvp`; the spec and this plan go in this commit if not already on `main`).

### Task 1: Board model and hit rules

**Files:**
- Create: `src/core/types.ts`, `src/core/board.ts`
- Test: `tests/core/board.test.ts`

**Interfaces:**
- Produces in `types.ts`:
  - `const enum Cell { Empty = 0, Red = 1, /* … */ Violet = 7, White = 8, Silver = 9, Golden = 10 }`
  - `type Board = { size: number; kind: Uint8Array; hits: Uint8Array; revealed: Uint8Array }` (index `y*size+x`; `hits` = hits taken on current colour)
  - `type HitOutcome = 'hit' | 'drop' | 'break' | 'golden' | 'silver' | 'white'`
  - `type HitResult = { outcome: HitOutcome; colourBefore: number; firstReveal: boolean }`
- Produces in `board.ts`: `createBoard(size: number): Board`, `idx(board, x, y): number`, `inBounds(board, x, y): boolean`, `isOpen(board, x, y): boolean` (kind Empty), `hitsToDrop(colour: number): number` (=2n−1), `applyHit(board, x, y, damage: number): HitResult`, `destroyCell(board, x, y): void`, `revealSilverNear(board, x, y, radius: number): number[]` (returns indices newly revealed).

- [x] **Step 1: Failing tests:**
  - `hitsToDrop(1..7)` = `[1,3,5,7,9,11,13]`.
  - Violet cell: exactly 49 `applyHit(...,1)` calls until kind is Empty; the last outcome is `'break'` and exactly 6 outcomes are `'drop'`.
  - Green cell: after 7 hits kind becomes Yellow and `hits` resets to 0.
  - First hit sets `revealed=1` and `firstReveal=true`; second hit `firstReveal=false`.
  - White: outcome `'white'`, kind unchanged after 1000 hits, revealed.
  - Golden and Silver: one hit → outcome `'golden'` / `'silver'`, cell Empty.
  - Damage 3 on an orange cell (3 hits) → one call drops it to Red.
  - `revealSilverNear`: silver at distance 10 revealed, at distance 10.05 (e.g. dx=10, dy=1) not; already-revealed silver not returned again.
- [x] **Step 2: Run** `pnpm test tests/core/board.test.ts` → FAIL.
- [x] **Step 3: Implement** `board.ts`. Excess damage beyond a drop does not carry over to the next colour (keeps n² total at damage 1; simplest rule for higher damage).
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(core): board model with colour drop hit rules`.

### Task 2: Maya numeral glyphs

**Files:**
- Create: `src/core/numerals.ts`
- Test: `tests/core/numerals.test.ts`

**Interfaces:**
- Produces: `numeralMask(level: number, size: number): Uint8Array` (1 = white), `mayaDigits(n: number): number[]` (vigesimal, most significant first: `mayaDigits(20) = [1, 0]`).

- [x] **Step 1: Failing tests:**
  - `mayaDigits(0)=[0]`, `(7)=[7]`, `(19)=[19]`, `(20)=[1,0]`.
  - For every level 0..20: mask non-empty; all white cells within `GLYPH_BOX`; glyph bounding box spans ≥ 60 cells on its longer axis (uses the 80% box).
  - Connected components (4-neighbour) of white cells: level 1 → 1, level 3 → 3, level 5 → 1, level 8 → 4 (3 dots + 1 bar), level 19 → 7 (4 dots + 3 bars), level 20 → 2 (dot + shell, assuming the shell is one component).
  - No enclosed pockets for every level: flood-fill non-white cells from the board border reaches every non-white cell.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement.** Layout per digit: bars stacked at bottom (full digit width, thickness ~10, gap ~5), dots in a row above (square ~10, evenly spaced). Level 20 splits the 80-high box into two stacked positions (dot on top, shell below). Shell = hand-authored pixel pattern (e.g. 16×10 string array) scaled with nearest-neighbour; draw it with an opening so it encloses nothing.
- [x] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): procedural Maya numeral glyphs`.

### Task 3: Level generation (colours, silver)

**Files:**
- Create: `src/core/level.ts`
- Test: `tests/core/level.test.ts`

**Interfaces:**
- Consumes: `createBoard`, `numeralMask`, `Rng`.
- Produces: `colourWeights(level: number): number[]` (length 7, sums to 1), `generateLevel(level: number, rng: Rng): Board` (white glyph, colours by weight, silver at `SILVER_RATE`, no golden, all `revealed = 0`).

- [x] **Step 1: Failing tests:**
  - Weights sum to 1 (±1e-9) for every level.
  - Level 0: weight[0] > weight[6]; level 20: weight[6] > weight[0].
  - Expected colour Σ n·w(n) strictly increases from level 0 to 20.
  - `generateLevel(7, rng)`: white cells equal `numeralMask(7)`; no Empty and no Golden cells; silver count within 0.5% ± 0.3% of non-white cells; nothing revealed.
  - Same seed → identical `kind` arrays.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(core): level generation with level-scaled colour distribution`.

### Task 4: Mine and golden placement

**Files:**
- Create: `src/core/mine.ts`
- Test: `tests/core/mine.test.ts`

**Interfaces:**
- Produces: `type MineResult = { destroyed: number[]; revealedWhite: number[]; silverDestroyed: number }`, `detonateMine(board: Board, x: number, y: number, rng: Rng): MineResult`, `placeGolden(board: Board, rng: Rng, exclude: ReadonlySet<number>): number` (returns index).

- [x] **Step 1: Failing tests:**
  - Mine on a plain area: `destroyed` = the 9 cells of the 3×3, all now Empty.
  - Mine centred on a corner (0,0) and on an edge (50,0): exactly 9 destroyed, all distinct, none white (in-bounds part of 3×3 plus nearest replacements).
  - Mine overlapping glyph white cells: those white cells appear in `revealedWhite`, stay White, `revealed=1`; still 9 destroyed, none white; replacements are among the nearest breakable cells (max Chebyshev distance of a replacement ≤ that of any unchosen breakable candidate).
  - `placeGolden`: exactly one Golden cell afterwards, on a formerly breakable non-silver cell, not in `exclude`; `exclude` = crater indices.
- [x] **Step 2: Run** → FAIL.
- [x] **Step 3: Implement.** Replacement search: candidates = breakable non-Empty cells not already chosen, grouped by Chebyshev distance ring from (x,y); fill from nearest ring, shuffling ties with `rng`. Mine destroys silver cells too and reports them in `silverDestroyed` (the game awards the coins — relaxing, not punishing). Golden is placed after, so the mine never hits it.
- [x] **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(core): mine detonation and golden pixel placement`.

### Task 5: Fibonacci rewards and score

**Files:**
- Create: `src/core/progress.ts`
- Test: `tests/core/progress.test.ts`

**Interfaces:**
- Produces: `type LevelStats = { score: number; ballDestroyed: number; nextThresholdIdx: number }`, `createLevelStats(): LevelStats`, `fibThreshold(i: number): number` (1,2,3,5,8,13,…), `recordDestroyed(stats: LevelStats, source: 'ball' | 'mine'): number` (returns balls earned by this call).

- [ ] **Step 1: Failing tests:** `fibThreshold(0..6)` = `[1,2,3,5,8,13,21]`; 13 ball-destroys earn 6 balls total, at the 1st,2nd,3rd,5th,8th,13th; 9 mine-destroys earn 0 balls but add 9 to score; 6765 ball-destroys earn 19 balls.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): fibonacci ball rewards and scoring`.

### Task 6: Ball physics

**Files:**
- Create: `src/physics/ball.ts`, `src/physics/step.ts`
- Test: `tests/physics/step.test.ts`

**Interfaces:**
- Consumes: `Board`, `applyHit`, `Rng`, `CONFIG`.
- Produces:
  - `type BallKind = 'standard'`; `type Ball = { id: number; kind: BallKind; x: number; y: number; vx: number; vy: number; idleBounces: number }` (position in cell units, plain data).
  - `type Collision = { ballId: number; cx: number; cy: number; result: HitResult }`.
  - `type BallBehavior = { damage(ball: Ball): number; onCollision?(ball: Ball, c: Collision, board: Board): void }`; `BEHAVIORS: Record<BallKind, BallBehavior>` — the extension point for future ball types.
  - `makeBall(id: number, cellX: number, cellY: number, angleRad: number, speed: number): Ball` (spawns at cell centre).
  - `stepBalls(balls: Ball[], board: Board, rng: Rng, dt: number): { collisions: Collision[]; edgeBounces: number }`.

- [ ] **Step 1: Failing tests:**
  - Empty board, ball at (50.5,50.5) angle 0: after 10 s of `PHYSICS_DT` steps, never leaves [0,100), speed magnitude stays `BALL_SPEED` (±1e-6), zero collisions, edgeBounces > 0.
  - Ball moving +x toward a Red cell 5 cells away: exactly one collision on that cell, outcome `'break'`, cell Empty, ball `vx` now negative.
  - Corner hit: ball moving diagonally into a cell entered through its corner → both `vx` and `vy` flip.
  - No tunnelling: speed 500 cells/s toward a 1-cell-thick Red wall → wall cell hit, ball never past it.
  - Anti-lock: horizontal corridor of White cells (y=49 and y=51 rows, x walls at 40 and 60), ball at angle 0 → after `ANTILOCK_BOUNCES+1` white bounces, `vy !== 0`; perturbation ≤ `ANTILOCK_MAX_RAD`.
  - Determinism: same seed and inputs → identical ball arrays after 1000 steps.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Ball is a point. Per call: move distance `speed*dt` along the velocity, traversing cells with Amanatides–Woo DDA; on entering a non-Empty cell: apply hit with `BEHAVIORS[kind].damage`, reflect the axis crossed (both on exact corner), stay at the boundary in the previous cell, stop this ball's movement for the step. Board edges reflect without a hit. `idleBounces` increments on edge/white bounces, resets on any breakable hit; when it reaches `ANTILOCK_BOUNCES`, rotate velocity by a random angle in ±[0.03, `ANTILOCK_MAX_RAD`] and reset.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(physics): grid ball physics with DDA traversal and anti-lock`.

### Task 7: Game state and orchestration

**Files:**
- Create: `src/core/game.ts`, `src/core/events.ts`
- Test: `tests/core/game.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1–6.
- Produces:
  - `type GameEvent = { type: 'hit' | 'drop' | 'break'; x: number; y: number; colour: number } | { type: 'white' | 'golden' | 'silver' | 'silverRevealed'; x: number; y: number } | { type: 'edge' } | { type: 'ballEarned' } | { type: 'levelComplete' } | { type: 'mine'; cells: number[] }`.
  - `type Phase = 'placingMine' | 'playing' | 'finished'`.
  - `type GameState = { level: number; phase: Phase; board: Board; balls: Ball[]; tray: number; nextBallId: number; stats: LevelStats; lifetimeScore: number; coins: number; skills: { collect: boolean }; collectReadyAt: number; time: number; accumulator: number; goldenFound: boolean; rng: Rng }`.
  - `newGame(seed: number): GameState` (level 0, `placingMine`), `placeMine(s, x, y): GameEvent[]` (detonate, place golden excluding crater, tray = 1, phase `playing`), `launchBall(s, x, y, angleRad): boolean` (false unless `playing`, tray > 0, cell open), `tick(s, dtSeconds): GameEvent[]` (clamps to `MAX_FRAME_DT`, fixed `PHYSICS_DT` substeps), `buySkill(s, 'collect'): boolean`, `collectBall(s, ballId): boolean`, `nextLevel(s): void` (level+1, fresh board, balls/tray reset, phase `placingMine`; from level 20 → phase `finished`).

- [ ] **Step 1: Failing tests:**
  - `launchBall` before mine, on a non-open cell, or with tray 0 → false; valid launch → true, tray decremented, ball added.
  - Breaking a cell with a ball emits `break`, adds score, and on Fibonacci thresholds emits `ballEarned` and increments `tray`.
  - Destroyed cell within 10 of a hidden silver → `silverRevealed` event.
  - Breaking silver → `coins + 1`; a mine that destroys a silver also awards its coin; breaking golden → `levelComplete` once, `goldenFound = true`, phase stays `playing` and balls keep moving.
  - `buySkill('collect')` with 2 coins → false; with 3 → true, coins 0. `collectBall` without skill → false; with skill → ball removed, tray + 1, `collectReadyAt = time + 30`; second collect at time + 29 → false; at + 30 → true.
  - `tick(s, 5)` advances `time` by exactly `MAX_FRAME_DT` (Review Focus 1).
  - `nextLevel` from level 20 → `finished`; from level 3 → level 4, `placingMine`, tray 0, balls empty, coins and skills kept, `lifetimeScore` includes level score.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): game state orchestration with events and collect skill`.

### Task 8: Persistence

**Files:**
- Create: `src/persistence/save.ts`
- Test: `tests/persistence/save.test.ts`

**Interfaces:**
- Produces: `serialize(s: GameState): string`, `deserialize(raw: string): GameState | null`, `saveGame(s, storage: Storage = localStorage): void`, `loadGame(storage: Storage = localStorage): GameState | null`. Typed arrays encoded as base64; payload includes `version: SAVE_VERSION`.

- [ ] **Step 1: Failing tests:** round-trip of a mid-level state (balls in flight, rng state, partial hits, revealed cells) is deep-equal and continuing `tick` on both yields identical events; garbage string, valid JSON of wrong shape, and `version: 0` → `null` (Review Focus 4); `loadGame` on empty in-memory `Storage` stub → `null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(persistence): versioned localStorage autosave`.

### Task 9: Audio

**Files:**
- Create: `src/audio/scale.ts`, `src/audio/voiceLimiter.ts`, `src/audio/synth.ts`
- Test: `tests/audio/scale.test.ts`, `tests/audio/voiceLimiter.test.ts`

**Interfaces:**
- Produces: `lydianFrequency(colour: number): number`; `class VoiceLimiter { constructor(maxVoices: number, minIntervalS: number); tryAcquire(noteKey: string, now: number, durationS: number): boolean }`; `createSynth(): { resume(): Promise<void>; play(e: GameEvent): void }` (consumes `GameEvent`).

- [ ] **Step 1: Failing tests:** frequencies for 1..7 = 261.63, 293.66, 329.63, 369.99, 392.00, 440.00, 493.88 (±0.01); limiter: 12 distinct notes at t=0 accepted, 13th rejected; same note twice within 0.04 s → second rejected, at 0.05 s accepted; voices free after their duration (Review Focus 3).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Synth: one `AudioContext`, master `DynamicsCompressorNode` → gain 0.5. `break`: triangle + soft sine octave, attack 5 ms, decay ~0.6 s. `hit`/`drop`: sine, gain ×0.35, decay ~0.15 s, lowpass 1.2 kHz. `white`: C3 sine, very soft, 0.1 s. `golden`: C4–E4–F#4–B4 stacked, slow 2 s decay. `silver`: high B5+F#6 chime. `edge`: silent. All routed through `VoiceLimiter` keyed by note name.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(audio): Lydian synth with voice limiting`.

### Task 10: Camera and board renderer

**Files:**
- Create: `src/render/camera.ts`, `src/render/renderer.ts`
- Test: `tests/render/camera.test.ts`

**Interfaces:**
- Produces:
  - `type Camera = { cx: number; cy: number; zoom: number; mode: 'auto' | 'manual' }` (zoom = screen px per cell).
  - `openBounds(board: Board): { minX: number; minY: number; maxX: number; maxY: number } | null`.
  - `fitBounds(b, viewW: number, viewH: number, marginCells: number): { cx: number; cy: number; zoom: number }`.
  - `followStep(cam: Camera, target, dt: number): Camera` (exponential ease, rate ~3/s; no-op when `manual`).
  - `zoomAt(cam, screenX, screenY, factor, viewW, viewH): Camera` (keeps the cell under the cursor fixed; sets `manual`; zoom clamped to [fit-whole-board, 60]).
  - `screenToCell(cam, sx, sy, viewW, viewH): { x: number; y: number }`.
  - `drawFrame(ctx: CanvasRenderingContext2D, s: GameState, cam: Camera, aim: { x: number; y: number; angle: number } | null, t: number): void`.

- [ ] **Step 1: Failing tests:** `openBounds` null on full board, 3×3 after mine; `fitBounds` of a 3×3 at (50,50) in 800×800 with margin 4 → centre (51.5±0.5), zoom = 800/11; `zoomAt` keeps `screenToCell` under cursor unchanged (±1e-6) and sets `manual`; `followStep` converges to target within 3 s of 1/60 steps.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Renderer: offscreen 100×100 canvas filled via `ImageData` (unrevealed = black `#000`, revealed colours = rainbow palette, white `#f5f5f0`, silver shimmer when revealed, golden glow), drawn scaled with `imageSmoothingEnabled = false`; balls as soft white circles radius 0.35 cell; aim line from launch cell while aiming; subtle grid only at zoom ≥ 12.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(render): camera with auto-follow and canvas board renderer`.

### Task 11: Game loop, input, HUD

**Files:**
- Create: `src/ui/GameCanvas.tsx`, `src/ui/Hud.tsx`, `src/ui/useGame.ts`, `src/ui/input.ts`
- Modify: `src/App.tsx`, `src/index.css`
- Test: `tests/ui/input.test.ts`

**Interfaces:**
- Consumes: Tasks 7–10.
- Produces: `classifyPointerDown(s: GameState, cell: {x,y}, armedCollect: boolean, ballAt: number | null): 'mine' | 'aim' | 'collect' | 'pan'`.

- [ ] **Step 1: Failing tests** for `classifyPointerDown`: `placingMine` → `'mine'`; `playing` + open cell + tray > 0 → `'aim'`; armed collect + ball under pointer → `'collect'`; otherwise `'pan'`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `input.ts`, then the UI:
  - `useGame`: loads save or `newGame(Date.now())`; `requestAnimationFrame` loop calls `tick`, forwards events to synth, autosaves every 5 s and on `visibilitychange`.
  - Pointer: mine → `placeMine` then camera zooms to crater (auto mode). Aim → drag sets angle from launch cell to pointer, release → `launchBall`. Pan → drag moves camera (manual). Wheel → `zoomAt`. Two-finger pinch → zoom.
  - Audio `resume()` on first pointer interaction.
  - HUD (Tailwind, minimal, dark, calm): level shown as "Nivel N", score, coins, ball tray count, Collect button (buy if not owned and affordable; otherwise arm; shows cooldown seconds), "Seguir cámara" button when manual, "Siguiente nivel" prompt after `levelComplete`, closing screen when `finished`. UI copy in Spanish.
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck && pnpm build` → PASS.
- [ ] **Step 5: Manual browser check** (`pnpm dev`): place mine, camera zooms and eases out; launch, balls break and sound; golden prompt; collect with cooldown; reload restores balls; zoom/pan; level 20 → closing screen (temporarily start a save at level 20 via devtools). List anything that could not be verified.
- [ ] **Step 6: Commit** `feat(ui): game loop, pointer input, camera control and HUD`.

### Task 12: Close out

- [ ] **Step 1:** `pnpm test && pnpm typecheck && pnpm build` → all pass; `git ls-files | grep -E '^\.env'` → empty.
- [ ] **Step 2:** Request whole-branch code review (superpowers:requesting-code-review).
- [ ] **Step 3:** Push `feature/maya-mvp` and open a PR to `develop` (after confirming GitHub account `aiyangar` and repo name with the user). No merge without explicit user confirmation.
