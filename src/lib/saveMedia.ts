import { getMediaBlob, type MediaMeta } from '../store/media';

/** The extension a saved file should have, from its type, when its name has none. */
const EXTENSIONS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
};

/** A file name that survives being saved: no slashes, and an extension. */
export function saveFileName(item: Pick<MediaMeta, 'name' | 'type' | 'kind'>): string {
  const base = (item.name || (item.kind === 'video' ? 'clip' : 'photo')).replace(/[\\/:*?"<>|]+/g, '-').trim() || 'matchday';
  if (/\.[A-Za-z0-9]{2,5}$/.test(base)) return base;
  const ext = EXTENSIONS[item.type];
  return ext ? `${base}.${ext}` : base;
}

export type SaveResult = 'shared' | 'downloaded' | 'cancelled';

/**
 * Gets a photo or clip off the app and onto the phone. Where the browser can
 * share files (iPhone and Android) it opens the share sheet, which has "Save
 * Video" / "Save Image" and Files; elsewhere it downloads the file.
 */
export async function saveMediaToDevice(item: MediaMeta): Promise<SaveResult> {
  const blob = await getMediaBlob(item.id);
  if (!blob) throw new Error('That file is no longer on this phone.');
  const name = saveFileName(item);
  const file = new File([blob], name, { type: item.type || blob.type });

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Anything else (a browser that refuses): fall through to a download.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'downloaded';
}
