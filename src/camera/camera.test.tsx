// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { STORAGE_KEY } from '../storage/storage';
import { savePhoto } from '../storage/photos';
import { countInBackground } from './countInBackground';
import type { Corners } from './geometry';
import { startLive } from './live';

// jsdom has no canvas, workers or IndexedDB.
vi.mock('./readPhoto', () => ({
  readPhoto: async (file: File) => {
    if (file.name === 'kapot.jpg') throw new Error('broken');
    return { blob: file, url: 'blob:photo', pixels: { data: new Uint8ClampedArray(), width: 1200, height: 1600 } };
  },
  photoFromPixels: async (pixels: unknown) => ({ blob: new Blob(['live']), url: 'blob:live', pixels }),
}));
vi.mock('./live', () => ({ startLive: vi.fn() }));
vi.mock('./countInBackground', () => ({ countInBackground: vi.fn() }));
vi.mock('../storage/photos', () => ({ savePhoto: vi.fn(async () => undefined) }));

const user = userEvent.setup();
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const gate = (value: number) => screen.getByLabelText(`Aantal schijven in poort ${value}`);
const corners: Corners = [
  { x: 225, y: 620 },
  { x: 800, y: 590 },
  { x: 990, y: 990 },
  { x: 170, y: 1070 },
];
const usualCorners = expect.arrayContaining([{ x: 228, y: 624 }]);
const photo = new File(['x'], 'bak.jpg', { type: 'image/jpeg' });

beforeEach(async () => {
  URL.revokeObjectURL = () => undefined;
  localStorage.clear();
  vi.clearAllMocks();
  vi.mocked(countInBackground).mockResolvedValue({ corners, counts: [4, 5, 6, 7] });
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

it('is marked as beta, counts without marking corners, and keeps the photo with the corrected count', async () => {
  expect(button(/Tel met camera/)).toHaveTextContent('Bèta');
  await user.upload(screen.getByTestId('board-photo'), photo);
  expect(await screen.findByText(/De camera telde 4 – 5 – 6 – 7/)).toBeInTheDocument();
  expect(countInBackground).toHaveBeenCalledExactlyOnceWith(expect.anything(), null, expect.anything());
  expect(gate(2)).toHaveValue('4');
  expect(savePhoto).not.toHaveBeenCalled();

  await user.click(button('Schijf eraf in poort 1'));
  await user.click(button('Beurt opslaan'));
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).currentGame.turns[0].counts).toEqual([4, 5, 6, 6]);
  expect(savePhoto).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ photo, corners, guess: [4, 5, 6, 7], counts: [4, 5, 6, 6], width: 1200 }),
  );

  // The next player starts without a photo.
  await user.click(button('Beurt opslaan'));
  expect(savePhoto).toHaveBeenCalledTimes(1);
});

