import { Link } from 'react-router';
import { findTurn, sortStandings, winnerIds, type SortBy } from '../domain/game';
import { playerName } from '../domain/players';
import { GATE_VALUES, scoreTurn } from '../domain/scoring';
import type { AppData, Game, Turn } from '../domain/types';
import { formatAverage } from '../format';
import styles from './Scoreboard.module.css';
import ui from './ui.module.css';

interface Props {
  data: AppData;
  game: Game;
  sortBy: SortBy;
  onSort: (sortBy: SortBy) => void;
  /** All rounds are in: mark the winners, and number the players when sorted by average. */
  complete?: boolean;
  /** Turns become links to correct them. */
  editable?: boolean;
  activePlayerId?: string;
}

export function Scoreboard({ data, game, sortBy, onSort, complete, editable, activePlayerId }: Props) {
  const winners = complete ? winnerIds(game) : [];
  const severalPlayers = game.playerIds.length > 1;
  const showRank = complete && severalPlayers && sortBy === 'average';

  return (
    <>
      {severalPlayers && (
        <button
          type="button"
          className={ui.secondary}
          onClick={() => onSort(sortBy === 'average' ? 'best' : 'average')}
        >
          Sorteren op: {sortBy === 'average' ? 'gemiddelde' : 'beste ronde'}
        </button>
      )}
      <ol className={styles.list}>
        {sortStandings(game, sortBy).map(({ playerId, average, best, rank }) => {
          const name = playerName(data, playerId);
          const turns = Array.from({ length: game.roundCount }, (_, index) =>
            findTurn(game, playerId, index + 1),
          ).filter((turn) => turn !== undefined);
          return (
            <li key={playerId}>
              <details className={playerId === activePlayerId ? styles.active : styles.row}>
                <summary className={styles.summary}>
                  <span className={styles.who}>
                    <span className={styles.name}>
                      {showRank && `${rank}. `}
                      {name}
                    </span>
                    {winners.includes(playerId) && <span className={styles.badge}>Winnaar</span>}
                    {playerId === activePlayerId && <span className={styles.badge}>Aan de beurt</span>}
                  </span>
                  <span className={styles.number}>
                    <span className={styles.label}>Gemiddeld </span>
                    <strong>{average === null ? '–' : formatAverage(average)}</strong>
                  </span>
                  <span className={styles.number}>
                    <span className={styles.label}>Beste ronde </span>
                    <strong>{best ?? '–'}</strong>
                  </span>
                </summary>
                {turns.length === 0 ? (
                  <p className={styles.empty}>Nog geen rondes gespeeld.</p>
                ) : (
                  <ul className={styles.turns}>
                    {turns.map((turn) => (
                      <li key={turn.round}>
                        <TurnScore turn={turn} name={name} editable={editable} />
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function TurnScore({ turn, name, editable }: { turn: Turn; name: string; editable?: boolean }) {
  const score = scoreTurn(turn.counts);
  const content = (
    <>
      <span className={styles.label}>Ronde {turn.round}</span>
      <strong>{score}</strong>
      <span className={styles.label} aria-hidden="true">
        {turn.counts.join(' · ')}
      </span>
    </>
  );
  if (editable) {
    return (
      <Link
        className={styles.turnLink}
        to={`/game/turn/${turn.round}/${turn.playerId}`}
        aria-label={`Verbeter ronde ${turn.round} van ${name}: ${score} punten`}
      >
        {content}
      </Link>
    );
  }
  return (
    <div className={styles.turn}>
      {content}
      <span className="visually-hidden">
        {GATE_VALUES.map((value, gate) => `${turn.counts[gate]} in poort ${value}`).join(', ')}
      </span>
    </div>
  );
}
