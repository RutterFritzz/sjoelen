import { useState } from 'react';
import { DISCS_PER_TURN, discCount, GATE_VALUES, isValidCounts, scoreTurn } from '../domain/scoring';
import type { GateCounts } from '../domain/types';
import { plural } from '../format';
import { savePhoto } from '../storage/photos';
import { CameraCount, type CameraResult } from './CameraCount';
import styles from './TurnEditor.module.css';
import ui from './ui.module.css';

interface Props {
  initial?: GateCounts;
  saveLabel: string;
  /** Returns false when the turn could not be saved. */
  onSave: (counts: GateCounts) => boolean;
  /** Offers to count with the camera. */
  camera?: boolean;
}

export function TurnEditor({ initial = [0, 0, 0, 0], saveLabel, onSave, camera = false }: Props) {
  const [counts, setCounts] = useState<GateCounts>(initial);
  const [counted, setCounted] = useState<CameraResult | null>(null);
  const left = DISCS_PER_TURN - discCount(counts);
  const valid = isValidCounts(counts);

  const setCount = (gate: number, count: number) =>
    setCounts((old) => old.map((value, index) => (index === gate ? count : value)) as GateCounts);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || !onSave(counts) || !counted) return;
        // The turn matters more than the photo, so a full storage goes unnoticed here.
        savePhoto({ ...counted, counts }).catch(() => undefined);
      }}
    >
      {camera && (
        <div className={styles.camera}>
          <CameraCount
            result={counted}
            onCount={(result) => {
              setCounted(result);
              setCounts(result.guess);
            }}
          />
          {counted && (
            <p role="status" className={ui.note}>
              <strong>Klopt dit?</strong> De camera telde {counted.guess.join(' – ')}, maar zit er vaak nog naast.
              Verbeter de aantallen voordat je opslaat. De foto wordt daarna op dit apparaat bewaard om het
              tellen te verbeteren.{' '}
              <button type="button" className={styles.forget} onClick={() => setCounted(null)}>
                Foto niet bewaren
              </button>
            </p>
          )}
        </div>
      )}

      <div className={styles.board}>
        {GATE_VALUES.map((value, gate) => {
          const name = `poort ${value}`;
          const count = counts[gate]!;
          return (
            <div key={value} className={styles.lane} role="group" aria-label={`Poort ${value}`}>
              <div className={styles.nails} aria-hidden="true">
                {Array.from({ length: value }, (_, nail) => (
                  <i key={nail} />
                ))}
              </div>
              <input
                className={styles.gate}
                aria-label={`Aantal schijven in ${name}`}
                inputMode="numeric"
                autoComplete="off"
                value={count}
                onFocus={(event) => event.target.select()}
                onChange={(event) =>
                  setCount(gate, Number(event.target.value.replace(/\D/g, '').slice(-2)))
                }
              />
              <span className={styles.value} aria-hidden="true">
                {plural(value, 'punt', 'punten')}
              </span>
              <button
                type="button"
                className={styles.step}
                aria-label={`Schijf erbij in ${name}`}
                disabled={left <= 0}
                onClick={() => setCount(gate, count + 1)}
              >
                +
              </button>
              <button
                type="button"
                className={styles.step}
                aria-label={`Schijf eraf in ${name}`}
                disabled={count === 0}
                onClick={() => setCount(gate, count - 1)}
              >
                −
              </button>
            </div>
          );
        })}
      </div>

      <div className={styles.summary} aria-live="polite">
        <p className={styles.score}>
          <strong>{valid ? scoreTurn(counts) : '–'}</strong> punten
        </p>
        {left >= 0 ? (
          <p>{plural(left, 'schijf', 'schijven')} niet in een poort</p>
        ) : (
          <p className={ui.error}>
            {plural(-left, 'schijf', 'schijven')} te veel. Je hebt er {DISCS_PER_TURN}.
          </p>
        )}
      </div>

      <button type="submit" className={ui.primary} disabled={!valid}>
        {saveLabel}
      </button>
    </form>
  );
}
