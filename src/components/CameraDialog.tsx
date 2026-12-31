import { useEffect, useRef, useState } from 'react';
import { BetaBadge } from './BetaBadge';
import styles from './CameraCount.module.css';
import { FullScreenDialog } from './FullScreenDialog';
import ui from './ui.module.css';

interface Props {
  onPhoto: (photo: Blob) => void;
  onChooseFile: () => void;
  onCancel: () => void;
}

const MESSAGES = {
  starting: 'Camera starten…',
  ready: 'Ga aan de speelkant staan en zorg dat de hele bak met de vier poorten in beeld is.',
  refused:
    'De app mag de camera niet gebruiken. Geef toestemming in de instellingen van je telefoon of browser, of kies een foto.',
  missing: 'De camera kan niet worden geopend. Kies een foto die je al hebt gemaakt.',
};

/**
 * Takes the photo inside the app. Switching to the phone's own camera app can make Android close
 * this app, and then the photo is lost.
 */
export function CameraDialog({ onPhoto, onChooseFile, onCancel }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<keyof typeof MESSAGES>('starting');
  const failed = status === 'refused' || status === 'missing';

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

  const takePhoto = () => {
    const { videoWidth, videoHeight } = video.current!;
    const canvas = document.createElement('canvas');
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    canvas.getContext('2d')!.drawImage(video.current!, 0, 0);
    canvas.toBlob((photo) => (photo ? onPhoto(photo) : setStatus('missing')), 'image/jpeg', 0.95);
  };

  return (
    <FullScreenDialog title={<>Foto van de bak <BetaBadge /></>} onCancel={onCancel}>
      <p role="status" className={failed ? ui.error : undefined}>
        {MESSAGES[status]}
      </p>
      <video ref={video} className={styles.camera} hidden={failed} muted playsInline aria-label="Beeld van de camera" />
      <div className={ui.actions}>
        {!failed && (
          <button type="button" className={ui.primary} disabled={status !== 'ready'} onClick={takePhoto}>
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
