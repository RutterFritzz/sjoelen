import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { countInBackground } from '../camera/countInBackground';
import { BOARD, isValidBox, rimProjection, type Corners, type Point } from '../camera/geometry';
import type { Photo } from '../camera/readPhoto';
import { GATE_VALUES } from '../domain/scoring';
import type { GateCounts } from '../domain/types';
import { BetaBadge } from './BetaBadge';
import styles from './CameraCount.module.css';
import ui from './ui.module.css';

interface Props {
  photo: Photo;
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

export function CornerDialog({ photo, onCount, onRetake, onCancel }: Props) {
  const { width, height } = photo.pixels;
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const counting = useRef<AbortController>(null);
  const grip = useRef<Point>({ x: 0, y: 0 });
  const [corners, setCorners] = useState(
    () => USUAL_CORNERS.map(([x, y]) => ({ x: x * width, y: y * height })) as Corners,
  );
  const [active, setActive] = useState<number | null>(null);
  const [status, setStatus] = useState<'ready' | 'counting' | 'failed'>('ready');
  const valid = isValidBox(corners);
  const busy = status === 'counting';

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => {
      counting.current?.abort();
      element.close();
    };
  }, []);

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
      onCount(await countInBackground(photo.pixels, corners, controller.signal), corners);
    } catch {
      if (!controller.signal.aborted) setStatus('failed');
    }
  };

  const loupe = active === null ? null : corners[active]!;

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="corner-title"
      onCancel={(event) => {
        // A cancelled file picker also sends this event.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="corner-title">
        Waar ligt de bak? <BetaBadge />
      </h2>
      <p>
        Sleep de vier punten naar de <strong>binnenhoeken</strong> van de bak, bovenop de rand. De poorten
        moeten aan jouw kant liggen.
      </p>

      <div
        ref={stage}
        className={styles.stage}
        style={{ aspectRatio: `${width} / ${height}`, '--ratio': width / height } as React.CSSProperties}
      >
        <img src={photo.url} alt="Foto van de sjoelbak" draggable={false} />
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {valid ? (
            <Outline corners={corners} />
          ) : (
            <polygon points={corners.map(({ x, y }) => `${x},${y}`).join(' ')} />
          )}
        </svg>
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
      </div>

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
    </dialog>
  );
}

/** The rim, the dividers and the gate values, drawn where they should be in the photo. */
function Outline({ corners }: { corners: Corners }) {
  const project = rimProjection(corners);
  const sides = [0, ...BOARD.dividers.flat(), 1];
  return (
    <>
      <polygon points={corners.map(({ x, y }) => `${x},${y}`).join(' ')} />
      {BOARD.dividers.map(([left, right]) => {
        const middle = (left + right) / 2;
        const [far, near] = [project(middle, BOARD.length), project(middle, 0)];
        return <line key={left} x1={far.x} y1={far.y} x2={near.x} y2={near.y} />;
      })}
      {GATE_VALUES.map((value, gate) => {
        const { x, y } = project((sides[2 * gate]! + sides[2 * gate + 1]!) / 2, 0.12);
        return (
          <text key={value} x={x} y={y}>
            {value}
          </text>
        );
      })}
    </>
  );
}
