import { canDropRound, nextTurn } from '../domain/game';
import { checkName, cleanName } from '../domain/players';
import { isValidCounts } from '../domain/scoring';
import { MAX_ROUNDS, type AppData, type GateCounts, type SortBy } from '../domain/types';

export type Action =
  | { type: 'addPlayer'; id: string; name: string }
  | { type: 'renamePlayer'; id: string; name: string }
  | { type: 'removePlayer'; id: string }
  | { type: 'startGame'; id: string; now: string; playerIds: string[]; roundCount: number }
  | { type: 'saveTurn'; playerId: string; round: number; counts: GateCounts }
  | { type: 'setWinBy'; winBy: SortBy }
  | { type: 'toggleDropWorst'; playerId: string }
  | { type: 'addRound' }
  | { type: 'finishGame'; now: string }
  | { type: 'abandonGame' }
  | { type: 'deleteGame'; id: string }
  | { type: 'replaceAll'; data: AppData };

/** Returns the same object when an action is not allowed, so callers can tell nothing changed. */
export function reducer(data: AppData, action: Action): AppData {
  switch (action.type) {
    case 'addPlayer': {
      const check = checkName(data.players, action.name);
      if (check.kind === 'removed') {
        return updatePlayer(data, check.player.id, { removed: false });
      }
      if (check.kind !== 'ok') return data;
      const player = { id: action.id, name: cleanName(action.name), removed: false };
      return { ...data, players: [...data.players, player] };
    }
    case 'renamePlayer':
      if (checkName(data.players, action.name, action.id).kind !== 'ok') return data;
      return updatePlayer(data, action.id, { name: cleanName(action.name) });
    case 'removePlayer':
      if (data.currentGame?.playerIds.includes(action.id)) return data;
      return updatePlayer(data, action.id, { removed: true });
    case 'startGame': {
      const { id, now, playerIds, roundCount } = action;
      const validPlayers =
        playerIds.length > 0 &&
        new Set(playerIds).size === playerIds.length &&
        playerIds.every((playerId) => data.players.some((p) => p.id === playerId && !p.removed));
      const validRounds = Number.isInteger(roundCount) && roundCount >= 1 && roundCount <= MAX_ROUNDS;
      if (data.currentGame || !validPlayers || !validRounds) return data;
      return {
        ...data,
        currentGame: {
          id,
          startedAt: now,
          finishedAt: null,
          playerIds,
          roundCount,
          winBy: 'average',
          dropWorstFor: [],
          turns: [],
        },
      };
    }
    case 'saveTurn': {
      const game = data.currentGame;
      const { playerId, round, counts } = action;
      if (!game || !isValidCounts(counts)) return data;
      if (!game.playerIds.includes(playerId) || round < 1 || round > game.roundCount) return data;
      const others = game.turns.filter((turn) => turn.playerId !== playerId || turn.round !== round);
      return { ...data, currentGame: { ...game, turns: [...others, { playerId, round, counts }] } };
    }
    case 'setWinBy':
      if (!data.currentGame) return data;
      return { ...data, currentGame: { ...data.currentGame, winBy: action.winBy } };
    case 'toggleDropWorst': {
      const game = data.currentGame;
      const { playerId } = action;
      if (!game || !canDropRound(game) || !game.playerIds.includes(playerId)) return data;
      const dropWorstFor = game.dropWorstFor.includes(playerId)
        ? game.dropWorstFor.filter((id) => id !== playerId)
        : [...game.dropWorstFor, playerId];
      return { ...data, currentGame: { ...game, dropWorstFor } };
    }
    case 'addRound': {
      const game = data.currentGame;
      if (!game || nextTurn(game) || game.roundCount >= MAX_ROUNDS) return data;
      return { ...data, currentGame: { ...game, roundCount: game.roundCount + 1, dropWorstFor: [] } };
    }
    case 'finishGame': {
      const game = data.currentGame;
      if (!game || nextTurn(game)) return data;
      return {
        ...data,
        currentGame: null,
        games: [...data.games, { ...game, finishedAt: action.now }],
      };
    }
    case 'abandonGame':
      return data.currentGame ? { ...data, currentGame: null } : data;
    case 'deleteGame':
      return { ...data, games: data.games.filter((game) => game.id !== action.id) };
    case 'replaceAll':
      return action.data;
  }
}

function updatePlayer(
  data: AppData,
  id: string,
  change: { name?: string; removed?: boolean },
): AppData {
  return {
    ...data,
    players: data.players.map((player) => (player.id === id ? { ...player, ...change } : player)),
  };
}
