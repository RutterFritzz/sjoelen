import { describe, expect, it } from 'vitest';
import { emptyData, type AppData } from '../domain/types';
import { reducer, type Action } from './reducer';

const now = '2026-12-28T12:00:00.000Z';
const run = (data: AppData, ...actions: Action[]) => actions.reduce(reducer, data);
const two = run(
  emptyData(),
  { type: 'addPlayer', id: 'a', name: '  Anna ' },
  { type: 'addPlayer', id: 'b', name: 'Bert' },
);
const playing = run(two, { type: 'startGame', id: 'g', now, playerIds: ['b', 'a'], roundCount: 1 });

describe('players', () => {
  it('trims names and refuses empty or duplicate ones', () => {
    expect(two.players.map((p) => p.name)).toEqual(['Anna', 'Bert']);
    expect(run(two, { type: 'addPlayer', id: 'c', name: ' ' })).toBe(two);
    expect(run(two, { type: 'addPlayer', id: 'c', name: 'ANNA' })).toBe(two);
    expect(run(two, { type: 'renamePlayer', id: 'b', name: 'anna' })).toBe(two);
    expect(run(two, { type: 'renamePlayer', id: 'a', name: 'anna' }).players[0]!.name).toBe('anna');
  });

  it('brings a removed player back under the same id', () => {
    const removed = run(two, { type: 'removePlayer', id: 'a' });
    expect(removed.players[0]).toEqual({ id: 'a', name: 'Anna', removed: true });
    expect(run(removed, { type: 'renamePlayer', id: 'b', name: 'Anna' })).toBe(removed);
    expect(run(removed, { type: 'addPlayer', id: 'new', name: 'anna' })).toEqual(two);
  });

  it('keeps players of the unfinished game', () => {
    expect(run(playing, { type: 'removePlayer', id: 'a' })).toBe(playing);
  });
});

describe('games', () => {
  it('allows one unfinished game at a time', () => {
    expect(run(playing, { type: 'startGame', id: 'h', now, playerIds: ['a'], roundCount: 1 })).toBe(playing);
  });

  it('refuses games without players or with an invalid number of rounds', () => {
    expect(run(two, { type: 'startGame', id: 'g', now, playerIds: [], roundCount: 1 })).toBe(two);
    expect(run(two, { type: 'startGame', id: 'g', now, playerIds: ['a'], roundCount: 11 })).toBe(two);
  });

  it('corrects a turn instead of adding a second one, and refuses more than 30 discs', () => {
    const corrected = run(
      playing,
      { type: 'saveTurn', playerId: 'b', round: 1, counts: [1, 0, 0, 0] },
      { type: 'saveTurn', playerId: 'b', round: 1, counts: [2, 0, 0, 0] },
    );
    expect(corrected.currentGame!.turns).toEqual([{ playerId: 'b', round: 1, counts: [2, 0, 0, 0] }]);
    expect(run(playing, { type: 'saveTurn', playerId: 'b', round: 1, counts: [31, 0, 0, 0] })).toBe(playing);
  });

  it('only finishes a game when every turn is in', () => {
    expect(run(playing, { type: 'finishGame', now })).toBe(playing);
    const done = run(
      playing,
      { type: 'saveTurn', playerId: 'b', round: 1, counts: [1, 0, 0, 0] },
      { type: 'saveTurn', playerId: 'a', round: 1, counts: [1, 0, 0, 0] },
      { type: 'finishGame', now },
    );
    expect(done.currentGame).toBeNull();
    expect(done.games[0]!.finishedAt).toBe(now);
    expect(run(done, { type: 'deleteGame', id: 'g' }).games).toEqual([]);
  });

  it('adds an extra round only when every turn is in, up to 10 rounds', () => {
    expect(run(playing, { type: 'addRound' })).toBe(playing);
    let game = run(two, { type: 'startGame', id: 'g', now, playerIds: ['a'], roundCount: 9 });
    const playRound = (round: number) =>
      run(game, { type: 'saveTurn', playerId: 'a', round, counts: [1, 0, 0, 0] });
    for (let round = 1; round <= 9; round++) game = playRound(round);
    game = run(game, { type: 'addRound' });
    expect(game.currentGame!.roundCount).toBe(10);
    expect(game.currentGame!.turns).toHaveLength(9);
    game = playRound(10);
    expect(run(game, { type: 'addRound' })).toBe(game);
  });

  it('drops a worst round only at the end, with more than one round, and can undo it', () => {
    const drop: Action = { type: 'toggleDropWorst', playerId: 'a' };
    const turn = (round: number): Action => ({ type: 'saveTurn', playerId: 'a', round, counts: [round, 0, 0, 0] });
    const start = (roundCount: number): Action => ({ type: 'startGame', id: 'g', now, playerIds: ['a'], roundCount });
    const oneRound = run(two, start(1), turn(1));
    expect(run(oneRound, drop)).toBe(oneRound);
    const halfway = run(two, start(2), turn(1));
    expect(run(halfway, drop)).toBe(halfway);
    const done = run(halfway, turn(2));
    expect(run(done, { ...drop, playerId: 'b' })).toBe(done);
    expect(run(done, drop).currentGame!.dropWorstFor).toEqual(['a']);
    expect(run(done, drop, drop)).toEqual(done);
    expect(run(done, drop, { type: 'addRound' }).currentGame!.dropWorstFor).toEqual([]);
  });

  it('abandons a game without keeping it', () => {
    expect(run(playing, { type: 'abandonGame' })).toEqual(two);
  });
});
