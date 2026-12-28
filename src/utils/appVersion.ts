export interface RemoteVersionPayload {
  version?: unknown;
  builtAt?: unknown;
  apkUrl?: unknown;
}

export function normalizeBuildId(buildId: unknown): string {
  if (typeof buildId !== 'string') return '';
  return buildId.trim().replace(/^v/i, '');
}

const TIMESTAMP_VERSION_RE = /^(\d{4})\.(\d{2})\.(\d{2})-(\d{4})$/;

export function isNewerBuildAvailable(currentBuildId: string, remoteBuildId: unknown): boolean {
  const current = normalizeBuildId(currentBuildId);
  const remote = normalizeBuildId(remoteBuildId);
  if (!current || !remote || current === 'dev') return false;
  if (remote === current) return false;

  const curMatch = current.match(TIMESTAMP_VERSION_RE);
  const remMatch = remote.match(TIMESTAMP_VERSION_RE);
  if (curMatch && remMatch) {
    // Both follow YYYY.MM.DD-HHMM UTC format — compare chronologically to avoid downgrades
    const curKey = `${curMatch[1]}${curMatch[2]}${curMatch[3]}${curMatch[4]}`;
    const remKey = `${remMatch[1]}${remMatch[2]}${remMatch[3]}${remMatch[4]}`;
    return remKey > curKey;
  }

  return remote !== current;
}

export function formatBuildLabel(buildId: string): string {
  const clean = normalizeBuildId(buildId);
  if (!clean || clean === 'dev') return 'desenvolvimento';
  return clean;
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function') {
    return win.Capacitor.isNativePlatform() && win.Capacitor.getPlatform?.() === 'android';
  }
  return window.location.protocol === 'capacitor:';
}

export function isIOSDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // Modern iPadOS reports Macintosh in UA with multi-touch support
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function isAndroidDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return window.matchMedia?.('(display-mode: standalone)').matches === true;
}
