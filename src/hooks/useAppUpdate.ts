import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isNewerBuildAvailable, type RemoteVersionPayload } from '../utils/appVersion';

declare const __APP_BUILD_ID__: string;

const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;

export type UpdateCheckStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'offline';

export interface UseAppUpdateResult {
  currentBuildId: string;
  updateAvailable: boolean;
  isUpdating: boolean;
  checkStatus: UpdateCheckStatus;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  applyUpdate: () => Promise<void>;
  dismissUpdate: () => void;
}

export function useAppUpdate(autoApply = false): UseAppUpdateResult {
  const [versionMismatch, setVersionMismatch] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const checkingRef = useRef(false);
  const autoAppliedRef = useRef(false);

  const {
    needRefresh: [swNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: import.meta.env.PROD,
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
      }

      let foundUpdate = swNeedRefresh || versionMismatch;

      try {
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
            setRemoteVersion(String(payload.version));
            setDismissed(false);
            foundUpdate = true;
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
    [swNeedRefresh, versionMismatch],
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
  }, [swNeedRefresh, updateServiceWorker]);

  useEffect(() => {
    if (!import.meta.env.PROD || !autoApply) return;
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
  }, [applyUpdate, autoApply, remoteVersion, swNeedRefresh, versionMismatch]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const updateAvailable = (swNeedRefresh || versionMismatch) && !dismissed;

  return {
    currentBuildId: CURRENT_BUILD_ID,
    updateAvailable,
    isUpdating,
    checkStatus: remoteVersion && checkStatus === 'up-to-date' ? 'available' : checkStatus,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
  };
}
