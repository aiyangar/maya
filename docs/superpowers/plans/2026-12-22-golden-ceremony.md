# Golden Pixel Ceremony Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Golden pixel takes two hits (reveal, then break); its break is predicted and staged as a slow-motion, zoomed ceremony with a C Lydian arpeggio.

**Architecture:** Core gains a `goldenRevealed` outcome and a pure `predictGoldenImpact` that simulates a cloned state forward with the existing deterministic physics. A pure ceremony state machine (UI layer) maps real time → time scale, camera override and ducking; `useGame` feeds `tick(s, dt * timeScale)`. Audio adds arpeggio, reveal shimmer and a duck bus; the renderer adds golden halo, burst, edge arrow and accumulator-extrapolated balls.

**Tech Stack:** existing — TypeScript strict, React, Canvas 2D, Web Audio, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-golden-ceremony-design.md` (parent: `docs/superpowers/specs/2026-12-22-maya-pixel-breaker-design.md`)

## Global Constraints

- Golden: 2 hits — first reveals (`goldenRevealed`), second breaks (`golden` + `levelComplete` once).
- Prediction horizon: 0.5 s of game time = `CONFIG.CEREMONY_LOOKAHEAD_STEPS = 60` physics steps.
- Slow time scale `CONFIG.CEREMONY_SLOW_SCALE = 0.2`; ease-in 0.3 s real; hold after impact 1.5 s real; ease-out 0.8 s real.
- Ceremony camera: ~9 cells across the smaller viewport side, centred on the golden cell centre.
- Arpeggio: C4 E4 F#4 G4 B4 C5, stagger 0.12 s.
- Input locked during the ceremony; the level-complete panel shows only after it ends.
- Ceremony state is UI-only, never persisted. Physics outcome must be identical with or without slow motion.
- Branch `feature/golden-ceremony`. English code/commits, Spanish UI copy, no comments except one-line "why".

## Review Focus

1. A ball breaks the golden while prediction missed it (e.g. golden revealed and broken within one frame) → fallback ceremony runs, panel still appears (test in Task 3).
2. Two balls predicted to hit the golden → only one ceremony; second impact (cell already Empty) is harmless (test in Task 2).
3. Player was in manual camera before the ceremony → view restored to the same cx/cy/zoom afterwards (test in Task 3).
4. Slow motion makes balls stutter (physics steps less often than frames) → balls drawn extrapolated by the accumulator (Task 5 manual check).
5. Tab hidden mid-ceremony → huge real dt must not skip/glitch phases badly: ceremony clamps its own dt to 0.1 s (test in Task 3).

---

### Task 1: Two-hit golden in the core

**Files:** Modify `src/core/types.ts`, `src/core/board.ts`, `src/core/events.ts`, `src/core/game.ts`, `src/core/config.ts`. Test: `tests/core/board.test.ts`, `tests/core/game.test.ts`.

**Interfaces:**
- `HitOutcome` adds `'goldenRevealed'`.
- `GameEvent` adds `{ type: 'goldenRevealed'; x: number; y: number }`.
- `CONFIG` adds `CEREMONY_LOOKAHEAD_STEPS: 60`, `CEREMONY_SLOW_SCALE: 0.2`, `CEREMONY_EASE_IN_S: 0.3`, `CEREMONY_HOLD_S: 1.5`, `CEREMONY_EASE_OUT_S: 0.8`, `CEREMONY_CELLS_ACROSS: 9`, `CEREMONY_DUCK_GAIN: 0.3`.

- [x] **Step 1: Failing tests:** unrevealed golden + hit → outcome `'goldenRevealed'`, kind stays Golden, revealed 1; second hit → `'golden'`, cell Empty. In `game.test.ts`: the existing golden test now needs two ball hits; first emits `goldenRevealed` (no score, no levelComplete), second emits `golden` + `levelComplete`, score +1.
- [x] **Step 2: Run** `pnpm test` → the new expectations FAIL.
- [x] **Step 3: Implement.** In `applyHit`, Golden with `revealed` 0 before the hit → reveal only. `physicsStep` maps `goldenRevealed` to its event and `continue`s (no destroy bookkeeping). Synth `plan()` must stay exhaustive: return `null` for `goldenRevealed` for now (Task 4 adds sound).
- [x] **Step 4: Run** `pnpm test && pnpm typecheck` → PASS.
- [x] **Step 5: Commit** `feat(core): golden pixel takes a reveal hit before breaking`.

### Task 2: Impact prediction

**Files:** Create `src/core/predict.ts`. Test: `tests/core/predict.test.ts`.

**Interfaces:**
- Consumes `GameState`, `stepBalls`, `Cell`, `CONFIG`.
- Produces `type GoldenImpact = { ballId: number; x: number; y: number; stepsAhead: number }`, `findRevealedGolden(board: Board): { x: number; y: number } | null`, `predictGoldenImpact(s: GameState, maxSteps: number): GoldenImpact | null` — clones board arrays, balls (object copies) and rng, steps `PHYSICS_DT` up to `maxSteps`, returns the first collision whose outcome is `'golden'`; never mutates `s`.

- [x] **Step 1: Failing tests:**
  - Revealed golden 5 cells right of a ball moving +x: returns that ball id, the golden cell, `stepsAhead` within ±1 of the step at which real `tick`-driven play emits `golden` (run a copy with `tick` in `PHYSICS_DT` slices and count).
  - Unrevealed golden in the same geometry → null (the hit would only reveal).
  - Ball moving away / beyond horizon → null.
  - `s` deep-equal before and after (no mutation, incl. rng state).
  - Two balls heading to the golden → returns the earlier one; after the real break, the later ball's arrival hits an Empty cell without errors (run `tick` past both arrivals).
  - `findRevealedGolden`: null when unrevealed or none, coords when revealed.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(core): predict golden impact by simulating a cloned state`.

