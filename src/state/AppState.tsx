import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { emptyData, type AppData } from '../domain/types';
import { UnreadableData } from '../screens/UnreadableData';
import { load, onExternalChange, save, type LoadResult } from '../storage/storage';
import { reducer, type Action } from './reducer';
import ui from '../components/ui.module.css';

interface AppState {
  data: AppData;
  /** Applies and saves a change. Returns false, changing nothing, when it could not be saved. */
  apply: (action: Action) => boolean;
}

const AppStateContext = createContext<AppState | null>(null);

export function useAppState(): AppState {
  const state = useContext(AppStateContext);
  if (!state) throw new Error('useAppState needs an AppStateProvider');
  return state;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState<LoadResult>(load);
  const [saveFailed, setSaveFailed] = useState(false);
  // Holds the newest data, so two changes in one event build on each other.
  const latest = useRef(loaded);

  const show = useCallback((result: LoadResult) => {
    latest.current = result;
    setLoaded(result);
  }, []);

  useEffect(() => onExternalChange(() => show(load())), [show]);

  const apply = useCallback(
    (action: Action) => {
      const current = latest.current.kind === 'ok' ? latest.current.data : emptyData();
      const next = reducer(current, action);
      if (next === current) return true;
      const saved = save(next);
      setSaveFailed(!saved);
      if (saved) show({ kind: 'ok', data: next });
      return saved;
    },
    [show],
  );

  const data = useMemo(() => (loaded.kind === 'ok' ? loaded.data : emptyData()), [loaded]);
  const state = useMemo(() => ({ data, apply }), [data, apply]);

  return (
    <AppStateContext value={state}>
      {(saveFailed || loaded.kind === 'blocked') && (
        <p className={ui.saveError} role="alert">
          Opslaan is niet gelukt. De opslag van je browser is vol of geblokkeerd. Maak ruimte vrij of
          sta opslag toe, en probeer het opnieuw.
        </p>
      )}
      {loaded.kind === 'unreadable' ? (
        <UnreadableData raw={loaded.raw} reason={loaded.reason} />
      ) : (
        children
      )}
    </AppStateContext>
  );
}
