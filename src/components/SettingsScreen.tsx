import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  MessageCircle,
  Mic,
  RefreshCw,
  RotateCcw,
  Square,
  Upload,
} from 'lucide-react';
import type { UpdateCheckStatus } from '../hooks/useAppUpdate';
import type {
  CountdownDuration,
  PermissionStateLabel,
  Script,
  Settings,
  VideoQuality,
} from '../types/telepronto';
import { formatBuildLabel } from '../utils/appVersion';
import { COLOR_FILTER_PRESETS, getColorFilterPreset } from '../utils/colorFilters';
import { PT_COPY, WHATSAPP_FEEDBACK_URL } from '../utils/copy';
import { exportScriptsBackupJson, parseImportedScriptsBackup } from '../utils/storage';
import {
  DEFAULT_SETTINGS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
  OPACITY_MAX,
  OPACITY_MIN,
  SPEED_MAX,
  SPEED_MIN,
  generateId,
} from '../utils/teleprompter';
import { PWAInstallButton } from './PWAInstallButton';
import { isIOSDevice } from '../utils/appVersion';

interface SettingsScreenProps {
  scripts: Script[];
  onImportScripts: (incoming: Script[]) => number;
  settings: Settings;
  onUpdate: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onBack: () => void;
  currentBuildId?: string;
  updateCheckStatus?: UpdateCheckStatus;
  onCheckForUpdates?: () => void;
}

const COUNTDOWN_OPTIONS: CountdownDuration[] = [3, 5, 10];
const QUALITY_OPTIONS: VideoQuality[] = ['1080p', '720p'];

function mapPermLabel(state: PermissionStateLabel): string {
  switch (state) {
    case 'granted':
      return PT_COPY.settings.permGranted;
    case 'denied':
      return PT_COPY.settings.permDenied;
    case 'prompt':
      return PT_COPY.settings.permPrompt;
    default:
      return PT_COPY.settings.permUnknown;
  }
}

