// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { App } from './App';
import { STORAGE_KEY } from './storage/storage';

const user = userEvent.setup();
const open = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!);

async function enterTurn(counts: number[], save = 'Beurt opslaan') {
  for (const [index, value] of [2, 3, 4, 1].entries()) {
    const input = screen.getByLabelText(`Aantal schijven in poort ${value}`);
    await user.clear(input);
    await user.type(input, String(counts[index]));
  }
  await user.click(button(save));
}

async function startGame(names: string[], rounds = 1) {
  await user.click(screen.getByRole('link', { name: 'Nieuw spel' }));
  for (const name of names) await user.type(screen.getByLabelText('Nieuwe speler'), `${name}{Enter}`);
  for (let round = 1; round < rounds; round++) await user.click(button('Een ronde meer'));
  await user.click(button('Start het spel'));
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

it('plays 3 players and 2 rounds, resumes after closing, and corrects a turn', async () => {
  open();
  await startGame(['Anna', 'Bert', 'Cas'], 2);
  expect(title()).toBe('Anna');
  await enterTurn([1, 1, 1, 1]);
  await enterTurn([2, 2, 2, 2]);

  cleanup(); // close the app halfway
  open();
  expect(screen.getByText(/Ronde 1 van 2, Cas is aan de beurt/)).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'Verder spelen' }));
  expect(title()).toBe('Cas');
  await enterTurn([0, 0, 0, 1]);
  await enterTurn([0, 0, 0, 0]);
  await enterTurn([0, 0, 0, 0]);
  await enterTurn([0, 0, 0, 0]);

  expect(title()).toBe('Klopt de uitslag?');
  const cas = screen.getByText(/Cas$/).closest('details')!;
  expect(cas).not.toHaveAttribute('open');
  await user.click(screen.getByText(/Cas$/));
  expect(cas).toHaveAttribute('open');
  await user.click(screen.getByRole('link', { name: 'Verbeter ronde 1 van Cas: 1 punten' }));
  expect(screen.getByLabelText('Aantal schijven in poort 1')).toHaveValue('1');
  await enterTurn([7, 7, 9, 7], 'Verbetering opslaan');
  expect(title()).toBe('Klopt de uitslag?');
  await user.click(button('Klopt, spel afronden'));

  expect(title()).toBe('Cas wint!');
  expect(stored().currentGame).toBeNull();
  expect(stored().games).toHaveLength(1);

  await user.click(screen.getByRole('link', { name: 'Nog een keer' }));
  const order = within(screen.getByRole('list', { name: 'Spelvolgorde' })).getAllByRole('listitem');
  expect(order.map((row) => row.textContent)).toEqual(['1. Anna×', '2. Bert↑×', '3. Cas↑×']);
});

it('sorts by average first and keeps the chosen sorting for the next turn', async () => {
  open();
  await startGame(['Anna', 'Bert'], 3);
  const order = () => [...document.querySelectorAll('details')].map((d) => d.textContent!.match(/Anna|Bert/)![0]);
  await enterTurn([1, 1, 1, 1]); // Anna 20
  await enterTurn([0, 5, 0, 0]); // Bert 15
  await enterTurn([0, 0, 0, 4]); // Anna 12 on average, best round 20
  expect(order()).toEqual(['Bert', 'Anna']);
  await user.click(button('Sorteren op: gemiddelde'));
  expect(order()).toEqual(['Anna', 'Bert']);
  await enterTurn([0, 0, 0, 0]);
  await user.click(button('Sorteren op: beste ronde'));
  expect(button('Sorteren op: gemiddelde')).toBeInTheDocument();
});

it('changes the winner with the sorting and keeps the confirmed one', async () => {
  open();
  await startGame(['Anna', 'Bert'], 2);
  await enterTurn([2, 2, 2, 2]); // Anna 40, then 0: average 20
  await enterTurn([1, 1, 1, 5]); // Bert 24 twice: average 24
  await enterTurn([0, 0, 0, 0]);
  await enterTurn([1, 1, 1, 5]);
  const winner = () => screen.getByText('Winnaar').closest('details')!.textContent;
  expect(winner()).toContain('Bert');
  await user.click(button('Sorteren op: gemiddelde'));
  expect(winner()).toContain('Anna');
  await user.click(button('Klopt, spel afronden'));
  expect(title()).toBe('Anna wint!');

  await user.click(button('Sorteren op: beste ronde'));
  expect(title()).toBe('Bert wint!');
  expect(stored().games[0].winBy).toBe('best');
  cleanup();
  open('/history');
  expect(screen.getByText('Anna wint!')).toBeInTheDocument();
  expect(screen.getByText('Beste ronde: Anna 40, Bert 24')).toBeInTheDocument();
});

