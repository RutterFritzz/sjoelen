import { CollectedPhotos } from '../components/CollectedPhotos';
import { ImportBackup } from '../components/ImportBackup';
import { Screen } from '../components/Screen';
import ui from '../components/ui.module.css';
import { isInstalled } from '../installed';
import { useAppState } from '../state/AppState';
import { exportBackup } from '../storage/backup';

export function Settings() {
  const { data } = useAppState();
  return (
    <Screen title="Instellingen" back={{ to: '/', label: 'Start' }}>
      <section className={ui.card}>
        <h2>Back-up</h2>
        <p>
          Alles staat alleen op dit apparaat. Raak je het kwijt of wis je je browsergegevens, dan zijn je
          scores weg. Bewaar daarom af en toe een back-up.
        </p>
        <div className={ui.actions}>
          <button type="button" className={ui.primary} onClick={() => void exportBackup(data)}>
            Back-up maken
          </button>
          <ImportBackup />
        </div>
      </section>

      <CollectedPhotos />

      <section className={ui.card}>
        <h2>Op je beginscherm zetten</h2>
        {isInstalled() ? (
          <p>De app is geïnstalleerd en werkt ook zonder internet.</p>
        ) : (
          <>
            <p>
              Doe dit voordat je spelers toevoegt. De geïnstalleerde app ziet niet altijd wat je in de
              browser hebt ingevuld.
            </p>
            <p>
              <strong>iPhone (Safari):</strong> tik op de deelknop en kies ‘Zet op beginscherm’.
            </p>
            <p>
              <strong>Android (Chrome):</strong> open het menu met de drie puntjes en kies ‘App
              installeren’ of ‘Toevoegen aan startscherm’.
            </p>
          </>
        )}
      </section>

      <p className={ui.muted}>Versie {__APP_VERSION__}</p>
    </Screen>
  );
}
