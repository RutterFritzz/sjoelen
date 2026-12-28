import { describe, expect, it } from 'vitest';
import { countingScores, droppedTurn, nextTurn, sortStandings, winnerIds } from './game';
import { isValidCounts, scoreTurn } from './scoring';
import { playerStats } from './stats';
import type { Game, GateCounts } from './types';

/** Builds a finished game; `scores[player][round]` are counts. */
function game(turns: Record<string, GateCounts[]>, id = 'g'): Game {
  const playerIds = Object.keys(turns);
  return {
    id,
    startedAt: '2026-12-28T12:00:00.000Z',
    finishedAt: '2026-12-28T13:00:00.000Z',
    playerIds,
    roundCount: turns[playerIds[0]!]!.length,
    winBy: 'average',
    dropWorstFor: [],
    turns: playerIds.flatMap((playerId) =>
      turns[playerId]!.map((counts, index) => ({ playerId, round: index + 1, counts })),
    ),
  };
}

describe('scoring', () => {
  it.each<[GateCounts, number]>([
    [[0, 0, 0, 0], 0],
    [[1, 1, 1, 1], 20],
    [[2, 2, 2, 2], 40],
    [[3, 5, 4, 2], 59],
    [[0, 10, 10, 10], 80],
    [[0, 0, 30, 0], 120],
    [[7, 7, 9, 7], 148],
  ])('scores %j as %i', (counts, score) => {
    expect(isValidCounts(counts)).toBe(true);
    expect(scoreTurn(counts)).toBe(score);
  });

  it.each<[GateCounts]>([[[8, 8, 8, 7]], [[-1, 0, 0, 0]], [[1.5, 0, 0, 0]]])('refuses %j', (counts) => {
    expect(isValidCounts(counts)).toBe(false);
  });
});

describe('games', () => {
  it('lets everyone play in order, round by round', () => {
    const playing = { ...game({ a: [[0, 0, 0, 0], [0, 0, 0, 0]], b: [[0, 0, 0, 0], [0, 0, 0, 0]] }) };
    const all = playing.turns;
    expect(nextTurn({ ...playing, turns: [] })).toEqual({ playerId: 'a', round: 1 });
    const firstA = all.filter((t) => t.playerId === 'a' && t.round === 1);
    expect(nextTurn({ ...playing, turns: firstA })).toEqual({ playerId: 'b', round: 1 });
    expect(nextTurn({ ...playing, turns: all.filter((t) => t.round === 1) })).toEqual({ playerId: 'a', round: 2 });
    expect(nextTurn(playing)).toBeNull();
  });

  it('shares ranks and wins when players are equal', () => {
    const tied = game({ a: [[1, 0, 0, 0]], b: [[1, 1, 1, 1]], c: [[2, 0, 4, 0]] });
    expect(sortStandings(tied, 'average')).toEqual([
      { playerId: 'b', average: 20, best: 20, rank: 1 },
      { playerId: 'c', average: 20, best: 20, rank: 1 },
      { playerId: 'a', average: 2, best: 2, rank: 3 },
    ]);
    expect(winnerIds(tied)).toEqual(['b', 'c']);
  });

  it('sorts by average or best round, with players without a turn last', () => {
    const full = game({
      d: [[0, 0, 0, 0]],
      a: [[1, 1, 1, 1], [0, 0, 0, 4]],
      b: [[0, 5, 0, 0]],
      c: [[1, 1, 1, 1], [0, 0, 0, 5]],
    });
    const playing = { ...full, roundCount: 2, turns: full.turns.filter((t) => t.playerId !== 'd') };
    const ids = (by: 'average' | 'best') => sortStandings(playing, by).map((s) => s.playerId);
    expect(ids('average')).toEqual(['b', 'c', 'a', 'd']); // 15, 12.5, 12, none
    expect(ids('best')).toEqual(['c', 'a', 'b', 'd']); // 20 (average 12.5), 20 (12), 15, none
  });

  it('lets the chosen sorting decide the winner', () => {
    const split = game({ a: [[2, 2, 2, 2], [0, 0, 0, 0]], b: [[1, 1, 1, 5], [1, 1, 1, 5]] });
    expect(winnerIds(split)).toEqual(['b']); // average 24 against 20
    expect(winnerIds(split, 'best')).toEqual(['a']); // best round 40 against 24
    const byBest: Game = { ...split, winBy: 'best' };
    expect(winnerIds(byBest)).toEqual(['a']);
    expect(playerStats([byBest], 'a').wins).toBe(1);
    expect(playerStats([byBest], 'b').wins).toBe(0);
  });

  it('gives equal best rounds to the higher average', () => {
    const equal = game({ a: [[1, 1, 1, 1], [0, 0, 0, 0]], b: [[1, 1, 1, 1], [0, 0, 0, 1]] });
    expect(winnerIds(equal, 'best')).toEqual(['b']);
  });

  it('leaves a dropped worst round out of the average, the winner and the statistics', () => {
    const plain = game({ a: [[2, 2, 2, 2], [0, 0, 0, 1]], b: [[1, 1, 1, 5], [1, 1, 1, 6]] });
    expect(winnerIds(plain)).toEqual(['b']); // 24.5 against 20.5
    const dropped: Game = { ...plain, dropWorstFor: ['a'] };
    expect(droppedTurn(dropped, 'a')!.round).toBe(2);
    expect(droppedTurn(dropped, 'b')).toBeNull();
    expect(sortStandings(dropped, 'average')[0]).toMatchObject({ playerId: 'a', average: 40, best: 40 });
    expect(winnerIds(dropped)).toEqual(['a']);
    expect(playerStats([dropped], 'a')).toEqual({ gamesPlayed: 1, wins: 1, averageTurn: 40, bestTurn: 40 });
  });

  it('drops only one of several equal rounds', () => {
    const equal = { ...game({ a: [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]] }), dropWorstFor: ['a'] };
    expect(countingScores(equal, 'a')).toEqual([20, 20]);
  });

  it('has no winner in a practice game', () => {
    expect(winnerIds(game({ a: [[1, 1, 1, 1]] }))).toEqual([]);
  });
});

describe('statistics', () => {
  it('counts shared wins and practice games correctly', () => {
    const games = [
      game({ a: [[1, 1, 1, 1]], b: [[1, 1, 1, 1]] }, '1'), // shared: 20-20
      game({ a: [[0, 0, 0, 1]], b: [[2, 2, 2, 2]] }, '2'), // b wins: 1-40
      game({ a: [[7, 7, 9, 7]] }, '3'), // practice: 148
    ];
    expect(playerStats(games, 'a')).toEqual({ gamesPlayed: 3, wins: 1, averageTurn: 169 / 3, bestTurn: 148 });
    expect(playerStats(games, 'b')).toEqual({ gamesPlayed: 2, wins: 2, averageTurn: 30, bestTurn: 40 });
    expect(playerStats(games, 'c')).toEqual({ gamesPlayed: 0, wins: 0, averageTurn: null, bestTurn: null });
  });
});