export function SettingsScreen({
  scripts,
  onImportScripts,
  settings,
  onUpdate,
  onReset,
  onBack,
  currentBuildId = 'dev',
  updateCheckStatus = 'idle',
  onCheckForUpdates,
}: SettingsScreenProps) {
  const [cameraPerm, setCameraPerm] = useState<PermissionStateLabel>('unknown');
  const [micPerm, setMicPerm] = useState<PermissionStateLabel>('unknown');
  const [checkingPerms, setCheckingPerms] = useState(false);

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [testingMic, setTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestError, setMicTestError] = useState<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);
  const micTimeoutRef = useRef<number | null>(null);

  const stopMicTest = useCallback(() => {
    if (micRafRef.current !== null) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micTimeoutRef.current !== null) {
      window.clearTimeout(micTimeoutRef.current);
      micTimeoutRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setTestingMic(false);
    setMicLevel(0);
  }, []);

  const handleToggleMicTest = async () => {
    if (testingMic) {
      stopMicTest();
      return;
    }
    setMicTestError(null);
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      setMicTestError('Teste de microfone indisponível neste navegador.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        setMicTestError('Áudio em tempo real indisponível neste navegador.');
        return;
      }

      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicPerm('granted');
      setTestingMic(true);

      const readLevel = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const centered = (data[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const scaled = Math.min(100, Math.round(rms * 280));
        setMicLevel(scaled);
        micRafRef.current = window.requestAnimationFrame(readLevel);
      };

      micRafRef.current = window.requestAnimationFrame(readLevel);
      micTimeoutRef.current = window.setTimeout(() => {
        stopMicTest();
      }, 6000);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicPerm('denied');
        setMicTestError('Permissão recusada. Ative o microfone nas definições do telefone.');
      } else {
        setMicTestError('Não foi possível detetar um microfone neste dispositivo.');
      }
      stopMicTest();
    }
  };

  const queryPermissions = useCallback(async () => {
    try {
      if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return;
      const [camRes, micRes] = await Promise.allSettled([
        navigator.permissions.query({ name: 'camera' as PermissionName }),
        navigator.permissions.query({ name: 'microphone' as PermissionName }),
      ]);
      if (camRes.status === 'fulfilled') setCameraPerm(camRes.value.state);
      if (micRes.status === 'fulfilled') setMicPerm(micRes.value.state);
    } catch {
      // Alguns navegadores não suportam query
    }
  }, []);

  useEffect(() => {
    queryPermissions();
    return () => stopMicTest();
  }, [queryPermissions, stopMicTest]);

  const handleRequestPermissions = async () => {
    setCheckingPerms(true);
    try {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraPerm('unknown');
        setMicPerm('unknown');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setCameraPerm('granted');
      setMicPerm('granted');
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraPerm('denied');
        setMicPerm('denied');
      } else {
        await queryPermissions();
      }
    } finally {
      setCheckingPerms(false);
    }
  };

  const handleExportScripts = () => {
    const json = exportScriptsBackupJson(scripts);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `telepronto-roteiros-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setBackupMessage(
      `${scripts.length} ${scripts.length === 1 ? 'roteiro exportado' : 'roteiros exportados'}.`,
    );
  };

  const handleImportScriptsFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedScriptsBackup(text, file.name, generateId);
      if (parsed.length === 0) {
        setBackupMessage('Não foram encontrados roteiros neste ficheiro.');
        return;
      }
      const addedCount = onImportScripts(parsed);
      setBackupMessage(
        addedCount > 0
          ? `${addedCount} ${addedCount === 1 ? 'roteiro importado' : 'roteiros importados'} com sucesso.`
          : 'Estes roteiros já existem neste telefone.',
      );
    } catch {
      setBackupMessage('Não foi possível ler este ficheiro.');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F6F5F2] text-[#151716] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 w-full border-b border-[#E3E1DB] bg-[#F6F5F2] pt-safe">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-2 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            aria-label={PT_COPY.settings.back}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[12px] px-3 text-[16px] font-semibold text-[#151716] hover:bg-[#ECEAE4] cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span>{PT_COPY.settings.title}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            aria-label={PT_COPY.settings.resetDefaults}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[12px] px-3 text-[13.5px] font-medium text-[#5F6360] hover:bg-[#ECEAE4] hover:text-[#151716] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Repor</span>
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 space-y-5 px-4 py-5 pb-12 sm:px-6">
        {/* Default Teleprompter Values */}
        <section className="rounded-[14px] border border-[#E3E1DB] bg-white p-5">
          <h1 className="text-[18px] font-semibold text-[#151716]">
            {PT_COPY.settings.defaultsHeading}
          </h1>

          <div className="mt-5 space-y-5">
            <div>
              <div className="flex items-center justify-between text-[14.5px]">
                <label htmlFor="pref-speed" className="font-medium text-[#151716]">
                  {PT_COPY.settings.speed}
                </label>
                <span className="font-medium text-[#5F6360] tabular-nums">
                  {settings.speed} {PT_COPY.recorder.speedUnit}
                </span>
              </div>
              <input
                id="pref-speed"
                type="range"
                min={SPEED_MIN}
                max={SPEED_MAX}
                step={5}
                value={settings.speed}
                onChange={(e) => onUpdate({ speed: Number(e.target.value) })}
                className="tp-slider mt-3 w-full bg-[#E3E1DB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[14.5px]">
                <label htmlFor="pref-font-size" className="font-medium text-[#151716]">
                  {PT_COPY.settings.fontSize}
                </label>
                <span className="font-medium text-[#5F6360] tabular-nums">
                  {settings.fontSize} px
                </span>
              </div>
              <input
                id="pref-font-size"
                type="range"
                min={FONT_SIZE_MIN}
                max={FONT_SIZE_MAX}
                step={1}
                value={settings.fontSize}
                onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                className="tp-slider mt-3 w-full bg-[#E3E1DB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[14.5px]">
                <label htmlFor="pref-opacity" className="font-medium text-[#151716]">
                  {PT_COPY.settings.opacity}
                </label>
                <span className="font-medium text-[#5F6360] tabular-nums">
                  {Math.round(settings.overlayOpacity * 100)}%
                </span>
              </div>
              <input
                id="pref-opacity"
                type="range"
                min={Math.round(OPACITY_MIN * 100)}
                max={Math.round(OPACITY_MAX * 100)}
                step={1}
                value={Math.round(settings.overlayOpacity * 100)}
                onChange={(e) => onUpdate({ overlayOpacity: Number(e.target.value) / 100 })}
                className="tp-slider mt-3 w-full bg-[#E3E1DB]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-[14.5px]">
                <label htmlFor="pref-height" className="font-medium text-[#151716]">
                  {PT_COPY.settings.overlayHeight}
                </label>
                <span className="font-medium text-[#5F6360] tabular-nums">
                  {settings.overlayHeight}%
                </span>
              </div>
              <input
                id="pref-height"
                type="range"
                min={HEIGHT_MIN}
                max={HEIGHT_MAX}
                step={1}
                value={settings.overlayHeight}
                onChange={(e) => onUpdate({ overlayHeight: Number(e.target.value) })}
                className="tp-slider mt-3 w-full bg-[#E3E1DB]"
              />
            </div>

            <div className="border-t border-[#E3E1DB] pt-5 space-y-5">
              <div>
                <span className="text-[14.5px] font-medium text-[#151716]">
                  {PT_COPY.settings.mode}
                </span>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-[12px] bg-[#ECEAE4] p-1">
                  <button
                    type="button"
                    onClick={() => onUpdate({ mode: 'near-lens' })}
                    aria-pressed={settings.mode === 'near-lens'}
                    className={`min-h-[48px] rounded-[10px] px-2 text-[14px] transition-colors cursor-pointer ${
                      settings.mode === 'near-lens'
                        ? 'bg-white font-semibold text-[#151716]'
                        : 'font-medium text-[#5F6360] hover:text-[#151716]'
                    }`}
                  >
                    {PT_COPY.recorder.nearLens}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdate({ mode: 'fullscreen' })}
                    aria-pressed={settings.mode === 'fullscreen'}
                    className={`min-h-[48px] rounded-[10px] px-2 text-[14px] transition-colors cursor-pointer ${
                      settings.mode === 'fullscreen'
                        ? 'bg-white font-semibold text-[#151716]'
                        : 'font-medium text-[#5F6360] hover:text-[#151716]'
                    }`}
                  >
                    {PT_COPY.recorder.fullscreen}
                  </button>
                </div>
              </div>

              <div>
                <span className="text-[14.5px] font-medium text-[#151716]">
                  {PT_COPY.settings.countdown}
                </span>
                <div className="mt-2 grid grid-cols-3 gap-1 rounded-[12px] bg-[#ECEAE4] p-1">
                  {COUNTDOWN_OPTIONS.map((sec) => {
                    const active = settings.countdown === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onUpdate({ countdown: sec })}
                        aria-pressed={active}
                        className={`min-h-[48px] rounded-[10px] text-[14px] transition-colors cursor-pointer tabular-nums ${
                          active
                            ? 'bg-white font-semibold text-[#151716]'
                            : 'font-medium text-[#5F6360] hover:text-[#151716]'
                        }`}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="text-[14.5px] font-medium text-[#151716]">
                  {PT_COPY.settings.quality}
                </span>
                <div className="mt-2 grid grid-cols-2 gap-1 rounded-[12px] bg-[#ECEAE4] p-1">
                  {QUALITY_OPTIONS.map((q) => {
                    const active = settings.quality === q;
                    return (
                      <button
                        key={q}
                        type="button"
                        onClick={() => onUpdate({ quality: q })}
                        aria-pressed={active}
                        className={`min-h-[48px] rounded-[10px] text-[14px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-white font-semibold text-[#151716]'
                            : 'font-medium text-[#5F6360] hover:text-[#151716]'
                        }`}
                      >
                        {q}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#5F6360]">
                  {PT_COPY.settings.qualityHint}
                </p>
              </div>
            </div>

            {/* Color filter default */}
            <div className="border-t border-[#E3E1DB] pt-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14.5px] font-medium text-[#151716]">
                  Filtro de cor predefinido
                </span>
                <span className="text-[13px] text-[#5F6360]">
                  {getColorFilterPreset(settings.colorFilter).label}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COLOR_FILTER_PRESETS.map((preset) => {
                  const active = settings.colorFilter === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onUpdate({ colorFilter: preset.id })}
                      aria-pressed={active}
                      className={`flex min-h-[48px] items-center justify-between gap-2 rounded-[12px] border px-4 text-left text-[14px] transition-colors cursor-pointer sm:last:odd:col-span-2 ${
                        active
                          ? 'border-[#C4271B] bg-[#FBF0EF] font-semibold text-[#151716]'
                          : 'border-[#E3E1DB] bg-[#F6F5F2] font-medium text-[#151716] hover:bg-[#ECEAE4]'
                      }`}
                    >
                      <span className="truncate">{preset.label}</span>
                      {active && (
                        <Check className="h-4 w-4 shrink-0 text-[#C4271B]" strokeWidth={2} aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
              {settings.colorFilter !== 'original' && (
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[13px] text-[#5F6360]">
                    <label htmlFor="pref-color-intensity">Intensidade do filtro</label>
                    <span className="tabular-nums font-medium text-[#151716]">
                      {settings.colorFilterIntensity}%
                    </span>
                  </div>
                  <input
                    id="pref-color-intensity"
                    type="range"
                    min={15}
                    max={100}
                    step={5}
                    value={settings.colorFilterIntensity}
                    onChange={(e) => onUpdate({ colorFilterIntensity: Number(e.target.value) })}
                    className="tp-slider mt-2 w-full bg-[#E3E1DB]"
                  />
                </div>
              )}
            </div>

            {/* Toggles */}
            <div className="border-t border-[#E3E1DB] pt-2 divide-y divide-[#E3E1DB]">
              <button
                type="button"
                role="switch"
                aria-checked={settings.showGrid}
                onClick={() => onUpdate({ showGrid: !settings.showGrid })}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 py-3 text-left cursor-pointer"
              >
                <div>
                  <span className="block text-[14.5px] font-medium text-[#151716]">
                    Grelha de enquadramento (3×3)
                  </span>
                  <span className="block text-[12.5px] text-[#5F6360]">
                    Apenas no ecrã; nunca entra no vídeo gravado.
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.showGrid ? 'bg-[#C4271B]' : 'bg-[#D6D3CB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.showGrid ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={settings.showEyeGuide}
                onClick={() => onUpdate({ showEyeGuide: !settings.showEyeGuide })}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 py-3 text-left cursor-pointer"
              >
                <div>
                  <span className="block text-[14.5px] font-medium text-[#151716]">
                    Guia de olhar na câmara
                  </span>
                  <span className="block text-[12.5px] text-[#5F6360]">
                    Linha suave e seta para a lente durante a gravação.
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.showEyeGuide ? 'bg-[#C4271B]' : 'bg-[#D6D3CB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.showEyeGuide ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={settings.mirrorText}
                onClick={() => onUpdate({ mirrorText: !settings.mirrorText })}
                className="flex min-h-[56px] w-full items-center justify-between gap-4 py-3 text-left cursor-pointer"
              >
                <div>
                  <span className="block text-[14.5px] font-medium text-[#151716]">
                    Espelhar texto (vidro)
                  </span>
                  <span className="block text-[12.5px] text-[#5F6360]">
                    Inverte o texto horizontalmente para suportes com vidro.
                  </span>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.mirrorText ? 'bg-[#C4271B]' : 'bg-[#D6D3CB]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.mirrorText ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Export & Import Scripts Backup */}
        <section className="rounded-[14px] border border-[#E3E1DB] bg-white p-5">
          <h2 className="text-[18px] font-semibold text-[#151716]">
            {PT_COPY.settings.offlineHeading}
          </h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5F6360]">
            {PT_COPY.settings.offlineText}
          </p>

          <input
            ref={backupInputRef}
            data-testid="import-backup-input"
            type="file"
            accept=".json,.txt,.md,application/json,text/plain"
            onChange={handleImportScriptsFile}
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
          />

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleExportScripts}
              data-testid="export-scripts-button"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] border border-[#E3E1DB] bg-[#F6F5F2] px-4 text-[14.5px] font-semibold text-[#151716] hover:bg-[#ECEAE4] cursor-pointer"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Exportar roteiros
            </button>

            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              data-testid="import-scripts-backup-button"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] border border-[#E3E1DB] bg-white px-4 text-[14.5px] font-semibold text-[#151716] hover:bg-[#F6F5F2] cursor-pointer"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              Importar roteiros
            </button>
          </div>

          {backupMessage && (
            <p role="status" className="mt-3 text-[13px] font-medium text-[#151716]">
              {backupMessage}
            </p>
          )}
        </section>

        {/* Permissions */}
        <section className="rounded-[14px] border border-[#E3E1DB] bg-white p-5">
          <h2 className="text-[18px] font-semibold text-[#151716]">
            {PT_COPY.settings.permissionsHeading}
          </h2>
          <div className="mt-3 divide-y divide-[#E3E1DB]">
            <div className="flex min-h-[48px] items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Camera className="h-5 w-5 text-[#5F6360]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[14.5px] font-medium text-[#151716]">
                  {PT_COPY.settings.cameraLabel}
                </span>
              </div>
              <span className="text-[13.5px] text-[#5F6360]">{mapPermLabel(cameraPerm)}</span>
            </div>
            <div className="flex min-h-[48px] items-center justify-between py-2">
              <div className="flex items-center gap-3">
                <Mic className="h-5 w-5 text-[#5F6360]" strokeWidth={1.75} aria-hidden="true" />
                <span className="text-[14.5px] font-medium text-[#151716]">
                  {PT_COPY.settings.micLabel}
                </span>
              </div>
              <span className="text-[13.5px] text-[#5F6360]">{mapPermLabel(micPerm)}</span>
            </div>
          </div>

          {(cameraPerm === 'denied' || micPerm === 'denied') && (
            <p className="mt-2 rounded-[12px] border border-[#C4271B]/30 bg-[#FBF0EF] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#151716]">
              Se recusou uma permissão, abra as definições do telemóvel → Navegador (Chrome/Safari) → Definições do site → Câmara e Microfone → Permitir.
            </p>
          )}

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleRequestPermissions}
              disabled={checkingPerms}
              className="inline-flex h-12 flex-1 items-center justify-center rounded-[14px] border border-[#E3E1DB] bg-[#F6F5F2] px-4 text-[14.5px] font-semibold text-[#151716] hover:bg-[#ECEAE4] cursor-pointer disabled:opacity-50"
            >
              {checkingPerms ? 'A verificar…' : PT_COPY.settings.requestPermissions}
            </button>

            <button
              type="button"
              onClick={handleToggleMicTest}
              data-testid="test-mic-button"
              className={`inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] border px-4 text-[14.5px] font-semibold transition-colors cursor-pointer ${
                testingMic
                  ? 'border-[#C4271B] bg-[#FBF0EF] text-[#C4271B]'
                  : 'border-[#E3E1DB] bg-white text-[#151716] hover:bg-[#F6F5F2]'
              }`}
            >
              {testingMic ? (
                <>
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  Parar teste
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  Testar microfone
                </>
              )}
            </button>
          </div>

          {testingMic && (
            <div className="mt-4 space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-[13px] text-[#5F6360]">
                <span>Fale agora para testar o volume</span>
                <span className="tabular-nums font-semibold text-[#151716]">{micLevel}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEAE4]">
                <div
                  className="h-full rounded-full bg-[#151716] transition-all duration-75"
                  style={{ width: `${Math.max(4, micLevel)}%` }}
                />
              </div>
            </div>
          )}

          {micTestError && (
            <p role="alert" className="mt-3 text-[13px] font-medium text-[#C4271B]">
              {micTestError}
            </p>
          )}
        </section>

        {/* Install & Updates */}
        <section className="rounded-[14px] border border-[#E3E1DB] bg-white p-5 space-y-5">
          {isIOSDevice() && (
            <div>
              <h2 className="text-[18px] font-semibold text-[#151716]">Instalar no iPhone</h2>
              <div className="mt-2">
                <PWAInstallButton variant="card" />
              </div>
            </div>
          )}

          <div className={isIOSDevice() ? 'border-t border-[#E3E1DB] pt-4' : ''}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-[#151716]">Atualizações da app</h3>
              <span className="text-[12.5px] text-[#5F6360] tabular-nums">
                Versão: {formatBuildLabel(currentBuildId)}
              </span>
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-[#5F6360]">
              Quando existir uma nova versão publicada, aparece um aviso a pedir para atualizar.
            </p>
            {onCheckForUpdates && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onCheckForUpdates}
                  disabled={updateCheckStatus === 'checking'}
                  data-testid="check-updates-button"
                  className="inline-flex h-12 items-center gap-2 rounded-[14px] border border-[#E3E1DB] bg-[#F6F5F2] px-4 text-[14px] font-semibold text-[#151716] hover:bg-[#ECEAE4] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  {updateCheckStatus === 'checking' ? 'A verificar…' : 'Verificar atualizações'}
                </button>

                {updateCheckStatus === 'up-to-date' && (
                  <span role="status" className="text-[13px] font-medium text-[#151716]">
                    Está na versão mais recente.
                  </span>
                )}
                {updateCheckStatus === 'available' && (
                  <span role="status" className="text-[13px] font-semibold text-[#C4271B]">
                    Nova atualização encontrada.
                  </span>
                )}
                {updateCheckStatus === 'offline' && (
                  <span role="status" className="text-[13px] text-[#5F6360]">
                    Sem internet para verificar agora.
                  </span>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Feedback via WhatsApp */}
        <section className="rounded-[14px] border border-[#E3E1DB] bg-white p-5">
          <h2 className="text-[18px] font-semibold text-[#151716]">Enviar opinião</h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5F6360]">
            Encontrou algum erro ou tem uma ideia para melhorar a app? Fale diretamente connosco pelo WhatsApp.
          </p>
          <a
            href={WHATSAPP_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="whatsapp-feedback-settings"
            className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[14px] border border-[#1E8E4E] bg-[#1E8E4E] px-4 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#177740] sm:w-auto sm:px-6"
          >
            <MessageCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            <span>Enviar opinião</span>
          </a>
        </section>

        <p className="text-center text-[12px] text-[#5F6360]">
          {PT_COPY.appName} · predefinição: {DEFAULT_SETTINGS.speed} ppm, {DEFAULT_SETTINGS.countdown}s
        </p>
      </main>
    </div>
  );
}
