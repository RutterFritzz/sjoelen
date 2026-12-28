import type { GateCounts } from './types';

export const GATE_VALUES = [2, 3, 4, 1] as const;
export const DISCS_PER_TURN = 30;
const COMPLETE_SET_SCORE = 20;

export function discCount(counts: GateCounts): number {
  return counts.reduce((sum, count) => sum + count, 0);
}

export function isValidCounts(counts: GateCounts): boolean {
  return (
    counts.every((count) => Number.isInteger(count) && count >= 0) &&
    discCount(counts) <= DISCS_PER_TURN
  );
}

export function scoreTurn(counts: GateCounts): number {
  const sets = Math.min(...counts);
  return counts.reduce(
    (score, count, gate) => score + (count - sets) * GATE_VALUES[gate]!,
    sets * COMPLETE_SET_SCORE,
  );
}

export function averageAndBest(scores: number[]): { average: number | null; best: number | null } {
  if (scores.length === 0) return { average: null, best: null };
  return {
    average: scores.reduce((sum, score) => sum + score, 0) / scores.length,
    best: Math.max(...scores),
  };
}