it('lets a player drop the worst round before confirming', async () => {
  open();
  await startGame(['Anna', 'Bert'], 2);
  await enterTurn([2, 2, 2, 2]); // Anna 40, then 1
  await enterTurn([1, 1, 1, 5]); // Bert 24 twice
  await enterTurn([0, 0, 0, 1]);
  await enterTurn([1, 1, 1, 5]);
  const anna = () => within(screen.getByText(/Anna$/).closest('details')!);
  expect(anna().queryByText('Winnaar')).toBeNull();

  await user.click(screen.getByText(/Anna$/));
  await user.click(anna().getByRole('button', { name: 'Slechtste ronde schrappen' }));
  expect(anna().getByText('Winnaar')).toBeInTheDocument();
  expect(anna().getByText('40,0')).toBeInTheDocument();
  expect(anna().getByRole('link', { name: /ronde 2 van Anna: 1 punten, telt niet mee/ })).toBeInTheDocument();
  expect(anna().getByRole('button', { name: 'Slechtste ronde weer meetellen' })).toBeInTheDocument();

  await user.click(button('Klopt, spel afronden'));
  expect(title()).toBe('Anna wint!');
  expect(screen.getByText('Slechtste ronde telt niet mee')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Slechtste ronde/ })).toBeNull();
});

it('plays an extra round after the last one', async () => {
  open();
  await startGame(['Anna', 'Bert']);
  await enterTurn([1, 1, 1, 1]);
  await enterTurn([0, 5, 0, 0]);
  expect(title()).toBe('Klopt de uitslag?');
  await user.click(button('Extra ronde spelen'));
  expect(title()).toBe('Anna');
  expect(screen.getByText(/Ronde 2 van 2/)).toBeInTheDocument();
  await enterTurn([0, 0, 0, 0]);
  await enterTurn([2, 2, 2, 2]);
  await user.click(button('Klopt, spel afronden'));
  expect(title()).toBe('Bert wint!');
  expect(stored().games[0]).toMatchObject({ roundCount: 2 });
});

it('blocks more than 30 discs', async () => {
  open();
  await startGame(['Anna']);
  await enterTurn([20, 11, 0, 0]);
  expect(title()).toBe('Anna');
  expect(screen.getByText(/1 schijf te veel/)).toBeInTheDocument();
  expect(button('Beurt opslaan')).toBeDisabled();
});

it('keeps the entered counts and warns when saving fails', async () => {
  open();
  await startGame(['Anna']);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });
  await enterTurn([5, 0, 0, 0]);
  expect(screen.getByRole('alert')).toHaveTextContent('Opslaan is niet gelukt');
  expect(screen.getByLabelText('Aantal schijven in poort 2')).toHaveValue('5');
});

it('abandons a game only after confirmation', async () => {
  open();
  await startGame(['Anna']);
  await user.click(button('Spel stoppen'));
  await user.click(button('Annuleren'));
  expect(stored().currentGame).not.toBeNull();
  await user.click(button('Spel stoppen'));
  await user.click(button('Stoppen en weggooien'));
  expect(stored()).toMatchObject({ currentGame: null, games: [] });
  expect(title()).toBe('Sjoelen');
});

it('restores a backup after confirmation and leaves data alone for a bad file', async () => {
  open();
  await startGame(['Anna']);
  await enterTurn([1, 1, 1, 1]);
  await user.click(button('Klopt, spel afronden'));
  const backup = localStorage.getItem(STORAGE_KEY)!;
  cleanup();
  localStorage.clear();

  open('/settings');
  const upload = (text: string) =>
    user.upload(screen.getByTestId('backup-file'), new File([text], 'b.json', { type: 'application/json' }));
  await upload('{"nope":1}');
  expect(await screen.findByText(/geen geldige back-up/)).toBeInTheDocument();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

  await upload(backup);
  await user.click(await screen.findByRole('button', { name: 'Vervangen' }));
  expect(stored()).toEqual(JSON.parse(backup));
});

it('never overwrites unreadable data without confirmation', async () => {
  localStorage.setItem(STORAGE_KEY, '{broken');
  open();
  expect(title()).toBe('Je gegevens zijn niet te lezen');
  expect(localStorage.getItem(STORAGE_KEY)).toBe('{broken');
  await user.click(button('Opnieuw beginnen'));
  await user.click(button('Alles wissen'));
  expect(title()).toBe('Sjoelen');
});

it('picks up changes from another tab', async () => {
  open('/players');
  const other = { schemaVersion: 1, players: [{ id: 'x', name: 'Dirk', removed: false }], games: [], currentGame: null };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(other));
  window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Dirk' })).toBeInTheDocument());
});