### Task 3: Ceremony state machine

**Files:** Create `src/ui/ceremony.ts`. Test: `tests/ui/ceremony.test.ts`.

**Interfaces:**
- Produces:
  - `type CeremonyPhase = 'idle' | 'approach' | 'impact' | 'return'`
  - `type Ceremony = { phase: CeremonyPhase; elapsed: number; target: { x: number; y: number } | null; savedCamera: Camera | null }`
  - `createCeremony(): Ceremony`
  - `startCeremony(c: Ceremony, target: { x: number; y: number }, camera: Camera): Ceremony` (idle only; saves camera)
  - `onGoldenBroken(c: Ceremony, target: { x: number; y: number }, camera: Camera): Ceremony` (approach → impact; idle → impact as fallback, saving camera)
  - `stepCeremony(c: Ceremony, dtReal: number): Ceremony` (clamps dtReal to 0.1; impact → return after `CEREMONY_HOLD_S`; return → idle after `CEREMONY_EASE_OUT_S`; approach stays until `onGoldenBroken`)
  - `timeScale(c: Ceremony): number` — idle 1; approach eases 1 → SLOW over EASE_IN (smoothstep); impact SLOW; return eases SLOW → 1 over EASE_OUT.
  - `cameraOverride(c: Ceremony, viewW: number, viewH: number): CameraTarget | null` — approach/impact: centre `(x+0.5, y+0.5)`, zoom `min(viewW, viewH) / CEREMONY_CELLS_ACROSS`; else null.
  - `isLocked(c: Ceremony): boolean` (phase ≠ idle), `duckGain(c: Ceremony): number` (approach/impact `CEREMONY_DUCK_GAIN`, return eases back to 1, idle 1), `justEnded(prev: Ceremony, next: Ceremony): boolean` (return → idle).
- [x] **Step 1: Failing tests:** full timeline (start → approach scale reaches 0.2 by 0.3 s → broken → impact holds 1.5 s → return → idle with scale back to 1 at 0.8 s; `justEnded` true exactly once); fallback (`onGoldenBroken` from idle → impact); `startCeremony` ignored when not idle; dtReal 5 s clamps (one step advances ≤ 0.1 s); savedCamera preserved for manual camera (Review Focus 3); cameraOverride zoom for 900×600 = 600/9.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** (pure, no DOM). **Step 4: Run** → PASS.
- [x] **Step 5: Commit** `feat(ui): golden ceremony state machine`.

### Task 4: Ceremony audio

**Files:** Modify `src/audio/synth.ts`. Test: `tests/audio/arpeggio.test.ts` (pure helper).

