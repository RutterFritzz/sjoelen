import { Link } from 'react-router';
import { canDropRound, droppedTurn, findTurn, sortStandings, winnerIds } from '../domain/game';
import { playerName } from '../domain/players';
import { GATE_VALUES, scoreTurn } from '../domain/scoring';
import type { AppData, Game, SortBy, Turn } from '../domain/types';
import { formatAverage } from '../format';
import styles from './Scoreboard.module.css';
import ui from './ui.module.css';

interface Props {
  data: AppData;
  game: Game;
  sortBy: SortBy;
  onSort: (sortBy: SortBy) => void;
  /** All rounds are in: number the players and mark the winners of this sorting. */
  complete?: boolean;
  /** Turns become links to correct them. */
  editable?: boolean;
  activePlayerId?: string;
  /** Lets players drop their worst round, or count it again. */
  onToggleDrop?: (playerId: string) => void;
}

export function Scoreboard({
  data,
  game,
  sortBy,
  onSort,
  complete,
  editable,
  activePlayerId,
  onToggleDrop,
}: Props) {
  const winners = complete ? winnerIds(game, sortBy) : [];
  const severalPlayers = game.playerIds.length > 1;
  const showRank = complete && severalPlayers;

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
          const dropped = droppedTurn(game, playerId);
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
                  {dropped && <span className={styles.droppedNote}>Slechtste ronde telt niet mee</span>}
                </summary>
                {turns.length === 0 ? (
                  <p className={styles.empty}>Nog geen rondes gespeeld.</p>
                ) : (
                  <ul className={styles.turns}>
                    {turns.map((turn) => (
                      <li key={turn.round}>
                        <TurnScore
                          turn={turn}
                          name={name}
                          editable={editable}
                          dropped={turn === dropped}
                        />
                      </li>
                    ))}
                  </ul>
                )}
                {onToggleDrop && canDropRound(game) && (
                  <div className={styles.drop}>
                    <button type="button" className={ui.secondary} onClick={() => onToggleDrop(playerId)}>
                      {dropped ? 'Slechtste ronde weer meetellen' : 'Slechtste ronde schrappen'}
                    </button>
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ol>
    </>
  );
}

interface TurnScoreProps {
  turn: Turn;
  name: string;
  editable?: boolean;
  dropped: boolean;
}

function TurnScore({ turn, name, editable, dropped }: TurnScoreProps) {
  const score = scoreTurn(turn.counts);
  const content = (
    <>
      <span className={styles.label}>Ronde {turn.round}</span>
      {dropped ? <s>{score}</s> : <strong>{score}</strong>}
      <span className={styles.label} aria-hidden="true">
        {turn.counts.join(' · ')}
      </span>
      {dropped && <span className={styles.label}>Telt niet</span>}
    </>
  );
  if (editable) {
    return (
      <Link
        className={styles.turnLink}
        to={`/game/turn/${turn.round}/${turn.playerId}`}
        aria-label={`Verbeter ronde ${turn.round} van ${name}: ${score} punten${dropped ? ', telt niet mee' : ''}`}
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
