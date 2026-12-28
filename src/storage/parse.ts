import { canDropRound, nextTurn } from '../domain/game';
import { cleanName, nameKey } from '../domain/players';
import { isValidCounts } from '../domain/scoring';
import {
  MAX_ROUNDS,
  type AppData,
  type Game,
  type GateCounts,
  type Player,
  type SortBy,
  type Turn,
} from '../domain/types';

export type ParseResult =
  | { ok: true; data: AppData }
  | { ok: false; reason: 'invalid' | 'newer' };

class InvalidData extends Error {}

function check(condition: boolean): asserts condition {
  if (!condition) throw new InvalidData();
}

type Fields = Record<string, unknown>;

function asObject(value: unknown): Fields {
  check(typeof value === 'object' && value !== null && !Array.isArray(value));
  return value as Fields;
}

function asArray(value: unknown): unknown[] {
  check(Array.isArray(value));
  return value;
}

function asText(value: unknown): string {
  check(typeof value === 'string' && value.trim() !== '');
  return value;
}

function asDate(value: unknown): string {
  const text = asText(value);
  check(!Number.isNaN(Date.parse(text)));
  return text;
}

function asRound(value: unknown, max: number): number {
  check(typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max);
  return value;
}

function checkUnique(values: string[]): void {
  check(new Set(values).size === values.length);
}

function parsePlayer(value: unknown): Player {
  const { id, name, removed } = asObject(value);
  check(typeof removed === 'boolean');
  return { id: asText(id), name: cleanName(asText(name)), removed };
}

function parseTurn(value: unknown, playerIds: string[], roundCount: number): Turn {
  const fields = asObject(value);
  const playerId = asText(fields.playerId);
  check(playerIds.includes(playerId));
  const counts = asArray(fields.counts) as GateCounts;
  check(counts.length === 4 && isValidCounts(counts));
  return { playerId, round: asRound(fields.round, roundCount), counts };
}

/** Games saved before the sorting decided the winner have no value; they were won on average. */
function parseWinBy(value: unknown): SortBy {
  if (value === undefined) return 'average';
  check(value === 'average' || value === 'best');
  return value;
}

function parseGame(value: unknown, knownPlayers: Set<string>, finished: boolean): Game {
  const fields = asObject(value);
  const playerIds = asArray(fields.playerIds).map(asText);
  check(playerIds.length > 0 && playerIds.every((id) => knownPlayers.has(id)));
  checkUnique(playerIds);
  const roundCount = asRound(fields.roundCount, MAX_ROUNDS);
  const turns = asArray(fields.turns).map((turn) => parseTurn(turn, playerIds, roundCount));
  checkUnique(turns.map((turn) => `${turn.round}:${turn.playerId}`));
  check(finished || fields.finishedAt === null);
  const game: Game = {
    id: asText(fields.id),
    startedAt: asDate(fields.startedAt),
    finishedAt: finished ? asDate(fields.finishedAt) : null,
    playerIds,
    roundCount,
    winBy: parseWinBy(fields.winBy),
    dropWorstFor: fields.dropWorstFor === undefined ? [] : asArray(fields.dropWorstFor).map(asText),
    turns,
  };
  check(!finished || nextTurn(game) === null);
  checkUnique(game.dropWorstFor);
  check(game.dropWorstFor.every((id) => playerIds.includes(id)));
  check(game.dropWorstFor.length === 0 || canDropRound(game));
  return game;
}

/** Reads stored or imported JSON. The whole text must be valid; nothing is repaired or skipped. */
export function parseAppData(text: string): ParseResult {
  try {
    const fields = asObject(JSON.parse(text));
    const { schemaVersion } = fields;
    if (typeof schemaVersion === 'number' && schemaVersion > 1) return { ok: false, reason: 'newer' };
    check(schemaVersion === 1);

    const players = asArray(fields.players).map(parsePlayer);
    checkUnique(players.map((player) => player.id));
    checkUnique(players.map((player) => nameKey(player.name)));

    const known = new Set(players.map((player) => player.id));
    const games = asArray(fields.games).map((game) => parseGame(game, known, true));
    const currentGame =
      fields.currentGame === null ? null : parseGame(fields.currentGame, known, false);
    checkUnique([...games, ...(currentGame ? [currentGame] : [])].map((game) => game.id));

    return { ok: true, data: { schemaVersion: 1, players, games, currentGame } };
  } catch (error) {
    if (error instanceof InvalidData || error instanceof SyntaxError) {
      return { ok: false, reason: 'invalid' };
    }
    throw error;
  }
}
