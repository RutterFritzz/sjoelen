import type { CSSProperties, ReactNode, Ref } from 'react';
import { BOARD, isValidBox, rimProjection, type Corners } from '../camera/geometry';
import type { Photo } from '../camera/readPhoto';
import { GATE_VALUES } from '../domain/scoring';
import styles from './CameraCount.module.css';

interface Props {
  photo: Photo;
  /** Draws the box on top of the photo. */
  corners?: Corners;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

export function BoxPhoto({ photo, corners, children, ref }: Props) {
  const { width, height } = photo.pixels;
  return (
    <div
      ref={ref}
      className={styles.stage}
      style={{ aspectRatio: `${width} / ${height}`, '--ratio': width / height } as CSSProperties}
    >
      <img src={photo.url} alt="Foto van de sjoelbak" draggable={false} />
      {corners && (
        <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {isValidBox(corners) ? (
            <Outline corners={corners} />
          ) : (
            <polygon points={corners.map(({ x, y }) => `${x},${y}`).join(' ')} />
          )}
        </svg>
      )}
      {children}
    </div>
  );
}

/** The rim, the dividers and the gate values, drawn where they should be in the photo. */
export function Outline({ corners }: { corners: Corners }) {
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
