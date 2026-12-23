# Lightning Ball (Bolita Rayo) — Design

Status: approved by user 2026-12-22
Builds on: ball-upgrade-tree, rook-ball, seer-ball designs

## Rules
- Base speed ×0.5; Velocidad track 4 levels: ×0.875, ×1.25, ×1.625, ×2 (cap ×2).
- **Fuerza 0:** its own contacts only reveal (hidden → revealed; revealed cells take no damage). Bounces like the basic ball; normal anti-lock.
- **Frontier:** the ball is "near the frontier" when some non-Empty, non-White cell lies within 10 cells (Euclidean, cell centres) of the ball position.
- **Trigger:** while near the frontier, every 0.25 s of game time the ball rolls 1 in 10 (seeded rng → deterministic, prediction-safe). On success it fires **N bolts at once**, N = bolt cap (4; 5 and 6 with upgrades).
- **Bolts:** each bolt targets a distinct non-Empty, non-White cell — the nearest ones to the ball within 10 cells (ties by row-major). Instant: one hit per target with bolt damage **4 / 7 / 10 quarters** (bolt power level 0/1/2). **Reveal-first applies:** a hidden target is only revealed. A **golden** target is never broken by a bolt (revealed if hidden, otherwise skipped). Silver pays its coin; breaks score and count toward Fibonacci like any hit.
- Visual: electric-yellow ball (#ffe14d); each bolt a white-blue zigzag from ball to target (~0.2 s); soft crackle sound (rate-limited, minor class).

## Tree, costs
- Sixth ball after Vidente: … — Vidente — **Rayo** (requires Vidente), cost **30**.
- Upward track **Velocidad** V1–V4 (8/15/30/60).
- Downward track **Rayos** R1–R4 (8/15/30/60): R1 = bolt power 1 (×1.75), R2 = bolt power 2 (×2.5), R3 = 5 bolts, R4 = 6 bolts.

## Persistence
- v3 gains `skills.lightning`, `speed.lightning`, `bolts.lightning` (0..4); missing → false/0.

## Approaches
- Bolts resolved inside the physics step as extra collisions from a per-ball timer (chosen): deterministic, prediction sees them (but they never break the golden), scoring/events reuse the collision path.
- UI-side random bolts: non-deterministic, breaks prediction/replay.
