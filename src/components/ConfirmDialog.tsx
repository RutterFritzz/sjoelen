import { useEffect, useId, useRef, type ReactNode } from 'react';
import ui from './ui.module.css';

interface Props {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Render this only while the question is open. */
export function ConfirmDialog({ title, children, confirmLabel, danger, onConfirm, onCancel }: Props) {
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
      className={ui.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className={ui.actions}>
        <button type="button" className={danger ? ui.danger : ui.primary} onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button type="button" className={ui.secondary} onClick={onCancel}>
          Annuleren
        </button>
      </div>
    </dialog>
  );
}
