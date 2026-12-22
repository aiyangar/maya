# Golden Pixel Ceremony — Design

Status: approved by user 2026-12-22
Builds on: `2026-12-22-maya-pixel-breaker-design.md`

## Intent
The user missed the moment they broke the Golden Pixel. Finding it should be unmissable and ceremonious: the golden is discovered first, then broken in a slowed-down, zoomed-in moment with a Lydian arpeggio. The game is allowed to know in advance when the hit will happen — that is what makes the ceremony possible.

## Rules
- Golden takes **2 hits**: hit 1 reveals it (event `goldenRevealed`), hit 2 breaks it (event `golden`, completes the level as before).
- Once revealed it **glows** (pulsing halo). If it is outside the view, a discreet **edge arrow** points to it.
- Reveal: soft high shimmer sound + short flash.

## Ceremony
- **Trigger:** every frame while the golden is revealed and no ceremony runs, predict impacts by simulating a cloned game state forward (deterministic physics → exact). If a ball will break the golden within **0.5 s of game time**, start.
- **Approach:** time scale eases 1 → **0.2** over ~0.3 s real; camera takes over (even from manual) and eases to a tight zoom (~9 cells across) centred on the golden; non-priority sounds duck.
- **Impact:** ascending **C Lydian arpeggio** C4–E4–F#4–G4–B4–C5 (staggered ~0.12 s, long tails) + golden light burst; hold ~**1.5 s** at slow time.
- **Return:** time eases back to 1 over ~0.8 s; camera returns to where it was (auto keeps following; manual restores its previous view); ducking ends; then the "¡Encontraste el Pixel Dorado!" panel appears.
- Input (aim, pan, zoom, collect) is locked during the ceremony (~3–4 s).
- Fallback: if a golden break arrives without a running ceremony, play impact + return immediately.
- Slow motion only scales the `dt` fed to the fixed-step simulation, so outcomes are identical; balls are drawn extrapolated by the accumulator so slow motion looks smooth.
- Ceremony state is UI-only (not saved). A reload mid-ceremony just re-predicts.

## Approaches
- **Cloned forward simulation (chosen):** exact, accounts for edge bounces and other balls; cost ≈ 60 steps × balls per frame on a 10 KB board, only while golden is revealed.
- Straight ray to the first obstacle: cheaper but misses edge bounces and other balls' changes → late or wrong triggers.
- Trigger at reveal time: no prediction, but loses the "right before impact" moment the user asked for.

## Non-goals
Changing silver, scoring, persistence format beyond the golden's revealed flag (already stored).
