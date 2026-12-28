import { useRegisterSW } from 'virtual:pwa-register/react';
import ui from './ui.module.css';

export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className={ui.update} role="status">
      <p>Er is een nieuwe versie.</p>
      <button type="button" className={ui.primary} onClick={() => void updateServiceWorker(true)}>
        Bijwerken
      </button>
      <button type="button" className={ui.secondary} onClick={() => setNeedRefresh(false)}>
        Later
      </button>
    </div>
  );
}
