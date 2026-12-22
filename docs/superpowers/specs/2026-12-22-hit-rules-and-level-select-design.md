# Hit Rules, Scoring per Hit, Level Select — Design

Status: approved by user 2026-12-22
Builds on: `2026-12-22-maya-pixel-breaker-design.md`, `2026-12-22-golden-ceremony-design.md`

## Intent
Faster, more readable pace and a session model that fits a casual game: every browser visit starts fresh, but progress (unlocked levels, coins, skills) is kept and any reached level can be replayed.

## Part 1 — Hit rules and scoring (branch `update/hit-rules`)
- A colour-n block (red 1 … violet 7) takes **n + 1 hits in total**: the **first hit only reveals** the colour; every later hit drops it one colour (damage d drops d colours); a hit on red breaks it. Totals: red 2, green 5, violet 8. (Revised 2026-12-22 by the user; earlier drafts used n + 1 hits per stage, and before that 2n − 1.)
- **Silver:** a hidden silver needs a reveal hit (event `silverRevealed`) and then one break hit; a silver already activated by proximity breaks in one hit. **Golden:** unchanged (reveal hit, then break with ceremony). **White:** unchanged.
- **Score per hit, not per break:** each hit on a colour block gives **n + 1 points**, n = the block's colour at the moment of the hit (before any drop). White, silver and golden hits give 0 points (they have their own rewards). Mine: each colour cell it destroys counts as one hit (n + 1 points); silver/golden 0.
- Fibonacci ball rewards still count destroyed pixels (unchanged).

## Part 2 — Level select and progress (branch `feature/level-select`, stacked on part 1)
- **Fresh game per visit:** the board, balls and level state are no longer saved. The legacy `maya.save` key is removed on load.
- **Progress saved** (`maya.progress`, versioned): highest unlocked level (0–20), coins, skills, lifetime score.
- **Unlock:** breaking the golden of level L unlocks L + 1 immediately (saved at once). Coins and skill purchases are saved immediately; lifetime score is saved on level complete, on leaving a level and on page hide.
- **On open:** a level selector shows the 21 Maya numerals (0–20); unlocked levels are selectable, the frontier (newest) highlighted, locked ones dimmed. Choosing a level generates a fresh random board and starts at mine placement.
- **Navigation:** a "Niveles" button in-game returns to the selector (abandons the board, keeps coins). The golden panel offers "Siguiente nivel", "Seguir rompiendo" and "Niveles". After level 20 the closing screen leads back to the selector.

## Approaches
- Part 2 persistence: **separate progress record (chosen)** — small, robust, independent of the board format; vs. keeping the full save and adding a "new game on open" flag (keeps dead complexity: board serialization no longer used).
- Selector visuals: **numerals rendered from the existing `numeralMask` (chosen)** — reuses the glyph code, consistent look; vs. hand-drawn SVG icons (duplicate work).

## Non-goals
Skill tree beyond Collect; changing golden/ceremony; changing Fibonacci rules.
