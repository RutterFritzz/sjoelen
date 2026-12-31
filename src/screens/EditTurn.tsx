import { Navigate, useNavigate, useParams } from 'react-router';
import { Screen } from '../components/Screen';
import { TurnEditor } from '../components/TurnEditor';
import { findTurn } from '../domain/game';
import { playerName } from '../domain/players';
import { useAppState } from '../state/AppState';

export function EditTurn() {
  const { data, apply } = useAppState();
  const { round, playerId = '' } = useParams();
  const navigate = useNavigate();
  const turn = data.currentGame && findTurn(data.currentGame, playerId, Number(round));
  if (!turn) return <Navigate to="/game" replace />;

  return (
    <Screen
      title={`${playerName(data, playerId)} verbeteren`}
      back={{ to: '/game', label: 'Terug zonder opslaan' }}
    >
      <p>Ronde {turn.round}</p>
      <TurnEditor
        initial={turn.counts}
        saveLabel="Verbetering opslaan"
        onSave={(counts) => {
          const saved = apply({ type: 'saveTurn', playerId, round: turn.round, counts });
          if (saved) void navigate('/game', { replace: true });
          return saved;
        }}
      />
    </Screen>
  );
}
