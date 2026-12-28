import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { PlayAgain } from '../components/PlayAgain';
import { Scoreboard } from '../components/Scoreboard';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { canDropRound, nextTurn } from '../domain/game';
import { MAX_ROUNDS, type SortBy } from '../domain/types';
import { resultTitle } from '../format';
import { useAppState } from '../state/AppState';

/** First the check step of the unfinished game; after confirming, the final result. */
export function Result() {
  const { data, apply } = useAppState();
  const { gameId } = useParams();
  // Only changes what is shown; the stored winner of a finished game stays the same.
  const [viewSort, setViewSort] = useState<SortBy | null>(null);

  const finished = data.games.find((game) => game.id === gameId);
  if (finished) {
    const sortBy = viewSort ?? finished.winBy;
    return (
      <Screen key="finished" title={resultTitle(data, finished, sortBy)} back={{ to: '/', label: 'Start' }}>
        <Scoreboard data={data} game={finished} sortBy={sortBy} onSort={setViewSort} complete />
        <PlayAgain game={finished} />
      </Screen>
    );
  }

  const game = data.currentGame;
  if (game?.id !== gameId || !game) return <Navigate to="/" replace />;
  if (nextTurn(game)) return <Navigate to="/game" replace />;

  return (
    <Screen key="check" title="Klopt de uitslag?" back={{ to: '/', label: 'Start' }}>
      {game.playerIds.length > 1 && <p>Wie bovenaan staat, wint. Met de sortering kies je waarop.</p>}
      <p>
        Tik op een speler om een ronde te verbeteren
        {canDropRound(game) && ' of de slechtste ronde te schrappen'}. Na het afronden kan dat niet meer.
      </p>
      <Scoreboard
        data={data}
        game={game}
        sortBy={game.winBy}
        onSort={(winBy) => apply({ type: 'setWinBy', winBy })}
        complete
        editable
        onToggleDrop={(playerId) => apply({ type: 'toggleDropWorst', playerId })}
      />
      <button
        type="button"
        className={ui.primary}
        onClick={() => apply({ type: 'finishGame', now: new Date().toISOString() })}
      >
        Klopt, spel afronden
      </button>
      {game.roundCount < MAX_ROUNDS && (
        <button type="button" className={ui.secondary} onClick={() => apply({ type: 'addRound' })}>
          Extra ronde spelen
        </button>
      )}
    </Screen>
  );
}
