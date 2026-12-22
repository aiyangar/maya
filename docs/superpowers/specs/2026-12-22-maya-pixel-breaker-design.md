# Maya Pixel Breaker — Design

Status: draft, pending approval (builder check done)
Date: 2026-12-22
Working title: "Maya" (final name TBD)

## 1. Intent

A **relaxing, casual** Breakout-like web game. The player breaks pixels on a dark board looking for a hidden **Golden Pixel**. The theme is Maya culture; the first release uses only **Maya numerals** (one per level). Balls never stop: once launched they keep bouncing, breaking pixels and producing music. The player watches, listens, and decides where and when to launch new balls.

The feel to protect: calm exploration in the dark, a board that slowly reveals itself, and a soundscape that becomes a melody.

### Goals
- A playable 21-level loop (levels 0–20) in the browser.
- Satisfying, calm feedback: reveal, colour drops, breaks, music.
- Clean separation of rules/physics from rendering so mechanics are testable and future balls/skills/symbols can be added.

### Non-goals (for now)
- Other Maya symbols beyond numerals.
- Ball types other than the standard ball.
- The full skill tree (only the first skill, **Collect**, ships). Planned later: score/hit multipliers, incendiary ball (damages neighbouring cells), lightning ball, axis-locked balls (horizontal/vertical only), a ball attracted to the golden pixel when nearby.
- Backend, accounts, leaderboards, monetization.
- Native app stores (possible later via Capacitor).

### Anti-goals (failure even if it "works")
- Pressure: timers, lives, losing, punishing mechanics.
- Harsh or chaotic audio (many balls must still sound pleasant).
- A level so long or opaque that it feels like a chore.

## 2. Rules

### Board
- Each level is a **100×100** grid.
- The level's Maya numeral is drawn in the centre using an **80×80** bounding box, in **white** cells. White cells are **unbreakable**.
- Every non-white cell has a hidden type: one of 7 rainbow colours, **silver**, or **golden**.
- At level start every cell is rendered **black** (fog), **including the white numeral**. A cell reveals its real colour on its **first hit**; the numeral is discovered as balls bounce off it.

### Colours and hits
- Colours n = 1..7: red, orange, yellow, green, blue, indigo, violet.
- A cell of colour n takes **2n − 1 hits**, then drops to colour n − 1 (hit counter resets). A red cell that takes its hit disappears.
- Total hits to clear a colour-n cell = **n²** (violet = 49).
- The first hit on a fogged cell counts as a hit.

### Colour distribution per level
Higher levels skew toward higher colours, gradually. Proposed (tunable) formula, level L in 0..20, t = L / 20:

    weight(n) = exp(-k(t) * (n - 1)),  k(t) = lerp(1.2, -0.4, t)

Level 0 is mostly red; level 20 is skewed to violet. Constants live in one config file.

### Golden Pixel
- Exactly **one** per level, placed at random among non-white cells **after the mine is placed, outside the mine's crater**.
- Hidden (fogged like the rest), breaks on **one hit**.
- Breaking it **completes the level**: a discreet "Next level" prompt appears; the player may ignore it and keep breaking until the board is clear.

### Silver Pixels
- ~**0.5%** of non-white cells (tunable). Break on one hit, award **1 coin**.
- Hidden until **activated**: when any cell within a radius of **10 cells** (Euclidean, tunable) is destroyed, the silver pixel reveals itself, shining. It can also be revealed by being hit directly.
- Coins buy skills.

### Mine (first move)
- At level start the whole board is visible (black). The player picks a cell.
- The mine breaks a **3×3** area regardless of colour.
- Any of the 9 cells that are white (hidden to the player) are revealed and replaced by **randomly chosen** non-white cells among the nearest available ones (ties broken randomly), so exactly 9 breakable cells are destroyed.

### Balls
- Standard ball only. Fixed speed (config, e.g. ~20 cells/s; future skill upgrades it). Damage per collision = 1 (future skill upgrades it).
- **Launch**: the player clicks/taps any **open (empty) cell**, then aims; release fires at that angle.
- Balls **never stop**. They reflect off cells and off the board edge.
- Every collision with a cell = 1 hit on that cell. Board-edge bounces are not hits.
- Balls do not collide with each other.
- Anti-lock: if a ball's trajectory becomes periodic without hitting a breakable cell (e.g. trapped between white cells), apply a small random angle perturbation on the next bounce.

