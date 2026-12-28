import { useRef, useState } from 'react';
import { activePlayers } from '../domain/players';
import type { AppData } from '../domain/types';
import { plural } from '../format';
import { useAppState } from '../state/AppState';
import { parseAppData } from '../storage/parse';
import { ConfirmDialog } from './ConfirmDialog';
import ui from './ui.module.css';

function describe(data: AppData): string {
  const players = plural(activePlayers(data).length, 'speler', 'spelers');
  const games = plural(data.games.length, 'gespeeld spel', 'gespeelde spellen');
  return `${players} en ${games}${data.currentGame ? ', plus een spel dat nog loopt' : ''}`;
}

export function ImportBackup({ replacesUnreadable = false }: { replacesUnreadable?: boolean }) {
  const { data, apply } = useAppState();
  const fileInput = useRef<HTMLInputElement>(null);
  const [incoming, setIncoming] = useState<AppData | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const read = async (file: File) => {
    setMessage(null);
    let text: string;
    try {
      text = await file.text();
    } catch {
      return setMessage({ text: 'Dit bestand kan niet worden gelezen.', isError: true });
    }
    const result = parseAppData(text);
    if (result.ok) return setIncoming(result.data);
    setMessage({
      text:
        result.reason === 'newer'
          ? 'Deze back-up komt uit een nieuwere versie van de app. Werk de app eerst bij. Er is niets veranderd.'
          : 'Dit is geen geldige back-up van deze app. Er is niets veranderd.',
      isError: true,
    });
  };

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="backup-file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      <button type="button" className={ui.secondary} onClick={() => fileInput.current!.click()}>
        Back-up terugzetten
      </button>
      {message && (
        <p role="status" className={message.isError ? ui.error : undefined}>
          {message.text}
        </p>
      )}
      {incoming && (
        <ConfirmDialog
          title="Alles vervangen?"
          confirmLabel="Vervangen"
          danger
          onCancel={() => setIncoming(null)}
          onConfirm={() => {
            if (apply({ type: 'replaceAll', data: incoming })) {
              setMessage({ text: 'De back-up is teruggezet.', isError: false });
            }
            setIncoming(null);
          }}
        >
          <p>
            <strong>Je raakt kwijt:</strong>{' '}
            {replacesUnreadable ? 'de onleesbare gegevens op dit apparaat' : describe(data)}.
          </p>
          <p>
            <strong>Je krijgt terug:</strong> {describe(incoming)}.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
