import { averageAndBest, scoreTurn } from './scoring';
import type { Game, SortBy, Turn } from './types';

export interface Standing {
  playerId: string;
  /** Null until the first turn is in. */
  average: number | null;
  best: number | null;
  /** Starts at 1; players who are equal in the chosen sorting share a rank. */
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

/** Highest first. Equal best rounds are ordered by average; players without a turn come last. */
export function sortStandings(game: Game, sortBy: SortBy): Standing[] {
  const players = game.playerIds.map((playerId) => ({
    playerId,
    ...averageAndBest(turnScores(game, playerId)),
  }));
  type Entry = (typeof players)[number];
  const compare = (a: Entry, b: Entry) =>
    (b[sortBy] ?? -1) - (a[sortBy] ?? -1) || (b.average ?? -1) - (a.average ?? -1);
  return players
    .map((entry) => ({ ...entry, rank: 1 + players.filter((other) => compare(other, entry) < 0).length }))
    .sort(compare);
}

/** Everyone at the top of the chosen sorting. A practice game (one player) has no winner. */
export function winnerIds(game: Game, sortBy: SortBy = game.winBy): string[] {
  if (game.playerIds.length < 2) return [];
  return sortStandings(game, sortBy)
    .filter((entry) => entry.rank === 1)
    .map((entry) => entry.playerId);
}
