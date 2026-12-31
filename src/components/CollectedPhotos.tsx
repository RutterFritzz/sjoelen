import { useCallback, useEffect, useState } from 'react';
import { plural } from '../format';
import { shareOrDownload } from '../storage/backup';
import { deletePhotos, photoCount, photosZip } from '../storage/photos';
import { BetaBadge } from './BetaBadge';
import { ConfirmDialog } from './ConfirmDialog';
import ui from './ui.module.css';

/** Lets the user take the counted photos off the device, or delete them. */
export function CollectedPhotos() {
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const attempt = useCallback(async (action: () => Promise<unknown>) => {
    setFailed(false);
    try {
      await action();
      setCount(await photoCount());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => void attempt(async () => undefined), [attempt]);

  return (
    <section className={ui.card}>
      <h2>
        Tellen met camera <BetaBadge />
      </h2>
      <p>
        De camera telt nog vaak verkeerd. Als je een beurt met een foto opslaat, bewaart de app die foto met
        de juiste aantallen. Daarmee kan het tellen beter worden. De foto’s blijven op dit apparaat totdat je
        ze zelf deelt, en zitten niet in de back-up.
      </p>
      {count !== null && <p>{plural(count, 'foto', 'foto’s')} bewaard</p>}
      {failed && (
        <p role="alert" className={ui.error}>
          De foto’s kunnen niet worden gelezen of bewaard.
        </p>
      )}
      {count !== null && count > 0 && (
        <div className={ui.actions}>
          <button
            type="button"
            className={ui.secondary}
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              await attempt(async () => shareOrDownload(await photosZip()));
              setExporting(false);
            }}
          >
            {exporting ? 'Bezig…' : 'Foto’s exporteren'}
          </button>
          <button type="button" className={ui.dangerQuiet} onClick={() => setDeleting(true)}>
            Foto’s verwijderen
          </button>
        </div>
      )}
      {deleting && (
        <ConfirmDialog
          title="Foto’s verwijderen?"
          confirmLabel="Verwijderen"
          danger
          onCancel={() => setDeleting(false)}
          onConfirm={() => {
            setDeleting(false);
            void attempt(deletePhotos);
          }}
        >
          <p>
            {plural(count ?? 0, 'foto wordt', 'foto’s worden')} van dit apparaat gewist. Dit kan niet ongedaan
            worden gemaakt. Je scores blijven bewaard.
          </p>
        </ConfirmDialog>
      )}
    </section>
  );
}
