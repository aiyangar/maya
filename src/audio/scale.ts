const C4 = 261.6256
const LYDIAN_SEMITONES = [0, 2, 4, 6, 7, 9, 11]

export function lydianFrequency(colour: number): number {
  if (!Number.isInteger(colour) || colour < 1 || colour > 7) {
    throw new RangeError(`colour out of range 1..7: ${colour}`)
  }
  return C4 * 2 ** (LYDIAN_SEMITONES[colour - 1] / 12)
}

const ARPEGGIO_STEP_S = 0.12

export function arpeggioSchedule(): { freq: number; offset: number }[] {
  const freqs = [1, 3, 4, 5, 7].map(lydianFrequency).concat(C4 * 2)
  return freqs.map((freq, i) => ({ freq, offset: i * ARPEGGIO_STEP_S }))
}
