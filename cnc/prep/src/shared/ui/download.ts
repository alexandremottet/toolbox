import { downloadText as platformText } from '@toolbox/platform';

export function downloadBytes(filename: string, bytes: Uint8Array, type: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const downloadText = platformText;

/** File-name safe version of a user label. */
export const safeName = (s: string, fallback = 'prepa'): string => s.replace(/[\\/:*?"<>|]+/g, '_').trim() || fallback;
