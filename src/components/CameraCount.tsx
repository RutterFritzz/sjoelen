import { useEffect, useRef, useState } from 'react';
import { readPhoto, type Photo } from '../camera/readPhoto';
import type { Corners } from '../camera/geometry';
import type { GateCounts } from '../domain/types';
import type { CountedPhoto } from '../storage/photos';
import { BetaBadge } from './BetaBadge';
import styles from './CameraCount.module.css';
import { CornerDialog } from './CornerDialog';
import ui from './ui.module.css';

export type CameraResult = Omit<CountedPhoto, 'id' | 'takenAt' | 'counts'>;

/** Takes a photo of the board and reports how many discs it seems to show. */
export function CameraCount({ onCount }: { onCount: (result: CameraResult) => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [status, setStatus] = useState<'ready' | 'reading' | 'failed'>('ready');

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const read = async (file: File) => {
    setStatus('reading');
    try {
      setPhoto(await readPhoto(file));
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  };

  const finish = (guess: GateCounts, corners: Corners) => {
    const { blob, pixels } = photo!;
    setPhoto(null);
    onCount({ photo: blob, width: pixels.width, height: pixels.height, corners, guess });
  };

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        data-testid="board-photo"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      <button
        type="button"
        className={`${ui.secondary} ${styles.open}`}
        disabled={status === 'reading'}
        onClick={() => fileInput.current!.click()}
      >
        {status === 'reading' ? 'Foto openen…' : 'Tel met camera'} <BetaBadge />
      </button>
      {status === 'failed' && (
        <p role="alert" className={ui.error}>
          Deze foto kan niet worden geopend. Probeer een andere.
        </p>
      )}
      {photo && (
        <CornerDialog
          key={photo.url}
          photo={photo}
          onCount={finish}
          onRetake={() => fileInput.current!.click()}
          onCancel={() => setPhoto(null)}
        />
      )}
    </>
  );
}
