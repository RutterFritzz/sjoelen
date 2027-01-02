import type { GateCounts } from '../domain/types';

/** How many of the last counts take part. */
export const VOTES = 5;
const STEADY = 4;

export interface Vote {
  counts: GateCounts;
  /** For each gate, whether nearly every count gave the same number. That is no guarantee. */
  steady: boolean[];
}

/** Combines the last counts of a moving camera, newest last. */
export function vote(all: GateCounts[]): Vote | null {
  const recent = all.slice(-VOTES);
  if (recent.length === 0) return null;
  const gates = [0, 1, 2, 3].map((gate) => {
    const seen = new Map<number, number>();
    for (const counts of recent) seen.set(counts[gate]!, (seen.get(counts[gate]!) ?? 0) + 1);
    // The newest count wins a tie.
    let best = recent.at(-1)![gate]!;
    for (const [count, times] of seen) if (times > seen.get(best)!) best = count;
    return { count: best, steady: seen.get(best)! >= STEADY };
  });
  return { counts: gates.map(({ count }) => count) as GateCounts, steady: gates.map(({ steady }) => steady) };
}
