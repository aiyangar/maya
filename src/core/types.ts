export const Cell = {
  Empty: 0,
  Red: 1,
  Orange: 2,
  Yellow: 3,
  Green: 4,
  Blue: 5,
  Indigo: 6,
  Violet: 7,
  White: 8,
  Silver: 9,
  Golden: 10,
} as const
export type Cell = (typeof Cell)[keyof typeof Cell]

export type Board = {
  size: number
  kind: Uint8Array
  hits: Uint8Array
  revealed: Uint8Array
}

export type HitOutcome = 'hit' | 'drop' | 'break' | 'golden' | 'goldenRevealed' | 'silver' | 'silverRevealed' | 'white'

export type HitResult = {
  outcome: HitOutcome
  colourBefore: number
  colourAfter: number
  firstReveal: boolean
}
