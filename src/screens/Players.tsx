import { useState } from 'react';
import { AddPlayerForm } from '../components/AddPlayerForm';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { activePlayers, checkName } from '../domain/players';
import { playerStats } from '../domain/stats';
import type { Player } from '../domain/types';
import { formatAverage } from '../format';
import { useAppState } from '../state/AppState';

export function Players() {
  const { data } = useAppState();
  const players = activePlayers(data);
  return (
    <Screen title="Spelers" back={{ to: '/', label: 'Start' }}>
      <AddPlayerForm />
      <ul className={ui.list}>
        {players.map((player) => (
          <PlayerCard key={player.id} player={player} />
        ))}
      </ul>
    </Screen>
  );
}

function PlayerCard({ player }: { player: Player }) {
  const { data, apply } = useAppState();
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const stats = playerStats(data.games, player.id);
  const isPlaying = data.currentGame?.playerIds.includes(player.id) ?? false;

  return (
    <li className={ui.card}>
      {renaming ? (
        <RenameForm player={player} onDone={() => setRenaming(false)} />
      ) : (
        <h2>{player.name}</h2>
      )}
      <dl className={ui.stats}>
        <div>
          <dt>Gespeeld</dt>
          <dd>{stats.gamesPlayed}</dd>
        </div>
        <div>
          <dt>Gewonnen</dt>
          <dd>{stats.wins}</dd>
        </div>
        <div>
          <dt>Gemiddeld</dt>
          <dd>{stats.averageTurn === null ? '–' : formatAverage(stats.averageTurn)}</dd>
        </div>
        <div>
          <dt>Beste beurt</dt>
          <dd>{stats.bestTurn ?? '–'}</dd>
        </div>
      </dl>
      {!renaming && (
        <div className={ui.actions}>
          <button
            type="button"
            className={ui.secondary}
            aria-label={`Naam van ${player.name} wijzigen`}
            onClick={() => setRenaming(true)}
          >
            Naam wijzigen
          </button>
          <button
            type="button"
            className={ui.dangerQuiet}
            aria-label={`${player.name} verwijderen`}
            disabled={isPlaying}
            onClick={() => setRemoving(true)}
          >
            Verwijderen
          </button>
        </div>
      )}
      {isPlaying && <p className={ui.muted}>Speelt nu mee en kan daarom niet worden verwijderd.</p>}
      {removing && (
        <ConfirmDialog
          title={`${player.name} verwijderen?`}
          confirmLabel="Verwijderen"
          danger
          onCancel={() => setRemoving(false)}
          onConfirm={() => {
            apply({ type: 'removePlayer', id: player.id });
            setRemoving(false);
          }}
        >
          <p>
            Eerdere spellen blijven bewaard. Voeg je dezelfde naam later weer toe, dan komt deze speler
            terug.
          </p>
        </ConfirmDialog>
      )}
    </li>
  );
}

const renameErrors = {
  empty: 'Vul een naam in.',
  taken: 'Er is al een speler met deze naam.',
  removed: 'Deze naam is van een verwijderde speler. Kies een andere naam.',
};

function RenameForm({ player, onDone }: { player: Player; onDone: () => void }) {
  const { data, apply } = useAppState();
  const [name, setName] = useState(player.name);
  const [error, setError] = useState('');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const check = checkName(data.players, name, player.id);
        if (check.kind !== 'ok') return setError(renameErrors[check.kind]);
        if (apply({ type: 'renamePlayer', id: player.id, name })) onDone();
      }}
    >
      <input
        className={ui.input}
        aria-label={`Nieuwe naam voor ${player.name}`}
        value={name}
        maxLength={30}
        autoComplete="off"
        autoFocus
        onChange={(event) => setName(event.target.value)}
      />
      {error && (
        <p role="status" className={ui.error}>
          {error}
        </p>
      )}
      <div className={ui.actions}>
        <button type="submit" className={ui.primary}>
          Opslaan
        </button>
        <button type="button" className={ui.secondary} onClick={onDone}>
          Annuleren
        </button>
      </div>
    </form>
  );
}
