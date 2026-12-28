import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PlayAgain } from '../components/PlayAgain';
import { Scoreboard } from '../components/Scoreboard';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import type { SortBy } from '../domain/game';
import { formatDate, resultTitle } from '../format';
import { useAppState } from '../state/AppState';

export function HistoryDetail() {
  const { data, apply } = useAppState();
  const { gameId } = useParams();
  const [sortBy, setSortBy] = useState<SortBy>('average');
  const [deleting, setDeleting] = useState(false);
  const game = data.games.find((candidate) => candidate.id === gameId);
  if (!game) return <Navigate to="/history" replace />;

  return (
    <Screen title={resultTitle(data, game)} back={{ to: '/history', label: 'Geschiedenis' }}>
      <p>{formatDate(game.finishedAt!)}</p>
      <Scoreboard data={data} game={game} sortBy={sortBy} onSort={setSortBy} complete />
      {!data.currentGame && <PlayAgain game={game} />}
      <button type="button" className={ui.dangerQuiet} onClick={() => setDeleting(true)}>
        Spel verwijderen
      </button>
      {deleting && (
        <ConfirmDialog
          title="Spel verwijderen?"
          confirmLabel="Verwijderen"
          danger
          onCancel={() => setDeleting(false)}
          onConfirm={() => {
            if (!apply({ type: 'deleteGame', id: game.id })) setDeleting(false);
          }}
        >
          <p>Het spel verdwijnt uit de geschiedenis en uit de statistieken. Dit kan niet ongedaan worden gemaakt.</p>
        </ConfirmDialog>
      )}
    </Screen>
  );
}
