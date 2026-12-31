import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ImportBackup } from '../components/ImportBackup';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { emptyData } from '../domain/types';
import { useAppState } from '../state/AppState';
import { shareOrDownload } from '../storage/backup';

interface Props {
  raw: string;
  reason: 'invalid' | 'newer';
}

/** Replaces the whole app while the stored data can't be read, so it is never overwritten by accident. */
export function UnreadableData({ raw, reason }: Props) {
  const { apply } = useAppState();
  const [resetting, setResetting] = useState(false);

  return (
    <Screen title="Je gegevens zijn niet te lezen">
      <p>
        {reason === 'newer'
          ? 'Ze zijn gemaakt met een nieuwere versie van de app. Sluit de app, open hem opnieuw en werk hem bij.'
          : 'De opgeslagen gegevens zijn beschadigd. Er is niets overschreven.'}
      </p>
      <div className={ui.actions}>
        <button
          type="button"
          className={ui.primary}
          onClick={() =>
              void shareOrDownload(
                new File([raw], 'sjoelen-backup-onleesbaar.json', { type: 'application/json' }),
              )
            }
        >
          Gegevens downloaden
        </button>
        <ImportBackup replacesUnreadable />
        <button type="button" className={ui.dangerQuiet} onClick={() => setResetting(true)}>
          Opnieuw beginnen
        </button>
      </div>
      {resetting && (
        <ConfirmDialog
          title="Opnieuw beginnen?"
          confirmLabel="Alles wissen"
          danger
          onCancel={() => setResetting(false)}
          onConfirm={() => {
            if (!apply({ type: 'replaceAll', data: emptyData() })) setResetting(false);
          }}
        >
          <p>Alle spelers en spellen op dit apparaat worden gewist. Dit kan niet ongedaan worden gemaakt.</p>
        </ConfirmDialog>
      )}
    </Screen>
  );
}