### Earning balls (Fibonacci)
- The player starts each level with **1 ball** (after the mine).
- A new ball is earned whenever the count of **ball-destroyed pixels** in the level reaches the next Fibonacci number: 1, 2, 3, 5, 8, 13, … (the leading 1 counted once; ≈19 balls on a full level). *Builder call:* mine-destroyed cells count for score but not toward Fibonacci, so the opening stays "one ball".
- "Destroyed" means the cell disappeared, not a colour drop.
- Unlaunched balls wait in a tray; ball count resets each level.

### Score
- +1 point per destroyed pixel (golden and silver included). Score is per level plus a lifetime total.

### Skill: Collect (first unlockable)
- Bought with coins (cost in config, e.g. 3 coins).
- Click/tap a moving ball to remove it from the board and return it to the tray, so it can be relaunched from any open cell.
- **30 s cooldown**.

### No fail state
- When the tray is empty the player just watches and listens.

### Level length
- No target duration: a level lasts what it lasts. Pace is meant to improve over time through the skill tree, not through constant tuning.

### End of game
- After completing level 20 the game ends with a closing screen. No replay/loop for now.

## 3. Camera
- Level start: full board visible to choose the mine spot.
- After the mine: camera zooms in tight on the crater, then **automatically zooms out** as the open area grows, keeping the opened region's bounding box framed with margin, smoothly eased.
- Manual control: mouse wheel zoom (anchored at cursor), drag to pan, pinch/drag on touch. Any manual input switches the camera to **manual mode**; a "follow" button returns to auto.

## 4. Audio
- Generated with **Web Audio** (no samples).
- Scale: **C Lydian** — C D E F# G A B — one degree per colour (red = C … violet = B).
- **Break** (cell disappears): full, bright note of that colour's degree.
- **Hit without break** (incl. colour drop): softer, muted/short version of the same degree.
- Golden: a distinct chord (e.g. Lydian triad stack). Silver: a light chime.
- Board-edge bounce: very soft tick or silence.
- **Voice limiting**: cap concurrent voices and rate-limit identical notes so 20+ balls stay pleasant; master compressor/limiter.

## 5. Visuals
- Fogged cells black; revealed cells in rainbow colours; white numeral; golden/silver with a subtle shimmer once revealed.
- Maya numerals: dots (1), bars (5), shell (0). Level 20 = two vertical positions: one dot (20s place) above a shell (units place). Glyphs are generated programmatically from dot/bar primitives into the 80×80 box; the shell is a hand-authored pixel pattern scaled to fit.
- *Builder call:* glyphs must not enclose fully closed pockets of non-white cells (the shell is drawn open). Level generation asserts every non-white cell is connected to the rest, so the golden pixel is always reachable.

## 6. Persistence
- `localStorage`: current level, coins, unlocked skills, lifetime score, and an autosave of the current level state (board is ~10 KB) so closing the tab doesn't lose progress.
- *Builder call:* the autosave includes balls in flight (position, velocity) and the RNG state, so reloading restores the exact scene and is not a free Collect. Physics state must therefore be plain serializable data.

## 7. Approaches considered
- **A) Vite + TypeScript + plain Canvas 2D + React/Tailwind for HUD — chosen.** 100×100 is tiny; custom grid physics are needed anyway; fits the user's default stack; logic stays pure and testable.
- B) Phaser/PixiJS: scenes/camera for free, but its physics doesn't fit cell collisions and it adds weight and conventions.
- C) Godot: best for native stores, but leaves the web stack and makes web delivery heavier.

## 8. Technical shape
- **Stack**: Vite, TypeScript (strict), React + Tailwind (HUD/menus only), Canvas 2D (board), Web Audio, Vitest, pnpm, deploy on Vercel. No backend.
- **Modules**:
  - `core/` — pure, deterministic: board model (typed arrays), level generation (seeded RNG), numeral glyphs, hit/colour rules, Fibonacci rewards, mine, scoring, skills. No DOM.
  - `physics/` — fixed-timestep ball simulation with swept grid traversal (no tunnelling), reflection, anti-lock.
  - `render/` — Canvas renderer + camera (auto/manual).
  - `audio/` — Lydian synth, voice limiter.
  - `ui/` — React HUD: score, coins, ball tray, Collect button + cooldown, next-level prompt, skill unlock.
  - `persistence/` — localStorage save/load.
- Extensibility: ball behaviour (movement + on-collision effect) and skills go through small interfaces so future ball types and multipliers plug in without touching the core loop. Only the standard ball and Collect are implemented now.
- Core emits events (`hit`, `drop`, `break`, `golden`, `silver`, `ballEarned`) consumed by audio/render/UI.

## 9. Left to the builder
- Exact tuning constants (ball speed, silver rate, Collect cost, distribution curve, camera easing) — all in a single config module.
- Shell glyph pixel art.
- Visual polish details within the calm aesthetic.
