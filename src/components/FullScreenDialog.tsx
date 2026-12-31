import { useEffect, useId, useRef, type ReactNode } from 'react';
import styles from './CameraCount.module.css';

interface Props {
  title: ReactNode;
  children: ReactNode;
  onCancel: () => void;
}

/** Render this only while it is open. */
export function FullScreenDialog({ title, children, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}
