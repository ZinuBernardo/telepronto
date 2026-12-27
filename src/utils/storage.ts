import type { Recording, Script, Settings } from '../types/telepronto';
import { createSeedScripts } from './copy';
import { DEFAULT_SETTINGS, sanitizeSettings } from './teleprompter';

const SCRIPTS_KEY = 'telepronto.v1.scripts';
const SETTINGS_KEY = 'telepronto.v1.settings';
const RECORDINGS_KEY = 'telepronto.v1.recordings';
const SEEDED_KEY = 'telepronto.v1.seeded';

const IDB_NAME = 'telepronto_media_v1';
const IDB_STORE = 'video_blobs';
const IDB_VERSION = 1;

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadScripts(): Script[] {
  if (!canUseStorage()) return createSeedScripts();
  try {
    const raw = window.localStorage.getItem(SCRIPTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is Script =>
            item &&
            typeof item.id === 'string' &&
            typeof item.title === 'string' &&
            typeof item.body === 'string' &&
            typeof item.createdAt === 'number' &&
            typeof item.updatedAt === 'number',
        );
      }
    }
    const alreadySeeded = window.localStorage.getItem(SEEDED_KEY) === '1';
    if (!alreadySeeded) {
      const seeded = createSeedScripts();
      saveScripts(seeded);
      window.localStorage.setItem(SEEDED_KEY, '1');
      return seeded;
    }
    return [];
  } catch {
    return createSeedScripts();
  }
}

export function saveScripts(scripts: Script[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(SCRIPTS_KEY, JSON.stringify(scripts));
    window.localStorage.setItem(SEEDED_KEY, '1');
  } catch {
    // Armazenamento cheio ou indisponível: não interromper o utilizador
  }
}

export function loadSettings(): Settings {
  if (!canUseStorage()) return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignorar falha de escrita em modo privado restrito
  }
}

export function loadRecordingMeta(): Recording[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(RECORDINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 24).map((item) => ({
      id: String(item.id),
      scriptId: String(item.scriptId ?? ''),
      scriptTitle: String(item.scriptTitle ?? 'Sem título'),
      durationSec: Number(item.durationSec ?? 0),
      mimeType: String(item.mimeType ?? 'video/webm'),
      createdAt: Number(item.createdAt ?? Date.now()),
      isDemoPreview: Boolean(item.isDemoPreview),
      hasBackgroundMusic: Boolean(item.hasBackgroundMusic),
      musicLabel: typeof item.musicLabel === 'string' ? item.musicLabel : undefined,
    }));
  } catch {
    return [];
  }
}

export function saveRecordingMeta(recordings: Recording[]): void {
  if (!canUseStorage()) return;
  try {
    const clean = recordings.slice(0, 24).map(({ blobUrl: _unused, ...rest }) => rest);
    window.localStorage.setItem(RECORDINGS_KEY, JSON.stringify(clean));
  } catch {
    // Ignorar falha de quota
  }
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveVideoBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openMediaDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadVideoBlob(id: string): Promise<Blob | null> {
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteVideoBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function exportScriptsBackupJson(scripts: Script[]): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      scripts,
    },
    null,
    2,
  );
}

export function parseImportedScriptsBackup(
  rawText: string,
  filename: string,
  generateId: (prefix?: string) => string,
): Script[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];
  const now = Date.now();

  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.scripts) ? parsed.scripts : [];
      const valid = list
        .filter(
          (item: unknown): item is Partial<Script> =>
            Boolean(item && typeof item === 'object' && typeof (item as Script).body === 'string'),
        )
        .map((item: Partial<Script>) => ({
          id: typeof item.id === 'string' && item.id.trim() ? item.id : generateId('script'),
          title: typeof item.title === 'string' ? item.title : '',
          body: String(item.body ?? ''),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
        }));
      if (valid.length > 0) return valid;
    } catch {
      // Fallback to treating file as plain text script
    }
  }

  const baseName = filename.replace(/\.(txt|md|json)$/i, '').replace(/[_-]+/g, ' ').trim();
  return [
    {
      id: generateId('script'),
      title: baseName || 'Roteiro importado',
      body: trimmed,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

