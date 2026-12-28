import { countingScores, winnerIds } from './game';
import { averageAndBest } from './scoring';
import type { Game } from './types';

export interface PlayerStats {
  gamesPlayed: number;
  wins: number;
  averageTurn: number | null;
  bestTurn: number | null;
}

/** Expects finished games only. */
export function playerStats(games: Game[], playerId: string): PlayerStats {
  const played = games.filter((game) => game.playerIds.includes(playerId));
  const { average, best } = averageAndBest(played.flatMap((game) => countingScores(game, playerId)));
  return {
    gamesPlayed: played.length,
    wins: played.filter((game) => winnerIds(game).includes(playerId)).length,
    averageTurn: average,
    bestTurn: best,
  };
}
