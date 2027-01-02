import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { startLive, type Live, type LiveCount, type LiveView } from '../camera/live';
import { GATE_VALUES } from '../domain/scoring';
import { BetaBadge } from './BetaBadge';
import { Outline } from './BoxPhoto';
import styles from './CameraCount.module.css';
import { FullScreenDialog } from './FullScreenDialog';
import ui from './ui.module.css';

interface Props {
  onPhoto: (photo: Blob) => void;
  /** The user accepts the counts of the live view. */
  onLive: (count: LiveCount) => void;
  onChooseFile: () => void;
  onCancel: () => void;
}

const MESSAGES = {
  starting: 'Camera starten…',
  ready: 'Ga aan de speelkant staan en breng de hele bak met de vier poorten in beeld.',
  found: 'Bak gevonden. Houd je telefoon stil, dan telt de app steeds opnieuw.',
  noLive: 'Live tellen lukt niet op dit apparaat. Maak een foto, dan telt de app die.',
  refused:
    'De app mag de camera niet gebruiken. Geef toestemming in de instellingen van je telefoon of browser, of kies een foto.',
  missing: 'De camera kan niet worden geopend. Kies een foto die je al hebt gemaakt.',
};

/**
 * Takes the photo inside the app. Switching to the phone's own camera app can make Android close
 * this app, and then the photo is lost. Meanwhile it counts live.
 */
export function CameraDialog({ onPhoto, onLive, onChooseFile, onCancel }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const live = useRef<Live>(null);
  const [view, setView] = useState<LiveView | null>(null);
  const [status, setStatus] = useState<keyof typeof MESSAGES>('starting');
  const failed = status === 'refused' || status === 'missing';
  const message = status === 'ready' && view?.corners ? 'found' : status;

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          // The counter knows photos in 4:3, which is also the widest view of most phones.
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 2048 },
            height: { ideal: 1536 },
            aspectRatio: { ideal: 4 / 3 },
          },
        });
        if (closed) return stop();
        // Happens when another app takes over the camera.
        stream.getVideoTracks()[0]!.onended = () => setStatus('missing');
        video.current!.srcObject = stream;
        await video.current!.play();
        if (!closed) setStatus('ready');
      } catch (error) {
        stop();
        if (!closed) setStatus((error as Error).name === 'NotAllowedError' ? 'refused' : 'missing');
      }
    };
    void start();
    return () => {
      closed = true;
      stop();
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready') return;
    try {
      live.current = startLive(video.current!, setView, () => setStatus('noLive'));
    } catch {
      setStatus('noLive');
    }
    return () => {
      live.current?.stop();
      live.current = null;
      setView(null);
    };
  }, [status]);

  const accept = () => {
    const count = live.current?.take();
    if (count) onLive(count);
  };

  const takePhoto = () => {
    const { videoWidth, videoHeight } = video.current!;
    const canvas = document.createElement('canvas');
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    canvas.getContext('2d')!.drawImage(video.current!, 0, 0);
    // Browsers save a photo very slowly while the live view keeps them busy.
    live.current?.stop();
    canvas.toBlob((photo) => (photo ? onPhoto(photo) : setStatus('missing')), 'image/jpeg', 0.95);
  };

  return (
    <FullScreenDialog title={<>Foto van de bak <BetaBadge /></>} onCancel={onCancel}>
      <p role="status" className={failed ? ui.error : undefined}>
        {MESSAGES[message]}
      </p>
      <div
        className={`${styles.stage} ${styles.live}`}
        hidden={failed}
        style={view ? ({ aspectRatio: `${view.width} / ${view.height}`, '--ratio': view.width / view.height } as CSSProperties) : undefined}
      >
        <video ref={video} muted playsInline aria-label="Beeld van de camera" />
        {view?.corners && (
          <svg viewBox={`0 0 ${view.width} ${view.height}`} aria-hidden="true">
            <Outline corners={view.corners} />
          </svg>
        )}
      </div>
      {status === 'ready' && (
        <dl className={styles.votes}>
          {GATE_VALUES.map((value, gate) => (
            <div key={value} data-steady={view?.vote?.steady[gate] ?? false}>
              <dt>Poort {value}</dt>
              <dd>{view?.vote?.counts[gate] ?? '–'}</dd>
              {view?.vote && <dd>{view.vote.steady[gate] ? 'steeds gelijk' : 'wisselt nog'}</dd>}
            </div>
          ))}
        </dl>
      )}
      <div className={ui.actions}>
        {status === 'ready' && (
          <button type="button" className={ui.primary} disabled={!view?.vote} onClick={accept}>
            Aantallen overnemen
          </button>
        )}
        {!failed && (
          <button
            type="button"
            className={status === 'noLive' ? ui.primary : ui.secondary}
            disabled={status === 'starting'}
            onClick={takePhoto}
          >
            Foto maken
          </button>
        )}
        <button type="button" className={failed ? ui.primary : ui.secondary} onClick={onChooseFile}>
          Foto kiezen
        </button>
        <button type="button" className={ui.secondary} onClick={onCancel}>
          Annuleren
        </button>
      </div>
    </FullScreenDialog>
  );
}
