import { winnerIds } from './domain/game';
import { playerName } from './domain/players';
import type { AppData, Game, SortBy } from './domain/types';

const dateFormat = new Intl.DateTimeFormat('nl-NL', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});
const averageFormat = new Intl.NumberFormat('nl-NL', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
export const formatAverage = (value: number) => averageFormat.format(value);
export const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} en ${names.at(-1)}`;
}

export function resultTitle(data: AppData, game: Game, sortBy: SortBy = game.winBy): string {
  const winners = winnerIds(game, sortBy).map((id) => playerName(data, id));
  if (winners.length === 0) return 'Oefenspel klaar';
  return winners.length === 1 ? `${winners[0]} wint!` : `${joinNames(winners)} winnen samen!`;
}
