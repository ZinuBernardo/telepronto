import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorScreen } from './components/EditorScreen';
import { GalleryScreen } from './components/GalleryScreen';
import { HomeScreen } from './components/HomeScreen';
import { LandingPage } from './components/LandingPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RecorderScreen } from './components/RecorderScreen';
import { ReviewScreen } from './components/ReviewScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { UpdatePromptModal } from './components/UpdatePromptModal';
import { useAppUpdate } from './hooks/useAppUpdate';
import type { Recording, ScreenRoute, Script, Settings } from './types/telepronto';
import { isAndroidDevice, isNativeAndroidApp, isStandalonePWA } from './utils/appVersion';
import { PT_COPY, type ScriptTemplate } from './utils/copy';
import {
  deleteVideoBlob,
  loadRecordingMeta,
  loadScripts,
  loadSettings,
  loadVideoBlob,
  saveRecordingMeta,
  saveScripts,
  saveSettings,
  saveVideoBlob,
} from './utils/storage';
import { DEFAULT_SETTINGS, generateId, sanitizeSettings } from './utils/teleprompter';

function shouldSkipLanding(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeAndroidApp()) return true;
  if (isStandalonePWA()) return true;
  // Android web users must download and install the APK rather than running in browser
  if (isAndroidDevice()) return false;
  const { pathname, search } = window.location;
  if (pathname === '/app' || pathname.startsWith('/app/')) return true;
  if (search.includes('app=1') || search.includes('empty=1')) return true;
  return false;
}

