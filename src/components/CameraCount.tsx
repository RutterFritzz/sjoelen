import { useEffect, useRef, useState } from 'react';
import { countInBackground } from '../camera/countInBackground';
import type { Corners } from '../camera/geometry';
import type { LiveCount } from '../camera/live';
import { photoFromPixels, readPhoto, type Photo } from '../camera/readPhoto';
import type { GateCounts } from '../domain/types';
import type { CountedPhoto } from '../storage/photos';
import { BetaBadge } from './BetaBadge';
import { BoxPhoto } from './BoxPhoto';
import styles from './CameraCount.module.css';
import { CameraDialog } from './CameraDialog';
import { CornerDialog } from './CornerDialog';
import { FullScreenDialog } from './FullScreenDialog';
import ui from './ui.module.css';

export type CameraResult = Omit<CountedPhoto, 'id' | 'takenAt' | 'counts'>;

interface Props {
  /** The last count, or null when there is none or its photo should not be kept. */
  result: CameraResult | null;
  onCount: (result: CameraResult) => void;
}

/** Takes a photo of the board and reports how many discs it seems to show. */
export function CameraCount({ result, onCount }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const counting = useRef<AbortController>(null);
  const urls = useRef<string[]>([]);
  /** The photo in the dialogs. */
  const [photo, setPhoto] = useState<Photo | null>(null);
  /** The photo behind the last count. Stays when a newer one is cancelled. */
  const [countedPhoto, setCountedPhoto] = useState<Photo | null>(null);
  const [step, setStep] = useState<'closed' | 'camera' | 'counting' | 'corners'>('closed');
  const [unreadable, setUnreadable] = useState(false);

  useEffect(
    () => () => {
      counting.current?.abort();
      urls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    [],
  );

  const finish = (done: Photo, guess: GateCounts, corners: Corners) => {
    const { blob, pixels } = done;
    setCountedPhoto(done);
    setStep('closed');
    onCount({ photo: blob, width: pixels.width, height: pixels.height, corners, guess });
  };

  /** Stops the work on an earlier photo. */
  const begin = () => {
    counting.current?.abort();
    counting.current = new AbortController();
    return counting.current.signal;
  };

  const takeLive = async ({ counts, pixels, corners }: LiveCount) => {
    const signal = begin();
    setUnreadable(false);
    setPhoto(null);
    // Closes the camera first: browsers save a photo very slowly while the live view keeps them busy.
    setStep('counting');
    let taken: Photo;
    try {
      taken = await photoFromPixels(pixels);
    } catch {
      if (signal.aborted) return;
      setUnreadable(true);
      setStep('closed');
      return;
    }
    if (signal.aborted) return URL.revokeObjectURL(taken.url);
    urls.current.push(taken.url);
    finish(taken, counts, corners);
  };

  const read = async (file: Blob) => {
    const signal = begin();
    setUnreadable(false);
    setPhoto(null);
    setStep('counting');
    let opened: Photo;
    try {
      opened = await readPhoto(file);
    } catch {
      if (signal.aborted) return;
      setUnreadable(true);
      setStep('closed');
      return;
    }
    if (signal.aborted) return URL.revokeObjectURL(opened.url);
    urls.current.push(opened.url);
    setPhoto(opened);
    try {
      const found = await countInBackground(opened.pixels, null, signal);
      if (found) finish(opened, found.counts, found.corners);
      else setStep('corners');
    } catch {
      if (!signal.aborted) setStep('corners');
    }
  };

  const chooseFile = () => fileInput.current!.click();
  const close = () => {
    counting.current?.abort();
    setStep('closed');
  };

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        data-testid="board-photo"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      <button type="button" className={`${ui.secondary} ${styles.open}`} onClick={() => setStep('camera')}>
        Tel met camera <BetaBadge />
      </button>
      {unreadable && (
        <p role="alert" className={ui.error}>
          Deze foto kan niet worden geopend. Probeer een andere.
        </p>
      )}
      {countedPhoto && result && (
        <div className={styles.result}>
          <BoxPhoto photo={countedPhoto} corners={result.corners} />
          <button
            type="button"
            className={ui.secondary}
            onClick={() => {
              setPhoto(countedPhoto);
              setStep('corners');
            }}
          >
            Lijnen kloppen niet
          </button>
        </div>
      )}

      {step === 'camera' && (
        <CameraDialog
          onPhoto={(blob) => void read(blob)}
          onLive={(count) => void takeLive(count)}
          onChooseFile={chooseFile}
          onCancel={close}
        />
      )}
      {step === 'counting' && (
        <FullScreenDialog title={<>Schijven tellen <BetaBadge /></>} onCancel={close}>
          <p role="status">De app zoekt de bak en telt de schijven. Dit duurt een paar seconden…</p>
          {photo && <BoxPhoto photo={photo} />}
          <div className={ui.actions}>
            <button type="button" className={ui.secondary} onClick={close}>
              Annuleren
            </button>
          </div>
        </FullScreenDialog>
      )}
      {photo && step === 'corners' && (
        <CornerDialog
          key={photo.url}
          photo={photo}
          initial={photo === countedPhoto && result ? result.corners : null}
          onCount={(guess, corners) => finish(photo, guess, corners)}
          onRetake={() => setStep('camera')}
          onCancel={close}
        />
      )}
    </>
  );
}
