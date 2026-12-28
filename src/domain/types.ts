/** Disc counts per gate, in board order: 2, 3, 4, 1. */
export type GateCounts = [two: number, three: number, four: number, one: number];

export interface Player {
  id: string;
  name: string;
  removed: boolean;
}

/** The score is always calculated from the counts, never stored. */
export interface Turn {
  playerId: string;
  /** Starts at 1. */
  round: number;
  counts: GateCounts;
}

export type SortBy = 'average' | 'best';

export interface Game {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  /** In playing order. */
  playerIds: string[];
  roundCount: number;
  /** The chosen sorting, which decides who wins. Fixed once the game is finished. */
  winBy: SortBy;
  /** Players whose worst round does not count. */
  dropWorstFor: string[];
  turns: Turn[];
}

export interface AppData {
  schemaVersion: 1;
  players: Player[];
  /** Finished games only. */
  games: Game[];
  currentGame: Game | null;
}

export const MAX_ROUNDS = 10;

export function emptyData(): AppData {
  return { schemaVersion: 1, players: [], games: [], currentGame: null };
}
