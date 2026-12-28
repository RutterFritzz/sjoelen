// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppData } from '../domain/types';
import { backupFileName } from './backup';
import { parseAppData } from './parse';
import { load, save, STORAGE_KEY } from './storage';

const at = '2026-12-28T12:00:00.000Z';
const data: AppData = {
  schemaVersion: 1,
  players: [
    { id: 'a', name: 'Anna', removed: false },
    { id: 'b', name: 'Bert', removed: true },
  ],
  games: [
    {
      id: 'g', startedAt: at, finishedAt: at, playerIds: ['a', 'b'], roundCount: 1, winBy: 'best', dropWorstFor: [],
      turns: [
        { playerId: 'a', round: 1, counts: [1, 2, 3, 4] },
        { playerId: 'b', round: 1, counts: [0, 0, 0, 0] },
      ],
    },
  ],
  currentGame: { id: 'h', startedAt: at, finishedAt: null, playerIds: ['a'], roundCount: 2, winBy: 'average', dropWorstFor: [], turns: [] },
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('parseAppData', () => {
  it('reads back exactly what was exported', () => {
    expect(parseAppData(JSON.stringify(data, null, 2))).toEqual({ ok: true, data });
  });

  it('fills in settings that older games do not have', () => {
    const old = structuredClone(data) as any;
    delete old.games[0].winBy;
    delete old.games[0].dropWorstFor;
    const result = parseAppData(JSON.stringify(old));
    expect(result.ok && result.data.games[0]).toMatchObject({ winBy: 'average', dropWorstFor: [] });
  });

  it('recognises a newer version', () => {
    expect(parseAppData('{"schemaVersion":2}')).toEqual({ ok: false, reason: 'newer' });
  });

  const broken: [string, (copy: any) => void][] = [
    ['missing version', (d) => delete d.schemaVersion],
    ['missing players', (d) => delete d.players],
    ['empty name', (d) => (d.players[0].name = ' ')],
    ['duplicate name', (d) => (d.players[0].name = 'bert')],
    ['duplicate player id', (d) => (d.players[1].id = 'a')],
    ['unknown player', (d) => (d.games[0].playerIds[0] = 'x')],
    ['too many discs', (d) => (d.games[0].turns[0].counts = [31, 0, 0, 0])],
    ['three gates', (d) => (d.games[0].turns[0].counts = [1, 0, 0])],
    ['text as count', (d) => (d.games[0].turns[0].counts = ['1', 0, 0, 0])],
    ['duplicate turn', (d) => (d.games[0].turns[1].playerId = 'a')],
    ['missing turn in finished game', (d) => d.games[0].turns.pop()],
    ['unfinished game in history', (d) => (d.games[0].finishedAt = null)],
    ['invalid date', (d) => (d.games[0].startedAt = 'yesterday')],
    ['duplicate game id', (d) => (d.currentGame.id = 'g')],
    ['unknown sorting', (d) => (d.games[0].winBy = 'total')],
    ['dropped round in a one-round game', (d) => (d.games[0].dropWorstFor = ['a'])],
    ['dropped round in an unfinished game', (d) => (d.currentGame.dropWorstFor = ['a'])],
    ['too many rounds', (d) => (d.currentGame.roundCount = 11)],
  ];
  it.each(broken)('refuses a file with %s', (_name, breakIt) => {
    const copy = structuredClone(data);
    breakIt(copy);
    expect(parseAppData(JSON.stringify(copy))).toEqual({ ok: false, reason: 'invalid' });
  });

  it.each(['', 'hello', 'null', '[]', '42'])('refuses %j', (text) => {
    expect(parseAppData(text)).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('storage', () => {
  it('saves and loads, using only its own key', () => {
    localStorage.setItem('other-site', 'keep');
    expect(load().kind).toBe('ok');
    expect(save(data)).toBe(true);
    expect(load()).toEqual({ kind: 'ok', data });
    expect(Object.keys(localStorage).sort()).toEqual(['other-site', STORAGE_KEY]);
  });

  it('hands back unreadable data untouched', () => {
    localStorage.setItem(STORAGE_KEY, '{broken');
    expect(load()).toEqual({ kind: 'unreadable', raw: '{broken', reason: 'invalid' });
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken');
  });

  it('reports a failed save', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(save(data)).toBe(false);
  });
});

it('names backups by local date', () => {
  expect(backupFileName(new Date(2027, 0, 5))).toBe('sjoelen-backup-2027-01-05.json');
});
