# Skill Tree — Design

Status: draft for user approval (builder check done)
Date: 2026-12-22
Builds on: pixel-breaker, golden-ceremony, hit-rules-and-level-select designs

## Intent
A growing skill tree bought with coins. The user will keep inventing skills, so adding one must be cheap. First batch: Collect (reworked), Time boost, red-ball Strength/Speed, Piercing ball, Explosive ball. Unlocks are paid once with coins; use afterwards is unlimited (cooldowns only).

## Goals / non-goals / anti-goals
- Goals: data-driven skill catalogue; ball types chosen at launch; mixed ball types on the field; ceremony still guaranteed.
- Non-goals: upgrades for piercing/explosive balls (later); refunds/respec; skills beyond this batch.
- Anti-goals: anything that breaks the relaxed feel (no penalties, no timers forcing play); physics changes that let balls tunnel or get stuck.

## Skills (user-approved costs)
| Branch | Skill | Cost | Effect |
|---|---|---|---|
| General | Recoger | 3 | Return one **random** flying ball to the hand. Use: select the skill, then **right-click** anywhere on the board (touch: tap the selected skill button again). Cooldown **10 s**. |
| General | Acelerar tiempo | 8 | For **6 s real**, game time runs **×10** (60 s of play in 6 s). Cooldown **60 s**. |
| Bolita roja | Fuerza ×2 / ×3 / ×4 | 5 / 10 / 20 | Red-ball hits drop n colours instead of 1 (levels bought in order). |
| Bolita roja | Velocidad ×2 / ×3 / ×4 | 5 / 10 / 20 | Red balls move n× faster (levels bought in order). |
| Penetrante | Bolita penetrante | 10 | Unlocks the piercing ball type. |
| Explosiva | Bolita explosiva | 15 | Unlocks the explosive ball type. |

Builder calls (marked, user may correct):
- Strength/Speed apply to **red balls only** (they sit in the red-ball branch).
- **Cooldowns are real-time seconds** (what the player perceives), not game time, so Time boost does not speed up its own or Collect's cooldown.
- A purchase requires the previous level of the same skill (×3 needs ×2).

## Ball types and launching
- The hand holds a **count** of balls with no type. Before dragging, the player picks a type in the HUD among unlocked ones (Roja always available); the choice sticks for later launches. Fibonacci rewards add to the count. Several types can be on the field at once.
- Visuals (builder call): red = current red ball; piercing = pale silver-blue with a short motion streak; explosive = warm orange core with a gentle pulse.

## Hit rules per type (all keep "first hit on a hidden cell only reveals")
- **Red:** bounces on every cell contact; damage = Strength level (drops that many colours; red breaks).
- **Piercing (strength 2):** hidden cell → reveal and bounce (revealing always costs a bounce). Revealed colour cell → drops min(strength, colour) colours, strength −= colours dropped; if the cell broke and strength > 0 the ball **passes through without bouncing**; if strength reaches 0 it **bounces** and strength resets to full. Revealed silver/golden count as colour 1. White → bounce. Any bounce (cells or board edge) restores full strength.
- **Explosive:** on contact, the hit cell and its 8 neighbours each receive one hit (damage 1; hidden ones are only revealed), then the ball bounces immediately. Neighbours that are empty or off-board are skipped; white neighbours are revealed only.
- Explosion hits are real hits for every cell type except the golden: a revealed silver neighbour pays its coin; a hidden golden neighbour is only revealed and a revealed golden neighbour is skipped — **the golden pixel only breaks on a direct hit** (user rule, 2026-12-22). Explosion damage happens inside the physics step and every affected cell is reported as a collision.
- **Scoring with multi-colour drops (builder call):** a hit that drops k colours scores Σ(colour+1) over each colour peeled, so upgrades never reduce score. Every destroyed cell (by any ball, including explosion neighbours) counts toward Fibonacci.

## Time boost and the ceremony
- Boost multiplies the dt fed to the fixed-step sim by 10 (frame dt clamp scales accordingly so low-fps devices still get ×10).
- Builder call — the ceremony wins over raw speed: while a revealed golden exists, game time advanced per frame is capped at half the prediction lookahead (0.25 s), so a golden break can never be skipped between predictions; on very slow devices the boost is then slightly below ×10.
- The ceremony must still happen: prediction keeps running during boost (lookahead 0.5 s game > max game time per frame). When a ceremony starts, the boost **ends immediately** (not resumed); its cooldown still applies from activation.

## Skill tree screen
- Opened from the level selector and from the in-game HUD ("Habilidades"). In-game it **pauses** the simulation.
- Shows the four branches as columns of cards: name, short description, cost, state (bloqueada / comprar / comprada / siguiente nivel). Buying deducts coins and saves progress immediately.
- HUD (in-game): ball-type selector chips (only unlocked types), Recoger button (cooldown), Acelerar button (cooldown, active indicator), Habilidades button.

## Persistence
- `maya.progress` v2: `skills = { collect: boolean, timeBoost: boolean, redStrength: 1..4, redSpeed: 1..4, piercing: boolean, explosive: boolean }`. v1 records migrate (collect kept, rest default). Invalid → defaults (existing policy).

## Approaches
- **Data-driven catalogue + per-type ball behaviour (chosen):** one catalogue file drives tree UI, purchase rules and persistence; physics consults a behaviour per ball kind (contact policy + damage). New skills are mostly new entries.
- Per-skill flags with scattered conditionals: fastest now, fragile as the tree grows.
- Generic component system: overkill.

## Delivery (each its own branch, stacked in this order)
1. `feature/skill-tree`: catalogue, progress v2, tree screen, HUD Habilidades, Recoger rework.
2. `feature/time-boost`.
3. `feature/red-ball-upgrades`: Strength/Speed, multi-colour scoring.
4. `feature/piercing-ball`: ball kinds in state + HUD type selector + piercing physics.
5. `feature/explosive-ball`.

## Also decided by the builder
- Cooldowns and an active boost freeze while the tree screen is open (game paused).
- Skills whose branch has not been delivered yet are not shown in the tree.

## Left to the builder
Card layout details, exact colours/streak/pulse, tooltip copy (Spanish), catalogue file shape.
