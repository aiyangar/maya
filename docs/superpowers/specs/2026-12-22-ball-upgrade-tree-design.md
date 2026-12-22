# Ball Upgrade Tree (node-graph skill tree) — Design

Status: approved by user 2026-12-22
Builds on: `2026-12-22-skill-tree-design.md` (supersedes its red-only Fuerza/Velocidad and its card-list tree screen)

## Intent
A skill tree that reads like a map (reference: node grid with connecting lines and a side detail panel), split into two trunks, and per-ball Speed/Strength upgrades for all three ball types.

## Trunks and nodes
```
 GENERAL            BOLITAS
                    V4            V4             V4
 [Recoger]          V3            V3             V3
     │              V2            V2             V2
 [Acelerar]         V1            V1             V1
                    │             │              │
                 (Básica)──────(Penetrante)───(Explosiva)
                    │             │              │
                    F1            F1             F1
                    F2            F2             F2
                    F3            F3             F3
                    F4            F4             F4
```
- **General:** Recoger (3) → Acelerar tiempo (8; requires Recoger).
- **Bolitas:** Básica is the always-owned root. Penetrante (10) requires Básica; Explosiva (15) requires Penetrante. Each ball has a Velocidad chain V1→V4 above and a Fuerza chain F1→F4 below; a level requires the previous level and the ball itself.

## Effects (user-approved: level 4 is the cap, ×4, even steps)
Multiplier at level n (0..4) = `1 + 0.75·n` → 1, 1.75, 2.5, 3.25, 4.
| Ball | Velocidad n | Fuerza n |
|---|---|---|
| Básica | speed × mult | damage per hit = 1 × mult colours |
| Penetrante | speed × mult | strength = 2 + 0.75·n (2 → 5) |
| Explosiva | speed × mult | damage per affected cell = 1 × mult colours |

**Fractional damage (builder call):** damage and strength are tracked in **quarter units**. Each colour stage of a cell costs 4 quarters; a cell keeps leftover quarters (partial damage) between hits. A 1.75 hit (7 quarters) on a fresh revealed cell drops 1 colour and leaves 3 quarters, so the next such hit drops 2. Reveal-first still applies: the first hit on a hidden cell only reveals and deals no damage. Piercing spends quarters: it applies min(strength, quarters needed to break the cell) to a revealed colour cell, passes through if the cell broke and strength remains, otherwise bounces and recharges. Revealed silver/golden cost 4 quarters (one stage).

## Costs (user-approved)
- Básica V1–V4 and F1–F4: 5, 10, 20, 40.
- Penetrante and Explosiva V1–V4 and F1–F4: 8, 15, 30, 60.
- Penetrante 10, Explosiva 15, Recoger 3, Acelerar 8.

## Tree screen
- Two trunks side by side (General left, Bolitas right) drawn as square icon nodes joined by lines; ball nodes use the ball colour; ↑ marks Velocidad, ✦ marks Fuerza.
- Node states: owned (gold border), buyable now (light border), locked (dimmed) until its prerequisite is owned.
- Selecting a node opens a right-side panel: name, description of the next level's effect, level `[n/4]` (or Comprada), cost and **Comprar** (disabled if unaffordable or locked).
- Keeps the game's calm dark style (not pixel art). Opened from selector and HUD as today; pauses the game in play.

## Persistence
`maya.progress` v3: `skills = { collect, timeBoost, piercing, explosive, speed: { red, piercing, explosive }, strength: { red, piercing, explosive } }` with levels 0..4. Migration from v2: `redSpeed`/`redStrength` multiplier m (1..4) → level m−1 (purchases kept); other ball tracks 0.

## Approaches
- **Catalogue nodes with `requires` + graph layout data (chosen):** one catalogue describes nodes, levels, costs and prerequisites; the tree screen renders positions from layout data. New skills = new nodes.
- Hand-placed JSX per node: quick, but every new skill means editing layout code.

## Non-goals
Explosion radius upgrades; pixel-art restyle; new general skills.