export default function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => !shouldSkipLanding());
  const [route, setRoute] = useState<ScreenRoute>('home');
  const [scripts, setScripts] = useState<Script[]>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('empty=1')) {
      return [];
    }
    return loadScripts();
  });
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [recordings, setRecordings] = useState<Recording[]>(() => loadRecordingMeta());

  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [isNewScript, setIsNewScript] = useState(false);
  const [activeRecordingId, setActiveRecordingId] = useState<string | null>(null);
  const [activeBlob, setActiveBlob] = useState<Blob | null>(null);
  const [savedFromBackground, setSavedFromBackground] = useState(false);

  const blobUrlsRef = useRef<Map<string, string>>(new Map());
  const blobCacheRef = useRef<Map<string, Blob>>(new Map());
  const appUpdate = useAppUpdate(showLanding);

  useEffect(() => {
    saveScripts(scripts);
  }, [scripts]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveRecordingMeta(recordings);
  }, [recordings]);

  useEffect(() => {
    const onPopState = () => {
      setShowLanding(!shouldSkipLanding());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleOpenApp = useCallback(() => {
    setShowLanding(false);
    setRoute('home');
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/app')) {
      window.history.pushState(null, '', '/app');
    }
  }, []);

  // Cleanup allocated ObjectURLs on unmount
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const getOrCreateBlobUrl = useCallback((id: string, blob: Blob): string => {
    const existing = blobUrlsRef.current.get(id);
    if (existing) return existing;
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.set(id, url);
    blobCacheRef.current.set(id, blob);
    return url;
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => sanitizeSettings({ ...prev, ...patch }));
  }, []);

  const handleResetSettings = useCallback(() => {
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  const handleCreateScript = useCallback(() => {
    const now = Date.now();
    const fresh: Script = {
      id: generateId('script'),
      title: '',
      body: '',
      createdAt: now,
      updatedAt: now,
    };
    setScripts((prev) => [fresh, ...prev]);
    setActiveScriptId(fresh.id);
    setIsNewScript(true);
    setRoute('editor');
  }, []);

  const handleCreateFromTemplate = useCallback((template: ScriptTemplate) => {
    const now = Date.now();
    const fresh: Script = {
      id: generateId('script'),
      title: template.title,
      body: template.body,
      createdAt: now,
      updatedAt: now,
    };
    setScripts((prev) => [fresh, ...prev]);
    setActiveScriptId(fresh.id);
    setIsNewScript(true);
    setRoute('editor');
  }, []);

  const handleEditScript = useCallback((scriptId: string) => {
    setActiveScriptId(scriptId);
    setIsNewScript(false);
    setRoute('editor');
  }, []);

  const handleRecordScript = useCallback((scriptId: string) => {
    setActiveScriptId(scriptId);
    setRoute('recorder');
  }, []);

  const handleUpdateActiveScript = useCallback(
    (patch: Partial<Pick<Script, 'title' | 'body'>>) => {
      if (!activeScriptId) return;
      const now = Date.now();
      setScripts((prev) =>
        prev.map((item) =>
          item.id === activeScriptId
            ? {
                ...item,
                ...patch,
                updatedAt: now,
              }
            : item,
        ),
      );
    },
    [activeScriptId],
  );

  const handleDuplicateScript = useCallback((scriptId: string) => {
    setScripts((prev) => {
      const target = prev.find((item) => item.id === scriptId);
      if (!target) return prev;
      const now = Date.now();
      const baseTitle = target.title.trim() || PT_COPY.home.untitled;
      const copy: Script = {
        id: generateId('script'),
        title: `${baseTitle}${PT_COPY.home.copySuffix}`,
        body: target.body,
        createdAt: now,
        updatedAt: now,
      };
      return [copy, ...prev];
    });
  }, []);

  const handleDeleteScript = useCallback((scriptId: string) => {
    setScripts((prev) => prev.filter((item) => item.id !== scriptId));
    setActiveScriptId((prev) => (prev === scriptId ? null : prev));
  }, []);

  const handleImportScripts = useCallback(
    (incoming: Script[]): number => {
      const existingIds = new Set(scripts.map((s) => s.id));
      const unique = incoming.filter((item) => !existingIds.has(item.id));
      if (unique.length === 0) return 0;
      setScripts((prev) => {
        const ids = new Set(prev.map((s) => s.id));
        const toAdd = incoming.filter((item) => !ids.has(item.id));
        return toAdd.length > 0 ? [...toAdd, ...prev] : prev;
      });
      return unique.length;
    },
    [scripts],
  );

  const handleBackFromEditor = useCallback(() => {
    // Discard completely empty brand-new draft so Home list stays clean
    if (isNewScript && activeScriptId) {
      setScripts((prev) => {
        const target = prev.find((item) => item.id === activeScriptId);
        if (target && !target.title.trim() && !target.body.trim()) {
          return prev.filter((item) => item.id !== activeScriptId);
        }
        return prev;
      });
    }
    setIsNewScript(false);
    setRoute('home');
  }, [activeScriptId, isNewScript]);

  const handleRecordingComplete = useCallback(
    (payload: {
      blob: Blob;
      mimeType: string;
      durationSec: number;
      isDemoPreview: boolean;
      savedFromBackground: boolean;
    }) => {
      const currentScript = scripts.find((s) => s.id === activeScriptId);
      const id = generateId('rec');
      const blobUrl = payload.blob.size > 0 ? getOrCreateBlobUrl(id, payload.blob) : undefined;
      const newRecording: Recording = {
        id,
        scriptId: currentScript?.id ?? '',
        scriptTitle: currentScript?.title.trim() || PT_COPY.home.untitled,
        durationSec: payload.durationSec,
        mimeType: payload.mimeType,
        createdAt: Date.now(),
        isDemoPreview: payload.isDemoPreview,
        blobUrl,
      };

      setRecordings((prev) => [newRecording, ...prev].slice(0, 24));
      setActiveRecordingId(id);
      setActiveBlob(payload.blob.size > 0 ? payload.blob : null);
      setSavedFromBackground(payload.savedFromBackground);
      setRoute('review');

      if (payload.blob.size > 0) {
        saveVideoBlob(id, payload.blob).catch(() => {});
      }
    },
    [activeScriptId, getOrCreateBlobUrl, scripts],
  );

  const handleOpenRecording = useCallback(
    async (recordingId: string) => {
      const target = recordings.find((r) => r.id === recordingId);
      if (!target) return;
      setSavedFromBackground(false);
      setActiveRecordingId(recordingId);
      setActiveScriptId(target.scriptId || activeScriptId);

      const cached = blobCacheRef.current.get(recordingId);
      if (cached) {
        const url = getOrCreateBlobUrl(recordingId, cached);
        setRecordings((prev) => prev.map((r) => (r.id === recordingId ? { ...r, blobUrl: url } : r)));
        setActiveBlob(cached);
        setRoute('review');
        return;
      }

      const loaded = await loadVideoBlob(recordingId);
      if (loaded) {
        const url = getOrCreateBlobUrl(recordingId, loaded);
        setRecordings((prev) => prev.map((r) => (r.id === recordingId ? { ...r, blobUrl: url } : r)));
        setActiveBlob(loaded);
      } else {
        setActiveBlob(null);
      }
      setRoute('review');
    },
    [activeScriptId, getOrCreateBlobUrl, recordings],
  );

  const handleDeleteActiveRecording = useCallback(() => {
    if (!activeRecordingId) return;
    const url = blobUrlsRef.current.get(activeRecordingId);
    if (url) {
      URL.revokeObjectURL(url);
      blobUrlsRef.current.delete(activeRecordingId);
    }
    blobCacheRef.current.delete(activeRecordingId);
    deleteVideoBlob(activeRecordingId).catch(() => {});
    setRecordings((prev) => prev.filter((item) => item.id !== activeRecordingId));
    setActiveRecordingId(null);
    setActiveBlob(null);
    setRoute('home');
  }, [activeRecordingId]);

  const handleMixedVideo = useCallback(
    (payload: {
      blob: Blob;
      mimeType: string;
      durationSec: number;
      musicLabel: string;
    }) => {
      if (!activeRecordingId) return;
      const oldUrl = blobUrlsRef.current.get(activeRecordingId);
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        blobUrlsRef.current.delete(activeRecordingId);
      }
      const newUrl = URL.createObjectURL(payload.blob);
      blobUrlsRef.current.set(activeRecordingId, newUrl);
      blobCacheRef.current.set(activeRecordingId, payload.blob);

      setActiveBlob(payload.blob);
      setRecordings((prev) =>
        prev.map((item) =>
          item.id === activeRecordingId
            ? {
                ...item,
                mimeType: payload.mimeType,
                durationSec: payload.durationSec,
                hasBackgroundMusic: true,
                musicLabel: payload.musicLabel,
                blobUrl: newUrl,
              }
            : item,
        ),
      );
      saveVideoBlob(activeRecordingId, payload.blob).catch(() => {});
    },
    [activeRecordingId],
  );

  const handleDeleteRecordings = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    for (const id of ids) {
      const url = blobUrlsRef.current.get(id);
      if (url) {
        URL.revokeObjectURL(url);
        blobUrlsRef.current.delete(id);
      }
      blobCacheRef.current.delete(id);
      deleteVideoBlob(id).catch(() => {});
    }
    setRecordings((prev) => prev.filter((item) => !idSet.has(item.id)));
    if (activeRecordingId && idSet.has(activeRecordingId)) {
      setActiveRecordingId(null);
      setActiveBlob(null);
    }
  }, [activeRecordingId]);

  const activeScript = scripts.find((s) => s.id === activeScriptId) ?? null;
  const activeRecording = recordings.find((r) => r.id === activeRecordingId) ?? null;

  let screen = (
    <HomeScreen
      scripts={scripts}
      recordings={recordings}
      settings={settings}
      onCreateScript={handleCreateScript}
      onCreateFromTemplate={handleCreateFromTemplate}
      onEditScript={handleEditScript}
      onRecordScript={handleRecordScript}
      onDuplicateScript={handleDuplicateScript}
      onDeleteScript={handleDeleteScript}
      onOpenRecording={handleOpenRecording}
      onOpenGallery={() => setRoute('gallery')}
      onOpenSettings={() => setRoute('settings')}
    />
  );

  if (route === 'editor' && activeScript) {
    screen = (
      <EditorScreen
        script={activeScript}
        isNew={isNewScript}
        settings={settings}
        onUpdate={handleUpdateActiveScript}
        onBack={handleBackFromEditor}
        onRecord={() => setRoute('recorder')}
      />
    );
  } else if (route === 'recorder' && activeScript) {
    screen = (
      <RecorderScreen
        script={activeScript}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onClose={() => setRoute('editor')}
        onRecordingComplete={handleRecordingComplete}
      />
    );
  } else if (route === 'review' && activeRecording) {
    screen = (
      <ReviewScreen
        recording={activeRecording}
        blob={activeBlob}
        savedFromBackground={savedFromBackground}
        onBack={() => setRoute('home')}
        onOpenGallery={() => setRoute('gallery')}
        onRecordAgain={() => {
          if (activeScript) {
            setRoute('recorder');
          } else {
            setRoute('home');
          }
        }}
        onDelete={handleDeleteActiveRecording}
        onMixedVideo={handleMixedVideo}
      />
    );
  } else if (route === 'gallery') {
    screen = (
      <GalleryScreen
        recordings={recordings}
        onBack={() => setRoute('home')}
        onOpenRecording={handleOpenRecording}
        onDeleteRecordings={handleDeleteRecordings}
      />
    );
  } else if (route === 'settings') {
    screen = (
      <SettingsScreen
        scripts={scripts}
        onImportScripts={handleImportScripts}
        settings={settings}
        onUpdate={handleUpdateSettings}
        onReset={handleResetSettings}
        onBack={() => setRoute('home')}
        currentBuildId={appUpdate.currentBuildId}
        updateCheckStatus={appUpdate.checkStatus}
        onCheckForUpdates={() => appUpdate.checkForUpdates(true)}
      />
    );
  }

  if (showLanding) {
    return (
      <>
        <LandingPage onOpenApp={handleOpenApp} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      {screen}
      <OfflineIndicator />
      <UpdatePromptModal
        open={appUpdate.updateAvailable && route !== 'recorder'}
        isUpdating={appUpdate.isUpdating}
        remoteVersion={appUpdate.remoteVersion}
        remoteSizeMb={appUpdate.remoteSizeMb}
        downloadProgress={appUpdate.downloadProgress}
        permissionNeeded={appUpdate.permissionNeeded}
        errorMessage={appUpdate.errorMessage}
        onUpdateNow={appUpdate.applyUpdate}
        onDismiss={appUpdate.dismissUpdate}
      />
    </>
  );
}
