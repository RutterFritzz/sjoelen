import { averageAndBest, scoreTurn } from './scoring';
import type { Game, Turn } from './types';

export type SortBy = 'average' | 'best';

export interface Standing {
  playerId: string;
  total: number;
  /** Null until the first turn is in. */
  average: number | null;
  best: number | null;
  /** Starts at 1; equal totals share a rank. */
  rank: number;
}

export function findTurn(game: Game, playerId: string, round: number): Turn | undefined {
  return game.turns.find((turn) => turn.playerId === playerId && turn.round === round);
}

/** The first turn that has not been played, or null when the last one is in. */
export function nextTurn(game: Game): { playerId: string; round: number } | null {
  for (let round = 1; round <= game.roundCount; round++) {
    for (const playerId of game.playerIds) {
      if (!findTurn(game, playerId, round)) return { playerId, round };
    }
  }
  return null;
}

/** The scores of one player's turns in this game, in round order. */
export function turnScores(game: Game, playerId: string): number[] {
  return game.turns
    .filter((turn) => turn.playerId === playerId)
    .sort((a, b) => a.round - b.round)
    .map((turn) => scoreTurn(turn.counts));
}

/** In playing order. Ranks follow the total. */
function standings(game: Game): Standing[] {
  const totals = game.playerIds.map((playerId) => {
    const scores = turnScores(game, playerId);
    return { playerId, total: scores.reduce((sum, score) => sum + score, 0), ...averageAndBest(scores) };
  });
  return totals.map((entry) => ({
    ...entry,
    rank: 1 + totals.filter((other) => other.total > entry.total).length,
  }));
}

export function rankPlayers(game: Game): Standing[] {
  return standings(game).sort((a, b) => a.rank - b.rank);
}

/** Highest first. Equal best rounds are ordered by average; players without a turn come last. */
export function sortStandings(game: Game, sortBy: SortBy): Standing[] {
  const value = (entry: Standing, key: SortBy) => entry[key] ?? -1;
  return standings(game).sort(
    (a, b) => value(b, sortBy) - value(a, sortBy) || value(b, 'average') - value(a, 'average'),
  );
}

/** Everyone with the highest total. A practice game (one player) has no winner. */
export function winnerIds(game: Game): string[] {
  if (game.playerIds.length < 2) return [];
  return rankPlayers(game)
    .filter((entry) => entry.rank === 1)
    .map((entry) => entry.playerId);
}
