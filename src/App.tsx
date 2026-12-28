import { Navigate, Route, Routes } from 'react-router';
import { EditTurn } from './screens/EditTurn';
import { History } from './screens/History';
import { HistoryDetail } from './screens/HistoryDetail';
import { Home } from './screens/Home';
import { NewGame } from './screens/NewGame';
import { Players } from './screens/Players';
import { Result } from './screens/Result';
import { ScoreEntry } from './screens/ScoreEntry';
import { Settings } from './screens/Settings';
import { AppStateProvider } from './state/AppState';

export function App() {
  return (
    <AppStateProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/new" element={<NewGame />} />
        <Route path="/game" element={<ScoreEntry />} />
        <Route path="/game/turn/:round/:playerId" element={<EditTurn />} />
        <Route path="/result/:gameId" element={<Result />} />
        <Route path="/history" element={<History />} />
        <Route path="/history/:gameId" element={<HistoryDetail />} />
        <Route path="/players" element={<Players />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppStateProvider>
  );
}
