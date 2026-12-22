export type GameEvent =
  | { type: 'hit' | 'drop' | 'break'; x: number; y: number; colour: number }
  | { type: 'white' | 'golden' | 'silver' | 'silverRevealed'; x: number; y: number }
  | { type: 'edge' }
  | { type: 'ballEarned' }
  | { type: 'levelComplete' }
  | { type: 'mine'; cells: number[] }
