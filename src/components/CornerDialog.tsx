import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { countInBackground } from '../camera/countInBackground';
import { isValidBox, type Corners, type Point } from '../camera/geometry';
import type { Photo } from '../camera/readPhoto';
import type { GateCounts } from '../domain/types';
import { BetaBadge } from './BetaBadge';
import { BoxPhoto } from './BoxPhoto';
import styles from './CameraCount.module.css';
import { FullScreenDialog } from './FullScreenDialog';
import ui from './ui.module.css';

interface Props {
  photo: Photo;
  /** Where the points start. Without it, the app could not find the box. */
  initial: Corners | null;
  onCount: (counts: GateCounts, corners: Corners) => void;
  onRetake: () => void;
  onCancel: () => void;
}

const CORNER_NAMES = ['Linksachter', 'Rechtsachter', 'Rechtsvoor', 'Linksvoor'];
/** Where the corners usually are, as a part of the photo. */
const USUAL_CORNERS = [
  [0.19, 0.39],
  [0.67, 0.37],
  [0.83, 0.62],
  [0.15, 0.67],
] as const;
const KEYS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const LOUPE_SIZE = 128;
const LOUPE_ZOOM = 1.5;

export function CornerDialog({ photo, initial, onCount, onRetake, onCancel }: Props) {
  const { width, height } = photo.pixels;
  const stage = useRef<HTMLDivElement>(null);
  const counting = useRef<AbortController>(null);
  const grip = useRef<Point>({ x: 0, y: 0 });
  const [corners, setCorners] = useState(
    () => initial ?? (USUAL_CORNERS.map(([x, y]) => ({ x: x * width, y: y * height })) as Corners),
  );
  const [active, setActive] = useState<number | null>(null);
  const [status, setStatus] = useState<'ready' | 'counting' | 'failed'>('ready');
  const valid = isValidBox(corners);
  const busy = status === 'counting';

  useEffect(() => () => counting.current?.abort(), []);

  const move = (index: number, x: number, y: number) =>
    setCorners(
      (old) =>
        old.map((corner, i) =>
          i === index
            ? { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) }
            : corner,
        ) as Corners,
    );

  const toPhoto = (event: PointerEvent): Point => {
    const box = stage.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * width,
      y: ((event.clientY - box.top) / box.height) * height,
    };
  };

  const onKeyDown = (index: number) => (event: KeyboardEvent) => {
    const direction = KEYS[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 20 : 2;
    const corner = corners[index]!;
    setActive(index);
    move(index, corner.x + direction[0] * step, corner.y + direction[1] * step);
  };

  const count = async () => {
    const controller = new AbortController();
    counting.current = controller;
    setStatus('counting');
    try {
      const result = await countInBackground(photo.pixels, corners, controller.signal);
      onCount(result!.counts, corners);
    } catch {
      if (!controller.signal.aborted) setStatus('failed');
    }
  };

  const loupe = active === null ? null : corners[active]!;

  return (
    <FullScreenDialog title={<>Waar ligt de bak? <BetaBadge /></>} onCancel={onCancel}>
      <p>
        {!initial && 'De app kan de bak niet vinden. '}
        Sleep de vier punten naar de <strong>binnenhoeken</strong> van de bak, bovenop de rand. De poorten
        moeten aan jouw kant liggen.
      </p>

      <BoxPhoto ref={stage} photo={photo} corners={corners}>
        {corners.map((corner, index) => (
          <button
            key={CORNER_NAMES[index]}
            type="button"
            className={styles.corner}
            style={{ left: `${(corner.x / width) * 100}%`, top: `${(corner.y / height) * 100}%` }}
            aria-label={`Hoek ${CORNER_NAMES[index]!.toLowerCase()}, verplaats met slepen of pijltjestoetsen`}
            disabled={busy}
            onKeyDown={onKeyDown(index)}
            onBlur={() => setActive(null)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              const start = toPhoto(event);
              grip.current = { x: corner.x - start.x, y: corner.y - start.y };
              setActive(index);
            }}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const place = toPhoto(event);
              move(index, place.x + grip.current.x, place.y + grip.current.y);
            }}
            onPointerUp={() => setActive(null)}
            onPointerCancel={() => setActive(null)}
          />
        ))}
        {loupe && (
          // Shows what the finger covers.
          <div
            className={styles.loupe}
            data-side={loupe.x < width / 2 ? 'right' : 'left'}
            aria-hidden="true"
            style={{
              width: LOUPE_SIZE,
              height: LOUPE_SIZE,
              backgroundImage: `url(${photo.url})`,
              backgroundSize: `${width * LOUPE_ZOOM}px ${height * LOUPE_ZOOM}px`,
              backgroundPosition: `${LOUPE_SIZE / 2 - loupe.x * LOUPE_ZOOM}px ${LOUPE_SIZE / 2 - loupe.y * LOUPE_ZOOM}px`,
            }}
          />
        )}
      </BoxPhoto>

      <p role="status" className={status === 'failed' || !valid ? ui.error : undefined}>
        {!valid
          ? 'De punten liggen niet goed. Zet elk punt op zijn eigen hoek.'
          : busy
            ? 'Bezig met tellen. Dit duurt een paar tellen…'
            : status === 'failed'
              ? 'Tellen is niet gelukt. Probeer het opnieuw of vul de aantallen zelf in.'
              : 'Kloppen de lijnen met de randen en tussenschotten?'}
      </p>
      <div className={ui.actions}>
        <button type="button" className={ui.primary} disabled={!valid || busy} onClick={() => void count()}>
          Schijven tellen
        </button>
        <button type="button" className={ui.secondary} disabled={busy} onClick={onRetake}>
          Andere foto
        </button>
        <button type="button" className={ui.secondary} onClick={onCancel}>
          Annuleren
        </button>
      </div>
    </FullScreenDialog>
  );
}
