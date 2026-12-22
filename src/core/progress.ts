export type LevelStats = { score: number; ballDestroyed: number; nextThresholdIdx: number }

export function createLevelStats(): LevelStats {
  return { score: 0, ballDestroyed: 0, nextThresholdIdx: 0 }
}

export function fibThreshold(i: number): number {
  let a = 1
  let b = 2
  for (let k = 0; k < i; k++) {
    const next = a + b
    a = b
    b = next
  }
  return a
}

export function pointsForHit(colour: number): number {
  return colour >= 1 && colour <= 7 ? colour + 1 : 0
}

export function recordHit(stats: LevelStats, colour: number): number {
  const points = pointsForHit(colour)
  stats.score += points
  return points
}

export function recordDestroyed(stats: LevelStats, source: 'ball' | 'mine'): number {
  if (source === 'mine') return 0
  stats.ballDestroyed += 1
  let earned = 0
  while (stats.ballDestroyed >= fibThreshold(stats.nextThresholdIdx)) {
    stats.nextThresholdIdx += 1
    earned += 1
  }
  return earned
}
