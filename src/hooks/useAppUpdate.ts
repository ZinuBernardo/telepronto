import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  isIOSDevice,
  isNativeAndroidApp,
  isNewerBuildAvailable,
  normalizeBuildId,
  type RemoteVersionPayload,
} from '../utils/appVersion';

declare const __APP_BUILD_ID__: string;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const GITHUB_LATEST_RELEASE_API = 'https://api.github.com/repos/ZinuBernardo/telepronto/releases/latest';

type NativeUpdaterPlugin = {
  downloadAndInstall: (options: { url: string }) => Promise<{ status?: string; apkReady?: boolean }>;
  installCachedApk?: () => Promise<{ status?: string }>;
  addListener?: (
    eventName: 'progress',
    cb: (data: { percent?: number }) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
};

function getNativeUpdaterPlugin(): NativeUpdaterPlugin | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & {
    Capacitor?: {
      Plugins?: {
        TeleProntoUpdater?: NativeUpdaterPlugin;
      };
    };
  };
  return win.Capacitor?.Plugins?.TeleProntoUpdater ?? null;
}

export type UpdateCheckStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'offline';

export interface UseAppUpdateResult {
  currentBuildId: string;
  remoteVersion: string | null;
  remoteSizeMb: string | null;
  updateAvailable: boolean;
  isUpdating: boolean;
  downloadProgress: number | null;
  permissionNeeded: boolean;
  errorMessage: string | null;
  checkStatus: UpdateCheckStatus;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export function useAppUpdate(autoApply = false): UseAppUpdateResult {
  const isNative = isNativeAndroidApp();
  const isIOS = isIOSDevice();
  const [versionMismatch, setVersionMismatch] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [remoteApkUrl, setRemoteApkUrl] = useState<string | null>(null);
  const [remoteSizeMb, setRemoteSizeMb] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);
  const [permissionNeeded, setPermissionNeeded] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const checkingRef = useRef(false);
  const autoAppliedRef = useRef(false);

