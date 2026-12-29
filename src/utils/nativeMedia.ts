import { isNativeAndroidApp } from './appVersion';

/**
 * Bridge to the Android native plugin `TeleProntoMedia` (MediaExportPlugin.java,
 * injected by .github/workflows/build-apk.yml). Android WebView cannot download
 * `blob:` URLs nor use the Web Share API, so exports must go through native code
 * (MediaStore for the gallery, ACTION_SEND for sharing).
 */

export interface NativeShareFile {
  blob: Blob;
  fileName: string;
  mimeType: string;
}

interface NativeMediaPlugin {
  writeChunk(options: {
    token: string;
    data: string;
    append: boolean;
  }): Promise<{ bytes?: number }>;
  saveToGallery(options: {
    token: string;
    fileName: string;
    mimeType: string;
  }): Promise<{ saved?: boolean; uri?: string }>;
  shareFiles(options: {
    files: Array<{ token: string; fileName: string; mimeType: string }>;
    title?: string;
  }): Promise<{ shared?: boolean }>;
}

/** Raw bytes sent per bridge call (base64 makes each call ~683 KB). */
const CHUNK_BYTES = 512 * 1024;

export function normalizeVideoMimeType(mimeType: string | undefined | null): string {
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  if (!base) return 'video/mp4';
  return base;
}

function getNativeMediaPlugin(): NativeMediaPlugin | null {
  if (typeof window === 'undefined') return null;
  if (!isNativeAndroidApp()) return null;
  const win = window as Window & {
    Capacitor?: {
      Plugins?: {
        TeleProntoMedia?: NativeMediaPlugin;
      };
    };
  };
  const plugin = win.Capacitor?.Plugins?.TeleProntoMedia;
  if (!plugin || typeof plugin.writeChunk !== 'function') return null;
  return plugin;
}

export function isNativeMediaExportAvailable(): boolean {
  return getNativeMediaPlugin() !== null;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const step = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    for (let j = 0; j < slice.length; j += 1) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

async function uploadBlobToNative(
  plugin: NativeMediaPlugin,
  blob: Blob,
): Promise<string> {
  const token = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  let offset = 0;
  while (offset < blob.size) {
    const end = Math.min(offset + CHUNK_BYTES, blob.size);
    const buffer = await blob.slice(offset, end).arrayBuffer();
    await plugin.writeChunk({
      token,
      data: arrayBufferToBase64(buffer),
      append: offset > 0,
    });
    offset = end;
  }
  return token;
}

/** Saves the video to the device gallery (album "TelePronto"). Native Android only. */
export async function saveBlobToGalleryNative(
  blob: Blob,
  fileName: string,
  mimeType: string,
): Promise<boolean> {
  const plugin = getNativeMediaPlugin();
  if (!plugin || !blob || blob.size === 0) return false;
  const token = await uploadBlobToNative(plugin, blob);
  const result = await plugin.saveToGallery({
    token,
    fileName,
    mimeType: normalizeVideoMimeType(mimeType || blob.type),
  });
  return Boolean(result?.saved);
}

/** Opens the Android share sheet with one or more videos. Native Android only. */
export async function shareBlobsNative(
  files: NativeShareFile[],
  title: string,
): Promise<boolean> {
  const plugin = getNativeMediaPlugin();
  if (!plugin) return false;
  const usable = files.filter((item) => item.blob && item.blob.size > 0);
  if (usable.length === 0) return false;

  const uploaded: Array<{ token: string; fileName: string; mimeType: string }> = [];
  for (const item of usable) {
    const token = await uploadBlobToNative(plugin, item.blob);
    uploaded.push({
      token,
      fileName: item.fileName,
      mimeType: normalizeVideoMimeType(item.mimeType || item.blob.type),
    });
  }

  const result = await plugin.shareFiles({ files: uploaded, title });
  return Boolean(result?.shared);
}
