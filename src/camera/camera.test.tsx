// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { STORAGE_KEY } from '../storage/storage';
import { savePhoto } from '../storage/photos';
import { countInBackground } from './countInBackground';

// jsdom has no canvas, workers or IndexedDB.
vi.mock('./readPhoto', () => ({
  readPhoto: async (file: File) => {
    if (file.name === 'kapot.jpg') throw new Error('broken');
    return { blob: file, url: 'blob:photo', pixels: { data: new Uint8ClampedArray(), width: 1200, height: 1600 } };
  },
}));
vi.mock('./countInBackground', () => ({ countInBackground: vi.fn() }));
vi.mock('../storage/photos', () => ({ savePhoto: vi.fn(async () => undefined) }));

const user = userEvent.setup();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const gate = (value: number) => screen.getByLabelText(`Aantal schijven in poort ${value}`);
const photo = new File(['x'], 'bak.jpg', { type: 'image/jpeg' });

beforeEach(async () => {
  URL.revokeObjectURL = () => undefined;
  localStorage.clear();
  vi.clearAllMocks();
  vi.mocked(countInBackground).mockResolvedValue([4, 5, 6, 7]);
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
  await user.click(screen.getByRole('link', { name: 'Nieuw spel' }));
  await user.type(screen.getByLabelText('Nieuwe speler'), 'Anna{Enter}');
  await user.type(screen.getByLabelText('Nieuwe speler'), 'Bert{Enter}');
  await user.click(button('Start het spel'));
});
afterEach(cleanup);

it('is marked as beta, fills in the count, and keeps the photo with the corrected count', async () => {
  expect(button(/Tel met camera/)).toHaveTextContent('Bèta');
  await user.upload(screen.getByTestId('board-photo'), photo);
  await user.click(await screen.findByRole('button', { name: 'Schijven tellen' }));
  expect(await screen.findByText(/De camera telde 4 – 5 – 6 – 7/)).toBeInTheDocument();
  expect(gate(2)).toHaveValue('4');
  expect(savePhoto).not.toHaveBeenCalled();

  await user.click(button('Schijf eraf in poort 1'));
  await user.click(button('Beurt opslaan'));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).currentGame.turns[0].counts).toEqual([4, 5, 6, 6]);
  expect(savePhoto).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ photo, guess: [4, 5, 6, 7], counts: [4, 5, 6, 6], width: 1200 }),
  );

  // The next player starts without a photo.
  await user.click(button('Beurt opslaan'));
  expect(savePhoto).toHaveBeenCalledTimes(1);
});

it('does not keep the photo when asked not to', async () => {
  await user.upload(screen.getByTestId('board-photo'), photo);
  await user.click(await screen.findByRole('button', { name: 'Schijven tellen' }));
  await user.click(await screen.findByRole('button', { name: 'Foto niet bewaren' }));
  expect(gate(2)).toHaveValue('4');
  await user.click(button('Beurt opslaan'));
  expect(savePhoto).not.toHaveBeenCalled();
});

it('leaves the counts alone when counting fails or is cancelled', async () => {
  vi.mocked(countInBackground).mockRejectedValue(new Error('failed'));
  await user.type(gate(3), '2');
  await user.upload(screen.getByTestId('board-photo'), photo);
  await user.click(await screen.findByRole('button', { name: 'Schijven tellen' }));
  expect(await screen.findByText(/Tellen is niet gelukt/)).toBeInTheDocument();
  await user.click(button('Annuleren'));
  expect(gate(3)).toHaveValue('2');

  await user.upload(screen.getByTestId('board-photo'), new File(['x'], 'kapot.jpg', { type: 'image/jpeg' }));
  expect(await screen.findByText(/kan niet worden geopend/)).toBeInTheDocument();
});
