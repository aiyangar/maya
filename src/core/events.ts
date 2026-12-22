export type GameEvent =
  | { type: 'hit' | 'drop' | 'break'; x: number; y: number; colour: number }
  | { type: 'white' | 'golden' | 'goldenRevealed' | 'silver' | 'silverRevealed'; x: number; y: number }
  | { type: 'edge' }
  | { type: 'ballEarned' }
  | { type: 'levelComplete' }
  | { type: 'mine'; cells: number[] }
  | { type: 'blast'; x: number; y: number }
  | { type: 'glyphRevealed'; cells: number[] }
  | { type: 'sight'; x: number; y: number; radius: number }
  | { type: 'bolt'; fromX: number; fromY: number; toX: number; toY: number }