it('does not keep the photo when asked not to', async () => {
  await user.upload(screen.getByTestId('board-photo'), photo);
  await user.click(await screen.findByRole('button', { name: 'Foto niet bewaren' }));
  expect(screen.queryByAltText('Foto van de sjoelbak')).not.toBeInTheDocument();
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

it('asks for the corners when the box is not found', async () => {
  vi.mocked(countInBackground).mockResolvedValueOnce(null);
  await user.upload(screen.getByTestId('board-photo'), photo);
  expect(await screen.findByText(/kan de bak niet vinden/)).toBeInTheDocument();
  expect(gate(2)).toHaveValue('0');
  await user.click(button('Schijven tellen'));
  expect(await screen.findByText(/De camera telde/)).toBeInTheDocument();
  expect(countInBackground).toHaveBeenLastCalledWith(expect.anything(), usualCorners, expect.anything());
});

it('lets the user correct the lines, and keeps the count when a new photo is cancelled', async () => {
  await user.upload(screen.getByTestId('board-photo'), photo);
  await user.click(await screen.findByRole('button', { name: 'Lijnen kloppen niet' }));
  expect(screen.queryByText(/kan de bak niet vinden/)).not.toBeInTheDocument();
  vi.mocked(countInBackground).mockResolvedValueOnce({ corners, counts: [1, 1, 1, 1] });
  screen.getByRole('button', { name: /Hoek linksachter/ }).focus();
  await user.keyboard('{ArrowRight}');
  await user.click(button('Schijven tellen'));
  expect(await screen.findByText(/De camera telde 1 – 1 – 1 – 1/)).toBeInTheDocument();
  const [first, ...others] = corners;
  const moved = [{ x: first.x + 2, y: first.y }, ...others];
  expect(countInBackground).toHaveBeenLastCalledWith(expect.anything(), moved, expect.anything());

  vi.mocked(countInBackground).mockReturnValueOnce(new Promise(() => undefined));
  await user.upload(screen.getByTestId('board-photo'), photo);
  expect(await screen.findByText(/zoekt de bak/)).toBeInTheDocument();
  await user.click(button('Annuleren'));
  expect(gate(2)).toHaveValue('1');
  expect(button('Lijnen kloppen niet')).toBeInTheDocument();
});

describe('the camera inside the app', () => {
  const stop = vi.fn();
  const setCamera = (getUserMedia?: () => Promise<unknown>) =>
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: getUserMedia && { getUserMedia },
    });
  const track = { stop, onended: null };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  beforeEach(() => {
    HTMLMediaElement.prototype.play = async () => undefined;
    HTMLCanvasElement.prototype.getContext = (() => ({ drawImage: () => undefined })) as never;
    HTMLCanvasElement.prototype.toBlob = (done) => done(photo);
  });
  afterEach(() => setCamera());

  it('takes a photo, counts it and turns the camera off', async () => {
    setCamera(async () => stream);
    await user.click(button(/Tel met camera/));
    await waitFor(() => expect(button('Foto maken')).toBeEnabled());
    expect(stop).not.toHaveBeenCalled();
    await user.click(button('Foto maken'));
    expect(await screen.findByText(/De camera telde 4 – 5 – 6 – 7/)).toBeInTheDocument();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('takes over the live counts, and keeps the image they came from', async () => {
    const live = {
      stop: vi.fn(),
      take: () => ({ counts: [5, 3, 0, 4] as const, corners, pixels: { width: 1200, height: 1600 } }),
    };
    vi.mocked(startLive).mockReturnValueOnce(live as never);
    setCamera(async () => stream);
    await user.click(button(/Tel met camera/));
    await waitFor(() => expect(startLive).toHaveBeenCalled());
    expect(button('Aantallen overnemen')).toBeDisabled();
    const [, onChange] = vi.mocked(startLive).mock.lastCall!;
    act(() =>
      onChange({ width: 1200, height: 1600, corners, vote: { counts: [5, 3, 0, 4], steady: [true, true, true, false] } }),
    );
    expect(screen.getAllByText('steeds gelijk')).toHaveLength(3);
    expect(screen.getAllByText('wisselt nog')).toHaveLength(1);
    await user.click(button('Aantallen overnemen'));
    expect(await screen.findByText(/De camera telde 5 – 3 – 0 – 4/)).toBeInTheDocument();
    expect(gate(1)).toHaveValue('4');
    expect(live.stop).toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(countInBackground).not.toHaveBeenCalled();
    await user.click(button('Beurt opslaan'));
    expect(savePhoto).toHaveBeenCalledWith(expect.objectContaining({ corners, guess: [5, 3, 0, 4] }));
  });

  it('still takes photos when live counting fails', async () => {
    setCamera(async () => stream);
    await user.click(button(/Tel met camera/));
    await waitFor(() => expect(startLive).toHaveBeenCalled());
    act(() => vi.mocked(startLive).mock.lastCall![2]());
    expect(screen.getByText(/Live tellen lukt niet/)).toBeInTheDocument();
    expect(button('Foto maken')).toBeEnabled();
  });

  it('turns the camera off when it only starts after closing', async () => {
    let start = (_: unknown) => {};
    setCamera(() => new Promise((resolve) => (start = resolve)));
    await user.click(button(/Tel met camera/));
    await user.click(button('Annuleren'));
    start(stream);
    await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
  });

  it('offers to choose a photo when the camera is refused or missing', async () => {
    setCamera(async () => Promise.reject(new DOMException('', 'NotAllowedError')));
    await user.click(button(/Tel met camera/));
    expect(await screen.findByText(/mag de camera niet gebruiken/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Foto maken' })).not.toBeInTheDocument();
    expect(button('Foto kiezen')).toBeEnabled();
    await user.click(button('Annuleren'));

    setCamera();
    await user.click(button(/Tel met camera/));
    expect(await screen.findByText(/kan niet worden geopend/)).toBeInTheDocument();
  });
});
