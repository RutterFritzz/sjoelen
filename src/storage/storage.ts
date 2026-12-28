import { emptyData, type AppData } from '../domain/types';
import { parseAppData } from './parse';

/**
 * The only module that touches localStorage. Every GitHub Pages site under one account shares
 * the same localStorage, so never use another key here and never call localStorage.clear().
 */
export const STORAGE_KEY = 'sjoelen:data';

export type LoadResult =
  | { kind: 'ok'; data: AppData }
  | { kind: 'unreadable'; raw: string; reason: 'invalid' | 'newer' }
  | { kind: 'blocked' };

export function load(): LoadResult {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { kind: 'blocked' };
  }
  if (raw === null) return { kind: 'ok', data: emptyData() };
  const result = parseAppData(raw);
  return result.ok
    ? { kind: 'ok', data: result.data }
    : { kind: 'unreadable', raw, reason: result.reason };
}

/** Returns false when storage is full or blocked. */
export function save(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    return false;
  }
  // Ask the browser not to clear the data by itself. It may refuse; that is harmless.
  void navigator.storage?.persist?.().catch(() => undefined);
  return true;
}

/** Calls back when another tab changed the data. */
export function onExternalChange(callback: () => void): () => void {
  const listener = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) callback();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}