**Interfaces:**
- Produces `arpeggioSchedule(): { freq: number; offset: number }[]` (C4 E4 F#4 G4 B4 C5, offsets 0, 0.12, …) exported from `src/audio/scale.ts`; synth gains `setDuck(gain: number): void`.
- [ ] **Step 1: Failing test:** `arpeggioSchedule()` frequencies equal `lydianFrequency(1)`, `(3)`, `(4)`, `(5)`, `(7)`, and 523.25 (±0.01), offsets 0..0.6 step 0.12.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement:** `golden` plays the arpeggio (triangle+sine, peak ≤ 0.12 each, decay ~2.5 s, priority) replacing the old chord; `goldenRevealed` plays a soft shimmer (F#5+B5+C6 sines, peak ≤ 0.04, decay 1.2 s, priority). Route priority voices to the compressor directly and other voices through a `duckBus` gain; `setDuck(g)` ramps `duckBus.gain` to g over 0.2 s (no-op before resume).
- [ ] **Step 4: Run** `pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(audio): Lydian arpeggio for golden break, reveal shimmer, ducking`.

### Task 5: Ceremony visuals

**Files:** Modify `src/render/renderer.ts`. Test: `tests/render/indicator.test.ts` (pure helper).

**Interfaces:**
- `drawFrame(ctx, s, cam, aim, t, fx?: { burst: { x: number; y: number; age: number } | null })`.
- Produces pure `edgeIndicator(target: {x: number; y: number}, cam: Camera, viewW: number, viewH: number, margin: number): { x: number; y: number; angle: number } | null` (screen point clamped to the inset rectangle when the target cell centre is off-screen; null when visible).
- [ ] **Step 1: Failing tests** for `edgeIndicator`: on-screen → null; target far right → x = viewW − margin, angle ≈ 0; far up-left → clamped to corner region, angle ≈ −3π/4 (±0.1).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement:** revealed golden halo (radial gradient, radius pulsing 1.2–2 cells with t, additive `lighter` composite); burst when `fx.burst` (expanding golden ring + 12 radial sparks over 1.5 s age, fading); edge arrow (small golden chevron) via `edgeIndicator` with margin 24 px × DPR-agnostic; balls drawn at `x + vx * s.accumulator`, `y + vy * s.accumulator`.
- [ ] **Step 4: Run** → PASS. **Step 5: Commit** `feat(render): golden halo, burst, edge indicator and smooth slow motion`.

### Task 6: Integration

**Files:** Modify `src/ui/useGame.ts`, `src/ui/GameCanvas.tsx`, `src/ui/Hud.tsx` (only if needed).

**Interfaces:** consumes Tasks 1–5.
- [ ] **Step 1: Wire the frame loop:** keep a ceremony ref. Each frame: `const scale = timeScale(c)`; `events = tick(s, dt * scale)`; on `golden` event → `onGoldenBroken` with the cell + current camera, set burst `{x, y, age: 0}`; if idle and `findRevealedGolden` exists → `predictGoldenImpact(s, CEREMONY_LOOKAHEAD_STEPS)` → `startCeremony`. `stepCeremony(c, dt)`; `synth.setDuck(duckGain(c))`; camera: if `cameraOverride` → ease toward it with `followStep` at a faster rate (force mode auto for the step, keep a separate ref so manual mode isn't lost); when `justEnded` → restore `savedCamera` (if it was manual, snap back smoothly to its cx/cy/zoom then keep manual), then show the level-complete panel. `levelComplete` events no longer open the panel directly while a ceremony is active. Burst age advances by real dt; cleared after 1.6 s.
- [ ] **Step 2: Lock input:** GameCanvas ignores pointerdown/wheel/pinch while `isLocked`; HUD buttons that change the game (collect, next level) disabled while locked.
- [ ] **Step 3: Verify** `pnpm test && pnpm typecheck && pnpm lint && pnpm build` → PASS.
- [ ] **Step 4: Manual browser check** (controller, headless Chrome on the user's dev server port 5173): rig a save with a revealed golden next to a ball; observe slow motion, zoom, burst, arpeggio event, panel after ceremony, camera restore; rig an unrevealed golden to see reveal halo + edge arrow when off-screen.
- [ ] **Step 5: Commit** `feat(ui): stage the golden break as a slow-motion ceremony`.

### Task 7: Close out
- [ ] `pnpm test && pnpm typecheck && pnpm lint && pnpm build`; whole-branch review; push `feature/golden-ceremony`; PR with base `feature/maya-mvp` (stacked on #1). No merge without user confirmation.
