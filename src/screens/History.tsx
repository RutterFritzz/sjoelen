import { Link } from 'react-router';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { sortStandings } from '../domain/game';
import { playerName } from '../domain/players';
import { formatAverage, formatDate, resultTitle } from '../format';
import { useAppState } from '../state/AppState';

export function History() {
  const { data } = useAppState();
  const games = data.games.toSorted(
    (a, b) => Date.parse(b.finishedAt!) - Date.parse(a.finishedAt!),
  );

  return (
    <Screen title="Geschiedenis" back={{ to: '/', label: 'Start' }}>
      {games.length === 0 && <p>Hier komen je afgeronde spellen te staan.</p>}
      <ul className={ui.list}>
        {games.map((game) => (
          <li key={game.id}>
            <Link className={ui.cardLink} to={`/history/${game.id}`}>
              <span className={ui.muted}>{formatDate(game.finishedAt!)}</span>
              <strong>{resultTitle(data, game)}</strong>
              <span>
                {game.winBy === 'average' ? 'Gemiddeld' : 'Beste ronde'}:{' '}
                {sortStandings(game, game.winBy)
                  .map(({ playerId, average, best }) => `${playerName(data, playerId)} ${game.winBy === 'average' ? formatAverage(average!) : best}`)
                  .join(', ')}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
