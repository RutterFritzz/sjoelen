import { Link } from 'react-router';
import { Screen } from '../components/Screen';
import { nextTurn } from '../domain/game';
import { playerName } from '../domain/players';
import { joinNames } from '../format';
import { isInstalled } from '../installed';
import { useAppState } from '../state/AppState';
import ui from '../components/ui.module.css';

export function Home() {
  const { data } = useAppState();
  const game = data.currentGame;
  const next = game && nextTurn(game);

  return (
    <Screen title="Sjoelen">
      {game ? (
        <section className={ui.card}>
          <h2>Er loopt een spel</h2>
          <p>{joinNames(game.playerIds.map((id) => playerName(data, id)))}</p>
          <p>
            {next
              ? `Ronde ${next.round} van ${game.roundCount}, ${playerName(data, next.playerId)} is aan de beurt.`
              : 'Alle beurten zijn gespeeld. Controleer de uitslag.'}
          </p>
          <Link className={ui.primary} to="/game">
            Verder spelen
          </Link>
        </section>
      ) : (
        <Link className={ui.primary} to="/new">
          Nieuw spel
        </Link>
      )}

      {data.players.length === 0 && !isInstalled() && (
        <p className={ui.note}>
          <strong>Zet de app eerst op je beginscherm.</strong> Voeg daarna pas spelers toe, want de
          geïnstalleerde app ziet niet altijd wat je hier invult.{' '}
          <Link to="/settings">Zo werkt het</Link>
        </p>
      )}

      <nav className={ui.menu} aria-label="Menu">
        <Link to="/history">Geschiedenis</Link>
        <Link to="/players">Spelers</Link>
        <Link to="/settings">Instellingen</Link>
      </nav>
    </Screen>
  );
}