  const {
    needRefresh: [swNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Register PWA Service Worker exclusively on iOS web browsers
    immediate: import.meta.env.PROD && !isNative && isIOS,
    onRegisteredSW(_swUrl, registration) {
      registrationRef.current = registration ?? null;
    },
    onRegisterError() {
      // Silencioso em ambientes sem suporte ou modo de desenvolvimento
    },
  });

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (checkingRef.current) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (manual) setCheckStatus('offline');
        return;
      }

      checkingRef.current = true;
      if (manual) {
        setCheckStatus('checking');
        setDismissed(false);
        setErrorMessage(null);
      }

      let foundUpdate = swNeedRefresh || versionMismatch;

      try {
        if (isNative) {
          const res = await fetch(GITHUB_LATEST_RELEASE_API, {
            cache: 'no-store',
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (res.ok) {
            const release = (await res.json()) as {
              tag_name?: string;
              assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
            };
            const tag = normalizeBuildId(release?.tag_name);
            const assets = Array.isArray(release?.assets) ? release.assets : [];
            const apk = assets.find(
              (a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
            );
            if (apk?.browser_download_url && isNewerBuildAvailable(CURRENT_BUILD_ID, tag)) {
              setVersionMismatch(true);
              setRemoteVersion(tag);
              setRemoteApkUrl(apk.browser_download_url);
              if (typeof apk.size === 'number' && apk.size > 0) {
                setRemoteSizeMb((apk.size / 1048576).toFixed(1));
              }
              setDismissed(false);
              foundUpdate = true;
            }
          }
        } else {
          if (registrationRef.current) {
            await registrationRef.current.update().catch(() => {});
            if (registrationRef.current.waiting) {
              foundUpdate = true;
            }
          }

          const res = await fetch(`/version.json?t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache' },
          });
          if (res.ok) {
            const payload = (await res.json()) as RemoteVersionPayload;
            if (isNewerBuildAvailable(CURRENT_BUILD_ID, payload.version)) {
              setVersionMismatch(true);
              setRemoteVersion(normalizeBuildId(payload.version));
              setDismissed(false);
              foundUpdate = true;
            }
          }
        }

        if (manual) {
          setCheckStatus(foundUpdate ? 'available' : 'up-to-date');
        }
      } catch {
        if (manual) {
          setCheckStatus(foundUpdate ? 'available' : 'offline');
        }
      } finally {
        checkingRef.current = false;
      }
    },
    [isNative, swNeedRefresh, versionMismatch],
  );

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };
    const handleOnline = () => {
      void checkForUpdates(false);
    };

    const intervalId = window.setInterval(() => {
      void checkForUpdates(false);
    }, UPDATE_CHECK_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleOnline);
    window.addEventListener('online', handleOnline);

    // Primeira verificação após o arranque (imediata no site, discreta na app)
    const initialTimer = window.setTimeout(
      () => {
        void checkForUpdates(false);
      },
      autoApply ? 400 : 3500,
    );

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(initialTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleOnline);
      window.removeEventListener('online', handleOnline);
    };
  }, [autoApply, checkForUpdates]);

  const applyUpdate = useCallback(async () => {
    setErrorMessage(null);

    if (isNative) {
      const plugin = getNativeUpdaterPlugin();
      if (!remoteApkUrl) return;

      if (!plugin) {
        // Fallback para APKs antigos gerados antes do atualizador interno
        window.location.href = remoteApkUrl;
        return;
      }

      setIsUpdating(true);
      let listenerHandle: { remove: () => Promise<void> } | null = null;
      try {
        if (permissionNeeded && typeof plugin.installCachedApk === 'function') {
          const retry = await plugin.installCachedApk();
          if (retry?.status === 'installer_opened') {
            setPermissionNeeded(false);
            setIsUpdating(false);
            return;
          }
        }

        setDownloadProgress(0);
        if (typeof plugin.addListener === 'function') {
          listenerHandle = await plugin.addListener('progress', (data) => {
            if (typeof data?.percent === 'number') {
              setDownloadProgress(Math.max(0, Math.min(100, Math.round(data.percent))));
            }
          });
        }

        const result = await plugin.downloadAndInstall({ url: remoteApkUrl });
        if (result?.status === 'permission_required') {
          setPermissionNeeded(true);
        } else {
          setPermissionNeeded(false);
        }
      } catch {
        setErrorMessage('Não foi possível transferir a atualização agora. Tenta novamente.');
      } finally {
        if (listenerHandle) {
          await listenerHandle.remove().catch(() => {});
        }
        setDownloadProgress(null);
        setIsUpdating(false);
      }
      return;
    }

    setIsUpdating(true);
    try {
      if (swNeedRefresh || registrationRef.current?.waiting) {
        await updateServiceWorker(true);
      }
    } catch {
      // Fallback para recarga direta caso o SW já tenha sido substituído
    } finally {
      window.location.reload();
    }
  }, [isNative, permissionNeeded, remoteApkUrl, swNeedRefresh, updateServiceWorker]);

  useEffect(() => {
    if (!import.meta.env.PROD || !autoApply || isNative) return;
    if (!swNeedRefresh && !versionMismatch) return;
    if (autoAppliedRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const targetKey = remoteVersion || 'sw-update';
    try {
      const lastApplied = window.sessionStorage.getItem('telepronto_auto_reloaded');
      if (lastApplied === targetKey) return;
      window.sessionStorage.setItem('telepronto_auto_reloaded', targetKey);
    } catch {
      // sessionStorage pode estar bloqueado; prossegue protegido por ref
    }

    autoAppliedRef.current = true;
    void applyUpdate();
  }, [applyUpdate, autoApply, isNative, remoteVersion, swNeedRefresh, versionMismatch]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
    setErrorMessage(null);
  }, []);

  const updateAvailable = (swNeedRefresh || versionMismatch) && !dismissed;

  return {
    currentBuildId: CURRENT_BUILD_ID,
    remoteVersion,
    remoteSizeMb,
    updateAvailable,
    isUpdating,
    downloadProgress,
    permissionNeeded,
    errorMessage,
    checkStatus: remoteVersion && checkStatus === 'up-to-date' ? 'available' : checkStatus,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
  };
}
