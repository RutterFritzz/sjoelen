import { useState } from 'react';
import { DISCS_PER_TURN, discCount, GATE_VALUES, isValidCounts, scoreTurn } from '../domain/scoring';
import type { GateCounts } from '../domain/types';
import { plural } from '../format';
import styles from './TurnEditor.module.css';
import ui from './ui.module.css';

interface Props {
  initial?: GateCounts;
  saveLabel: string;
  onSave: (counts: GateCounts) => void;
}

export function TurnEditor({ initial = [0, 0, 0, 0], saveLabel, onSave }: Props) {
  const [counts, setCounts] = useState<GateCounts>(initial);
  const left = DISCS_PER_TURN - discCount(counts);
  const valid = isValidCounts(counts);

  const setCount = (gate: number, count: number) =>
    setCounts((old) => old.map((value, index) => (index === gate ? count : value)) as GateCounts);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave(counts);
      }}
    >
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
