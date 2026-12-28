import { useState } from 'react';
import { Navigate } from 'react-router';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Scoreboard } from '../components/Scoreboard';
import { Screen } from '../components/Screen';
import { TurnEditor } from '../components/TurnEditor';
import ui from '../components/ui.module.css';
import { nextTurn, type SortBy } from '../domain/game';
import { playerName } from '../domain/players';
import { useAppState } from '../state/AppState';

export function ScoreEntry() {
  const { data, apply } = useAppState();
  const [abandoning, setAbandoning] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>('average');
  const game = data.currentGame;
  if (!game) return <Navigate to="/" replace />;

  const turn = nextTurn(game);
  if (!turn) return <Navigate to={`/result/${game.id}`} replace />;

  return (
    // The key gives every turn a fresh, empty form.
    <Screen
      key={`${turn.round}:${turn.playerId}`}
      title={playerName(data, turn.playerId)}
      back={{ to: '/', label: 'Start' }}
    >
      <p>
        Ronde {turn.round} van {game.roundCount}. Vul in hoeveel schijven er in elke poort liggen.
      </p>
      <TurnEditor
        saveLabel="Beurt opslaan"
        onSave={(counts) => apply({ type: 'saveTurn', ...turn, counts })}
      />

      <section>
        <h2>Stand</h2>
        <Scoreboard
          data={data}
          game={game}
          sortBy={sortBy}
          onSort={setSortBy}
          editable
          activePlayerId={turn.playerId}
        />
        {game.turns.length > 0 && (
          <p>Foutje gemaakt? Tik op een speler en daarna op de ronde die je wilt verbeteren.</p>
        )}
      </section>

      <button type="button" className={ui.dangerQuiet} onClick={() => setAbandoning(true)}>
        Spel stoppen
      </button>
      {abandoning && (
        <ConfirmDialog
          title="Spel stoppen?"
          confirmLabel="Stoppen en weggooien"
          danger
          onCancel={() => setAbandoning(false)}
          onConfirm={() => {
            if (!apply({ type: 'abandonGame' })) setAbandoning(false);
          }}
        >
          <p>Dit spel wordt weggegooid en telt nergens mee. Wil je later verder? Sluit dan gewoon de app.</p>
        </ConfirmDialog>
      )}
    </Screen>
  );
}
