import type { AppData, Player } from './types';

export function cleanName(name: string): string {
  return name.normalize('NFC').trim();
}

export function nameKey(name: string): string {
  return cleanName(name).toLocaleLowerCase('nl');
}

export type NameCheck =
  | { kind: 'ok' }
  | { kind: 'empty' }
  | { kind: 'taken' }
  | { kind: 'removed'; player: Player };

/** Checks a name for a new player, or for renaming the player with id `ownId`. */
export function checkName(players: Player[], name: string, ownId?: string): NameCheck {
  if (!cleanName(name)) return { kind: 'empty' };
  const match = players.find((player) => player.id !== ownId && nameKey(player.name) === nameKey(name));
  if (!match) return { kind: 'ok' };
  return match.removed ? { kind: 'removed', player: match } : { kind: 'taken' };
}

export function activePlayers(data: AppData): Player[] {
  return data.players
    .filter((player) => !player.removed)
    .sort((a, b) => a.name.localeCompare(b.name, 'nl'));
}

export function playerName(data: AppData, playerId: string): string {
  return data.players.find((player) => player.id === playerId)?.name ?? '?';
}
