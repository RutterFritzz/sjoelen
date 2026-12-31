import type { AppData } from '../domain/types';

export function backupFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `sjoelen-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function exportBackup(data: AppData): Promise<void> {
  return shareOrDownload(
    new File([JSON.stringify(data, null, 2)], backupFileName(new Date()), { type: 'application/json' }),
  );
}

/** Uses the share menu on phones that accept the file, and a normal download everywhere else. */
export async function shareOrDownload(file: File): Promise<void> {
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
