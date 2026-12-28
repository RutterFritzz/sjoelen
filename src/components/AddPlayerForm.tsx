import { useId, useState } from 'react';
import { checkName } from '../domain/players';
import { newId } from '../id';
import { useAppState } from '../state/AppState';
import ui from './ui.module.css';

export function AddPlayerForm({ onAdded }: { onAdded?: (playerId: string) => void }) {
  const { data, apply } = useAppState();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const inputId = useId();

  const add = () => {
    const check = checkName(data.players, name);
    if (check.kind === 'empty') return setMessage({ text: 'Vul een naam in.', isError: true });
    if (check.kind === 'taken') {
      return setMessage({ text: 'Er is al een speler met deze naam.', isError: true });
    }
    const id = check.kind === 'removed' ? check.player.id : newId();
    if (!apply({ type: 'addPlayer', id, name })) return;
    setMessage(
      check.kind === 'removed'
        ? { text: `${check.player.name} is terug, met alle eerdere spellen.`, isError: false }
        : null,
    );
    setName('');
    onAdded?.(id);
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <label htmlFor={inputId}>Nieuwe speler</label>
      <div className={ui.inputRow}>
        <input
          id={inputId}
          className={ui.input}
          value={name}
          maxLength={30}
          autoComplete="off"
          placeholder="Naam"
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className={ui.secondary}>
          Toevoegen
        </button>
      </div>
      {message && (
        <p role="status" className={message.isError ? ui.error : undefined}>
          {message.text}
        </p>
      )}
    </form>
  );
}
