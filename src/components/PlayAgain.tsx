import { Link } from 'react-router';
import type { Game } from '../domain/types';
import type { NewGameDefaults } from '../screens/NewGame';
import ui from './ui.module.css';

export function PlayAgain({ game }: { game: Game }) {
  const defaults: NewGameDefaults = { playerIds: game.playerIds, roundCount: game.roundCount };
  return (
    <Link className={ui.primary} to="/new" state={defaults}>
      Nog een keer
    </Link>
  );
}
