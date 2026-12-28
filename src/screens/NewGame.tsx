import { useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AddPlayerForm } from '../components/AddPlayerForm';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { activePlayers, playerName } from '../domain/players';
import { MAX_ROUNDS } from '../domain/types';
import { newId } from '../id';
import { useAppState } from '../state/AppState';

/** Passed along by "play again". */
export interface NewGameDefaults {
  playerIds: string[];
  roundCount: number;
}

export function NewGame() {
  const { data, apply } = useAppState();
  const defaults = useLocation().state as NewGameDefaults | null;
  const [chosen, setChosen] = useState<string[]>(defaults?.playerIds ?? []);
  const [roundCount, setRoundCount] = useState(defaults?.roundCount ?? 1);

  if (data.currentGame) return <Navigate to="/game" replace />;

  const available = activePlayers(data);
  const order = chosen.filter((id) => available.some((player) => player.id === id));
  const others = available.filter((player) => !order.includes(player.id));

  const moveUp = (index: number) =>
    setChosen([
      ...order.slice(0, index - 1),
      order[index]!,
      order[index - 1]!,
      ...order.slice(index + 1),
    ]);

  const start = () =>
    apply({
      type: 'startGame',
      id: newId(),
      now: new Date().toISOString(),
      playerIds: order,
      roundCount,
    });

  return (
    <Screen title="Nieuw spel" back={{ to: '/', label: 'Start' }}>
      <section>
        <h2>Wie doet er mee?</h2>
        {order.length > 0 && (
          <ol className={ui.list} aria-label="Spelvolgorde">
            {order.map((id, index) => {
              const name = playerName(data, id);
              return (
                <li key={id} className={ui.listRow}>
                  <span className={ui.grow}>
                    {index + 1}. {name}
                  </span>
                  {index > 0 && (
                    <button
                      type="button"
                      className={ui.icon}
                      aria-label={`${name} eerder laten spelen`}
                      onClick={() => moveUp(index)}
                    >
                      ↑
                    </button>
                  )}
                  <button
                    type="button"
                    className={ui.icon}
                    aria-label={`${name} niet laten meedoen`}
                    onClick={() => setChosen(order.filter((other) => other !== id))}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {others.length > 0 && (
          <div className={ui.chips} role="group" aria-label="Spelers om toe te voegen">
            {others.map((player) => (
              <button
                key={player.id}
                type="button"
                className={ui.chip}
                aria-label={`${player.name} laten meedoen`}
                onClick={() => setChosen([...order, player.id])}
              >
                <span aria-hidden="true">+</span> {player.name}
              </button>
            ))}
          </div>
        )}
        <AddPlayerForm onAdded={(id) => setChosen([...order, id])} />
      </section>

      <section>
        <h2>Hoeveel rondes?</h2>
        <div className={ui.stepper}>
          <button
            type="button"
            className={ui.icon}
            aria-label="Een ronde minder"
            disabled={roundCount <= 1}
            onClick={() => setRoundCount(roundCount - 1)}
          >
            −
          </button>
          <output aria-label="Aantal rondes">{roundCount}</output>
          <button
            type="button"
            className={ui.icon}
            aria-label="Een ronde meer"
            disabled={roundCount >= MAX_ROUNDS}
            onClick={() => setRoundCount(roundCount + 1)}
          >
            +
          </button>
        </div>
      </section>

      {order.length === 1 && (
        <p className={ui.note}>Alleen spelen is een oefenspel. Dat telt niet als winst.</p>
      )}
      <button type="button" className={ui.primary} disabled={order.length === 0} onClick={start}>
        {order.length === 0 ? 'Kies eerst een speler' : 'Start het spel'}
      </button>
    </Screen>
  );
}
