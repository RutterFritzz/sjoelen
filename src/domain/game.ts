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

/** The player's lowest turn, if they chose to drop it. */
export function droppedTurn(game: Game, playerId: string): Turn | null {
  if (!game.dropWorstFor.includes(playerId)) return null;
  return game.turns
    .filter((turn) => turn.playerId === playerId)
    .reduce((worst, turn) => (scoreTurn(turn.counts) < scoreTurn(worst.counts) ? turn : worst));
}

/** The scores of the player's turns, without a dropped one. */
export function countingScores(game: Game, playerId: string): number[] {
  const dropped = droppedTurn(game, playerId);
  return game.turns
    .filter((turn) => turn.playerId === playerId && turn !== dropped)
    .map((turn) => scoreTurn(turn.counts));
}

/** Only once every turn is in, and only when another round is left to count. */
export function canDropRound(game: Game): boolean {
  return game.roundCount > 1 && nextTurn(game) === null;
}

/** Highest first. Equal best rounds are ordered by average; players without a turn come last. */
export function sortStandings(game: Game, sortBy: SortBy): Standing[] {
  const players = game.playerIds.map((playerId) => ({
    playerId,
    ...averageAndBest(countingScores(game, playerId)),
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
