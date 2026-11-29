import type { LogoChoice } from '@toolbox/comptes-core';

const SIZE = 96;

async function toPngDataUrl(source: Blob): Promise<string> {
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.min(SIZE / bitmap.width, SIZE / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
  return canvas.toDataURL('image/png');
}

/** Embed a remote image as a small data URL; fall back to a link when CORS forbids reading it. */
export async function logoFromUrl(url: string, source: string): Promise<LogoChoice> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(String(res.status));
    return { kind: 'data', value: await toPngDataUrl(await res.blob()), source };
  } catch {
    return { kind: 'url', value: url, source };
  }
}

export const logoFromBlob = async (blob: Blob, source: string): Promise<LogoChoice> => ({
  kind: 'data',
  value: await toPngDataUrl(blob),
  source,
});
