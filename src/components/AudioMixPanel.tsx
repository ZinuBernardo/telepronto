import { useEffect, useRef, useState } from 'react';
import { Music, Pause, Play, Upload, Volume2, X } from 'lucide-react';
import type { MusicTrackId } from '../types/telepronto';
import {
  BUILTIN_MUSIC_TRACKS,
  DEFAULT_MIX_SETTINGS,
  getBuiltinTrack,
  mixAudioIntoVideo,
  renderBuiltinTrackBuffer,
  type MixSettings,
} from '../utils/audioMixer';

interface AudioMixPanelProps {
  videoBlob: Blob | null;
  hasExistingMusic?: boolean;
  existingMusicLabel?: string;
  onMixed: (payload: {
    blob: Blob;
    mimeType: string;
    durationSec: number;
    musicLabel: string;
  }) => void;
}

export function AudioMixPanel({
  videoBlob,
  hasExistingMusic,
  existingMusicLabel,
  onMixed,
}: AudioMixPanelProps) {
  const [mix, setMix] = useState<MixSettings>({ ...DEFAULT_MIX_SETTINGS });
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [customFileName, setCustomFileName] = useState<string>('');
  const [isAuditioning, setIsAuditioning] = useState(false);
  const [isMixing, setIsMixing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const auditionCtxRef = useRef<AudioContext | null>(null);
  const auditionSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const auditionGainRef = useRef<GainNode | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const stopAudition = () => {
    if (auditionSourceRef.current) {
      try {
        auditionSourceRef.current.stop();
      } catch {
        // ignore
      }
      auditionSourceRef.current = null;
    }
    if (auditionCtxRef.current) {
      auditionCtxRef.current.close().catch(() => {});
      auditionCtxRef.current = null;
    }
    auditionGainRef.current = null;
    setIsAuditioning(false);
  };

  useEffect(() => {
    return () => {
      stopAudition();
      abortControllerRef.current?.abort();
    };
  }, []);

  // Live gain adjustment during preview audition
  useEffect(() => {
    if (auditionGainRef.current && auditionCtxRef.current) {
      auditionGainRef.current.gain.setTargetAtTime(
        mix.musicVolume,
        auditionCtxRef.current.currentTime,
        0.04,
      );
    }
  }, [mix.musicVolume]);

  const handleSelectTrack = (trackId: MusicTrackId) => {
    stopAudition();
    setErrorMsg(null);
    setSuccessMsg(null);
    setMix((prev) => ({ ...prev, trackId }));
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    stopAudition();
    setCustomFile(file);
    setCustomFileName(file.name);
    setMix((prev) => ({ ...prev, trackId: 'custom' }));
    setErrorMsg(null);
    setSuccessMsg(null);
    event.target.value = '';
  };

  const handleToggleAudition = async () => {
    if (isAuditioning) {
      stopAudition();
      return;
    }
    if (mix.trackId === 'none') return;
    setErrorMsg(null);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      auditionCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      let buffer: AudioBuffer | null = null;
      if (mix.trackId === 'custom' && customFile) {
        const arr = await customFile.arrayBuffer();
        buffer = await ctx.decodeAudioData(arr.slice(0));
      } else {
        const builtin = getBuiltinTrack(mix.trackId);
        if (builtin) {
          buffer = renderBuiltinTrackBuffer(ctx, builtin, 12);
        }
      }
      if (!buffer) {
        stopAudition();
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = mix.musicVolume;

      source.connect(gain);
      gain.connect(ctx.destination);
      source.start(0);

      auditionSourceRef.current = source;
      auditionGainRef.current = gain;
      setIsAuditioning(true);
    } catch {
      stopAudition();
      setErrorMsg('Não foi possível reproduzir esta faixa de áudio.');
    }
  };

  const activeLabel =
    mix.trackId === 'custom'
      ? customFileName || 'Áudio carregado'
      : getBuiltinTrack(mix.trackId)?.label ?? 'Sem música';

  const handleApplyMix = async () => {
    if (!videoBlob || mix.trackId === 'none') return;
    if (mix.trackId === 'custom' && !customFile) {
      setErrorMsg('Escolha primeiro um ficheiro de áudio.');
      return;
    }

    stopAudition();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsMixing(true);
    setProgress(0);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await mixAudioIntoVideo({
        videoBlob,
        mix,
        customAudioBlob: customFile,
        onProgress: (r) => setProgress(Math.round(r * 100)),
        signal: controller.signal,
      });
      onMixed({
        blob: result.blob,
        mimeType: result.mimeType,
        durationSec: result.durationSec,
        musicLabel: activeLabel,
      });
      setSuccessMsg(`Áudio misturado: «${activeLabel}». Pronto para guardar ou partilhar.`);
    } catch (err) {
      if (err instanceof Error && err.message === 'Cancelado') {
        setErrorMsg(null);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Não foi possível misturar o áudio neste navegador.',
        );
      }
    } finally {
      abortControllerRef.current = null;
      setIsMixing(false);
    }
  };

  const canApply = Boolean(
    videoBlob &&
      mix.trackId !== 'none' &&
      (mix.trackId !== 'custom' || customFile) &&
      !isMixing,
  );

  return (
    <section
      data-testid="audio-mix-panel"
      className="mt-6 rounded-2xl border border-white/15 bg-[#161718] p-4 sm:p-5 text-white"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Music className="h-4 w-4 text-[#F4B4B1]" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold">Música de fundo</h2>
        </div>
        {hasExistingMusic && existingMusicLabel && (
          <span className="text-xs text-white/65 truncate max-w-[160px]">
            Aplicada: {existingMusicLabel}
          </span>
        )}
      </div>

      {/* Track selector */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => handleSelectTrack('none')}
          aria-pressed={mix.trackId === 'none'}
          className={`min-h-[44px] rounded-xl px-3 text-left text-xs font-medium transition-colors cursor-pointer ${
            mix.trackId === 'none'
              ? 'bg-white text-[#161614]'
              : 'bg-white/10 text-white/85 hover:bg-white/15'
          }`}
        >
          Sem música
        </button>

        {BUILTIN_MUSIC_TRACKS.map((track) => {
          const active = mix.trackId === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => handleSelectTrack(track.id)}
              aria-pressed={active}
              className={`min-h-[44px] rounded-xl px-3 text-left text-xs font-medium transition-colors cursor-pointer ${
                active ? 'bg-white text-[#161614]' : 'bg-white/10 text-white/85 hover:bg-white/15'
              }`}
            >
              {track.label}
            </button>
          );
        })}
      </div>

      {/* Upload custom audio track */}
      <div className="mt-2.5 flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Carregar ficheiro de áudio"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer ${
            mix.trackId === 'custom'
              ? 'border-white bg-white text-[#161614]'
              : 'border-white/20 bg-transparent text-white/85 hover:bg-white/10'
          }`}
        >
          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {customFileName ? customFileName : 'Carregar áudio próprio (MP3/WAV)'}
          </span>
        </button>

        {mix.trackId !== 'none' && (
          <button
            type="button"
            onClick={handleToggleAudition}
            aria-label={isAuditioning ? 'Parar pré-escuta' : 'Ouvir prévia da música'}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-white/15 text-white transition-colors hover:bg-white/25 cursor-pointer"
          >
            {isAuditioning ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Volume sliders & fade toggle when a track is selected */}
      {mix.trackId !== 'none' && (
        <div className="mt-4 space-y-4 border-t border-white/10 pt-4">
          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mix-music-vol" className="inline-flex items-center gap-1.5 text-white/85">
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Volume da música
              </label>
              <span className="font-mono text-white/70 tabular-nums">
                {Math.round(mix.musicVolume * 100)}%
              </span>
            </div>
            <input
              id="mix-music-vol"
              type="range"
              min={0}
              max={100}
              step={2}
              value={Math.round(mix.musicVolume * 100)}
              onChange={(e) =>
                setMix((prev) => ({ ...prev, musicVolume: Number(e.target.value) / 100 }))
              }
              className="tp-slider mt-2 w-full bg-white/20"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mix-voice-vol" className="text-white/85">
                Volume da voz (original)
              </label>
              <span className="font-mono text-white/70 tabular-nums">
                {Math.round(mix.voiceVolume * 100)}%
              </span>
            </div>
            <input
              id="mix-voice-vol"
              type="range"
              min={0}
              max={150}
              step={5}
              value={Math.round(mix.voiceVolume * 100)}
              onChange={(e) =>
                setMix((prev) => ({ ...prev, voiceVolume: Number(e.target.value) / 100 }))
              }
              className="tp-slider mt-2 w-full bg-white/20"
            />
          </div>

          <label className="flex items-center justify-between gap-3 text-xs text-white/85 cursor-pointer select-none">
            <span>Suavizar entrada e saída (fade)</span>
            <input
              type="checkbox"
              checked={mix.fadeInOut}
              onChange={(e) => setMix((prev) => ({ ...prev, fadeInOut: e.target.checked }))}
              className="h-5 w-5 rounded accent-[#C8322B] cursor-pointer"
            />
          </label>

          {isMixing ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-white/85 tabular-nums">
                <span>A misturar áudio no vídeo…</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#C8322B] transition-all duration-150"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/20 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleApplyMix}
              disabled={!canApply}
              className="min-h-[48px] w-full rounded-xl bg-[#C8322B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#A82721] cursor-pointer disabled:opacity-45"
            >
              Misturar e aplicar áudio
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-3 text-xs text-[#F4B4B1]">
          {errorMsg}
        </p>
      )}
      {successMsg && (
        <p role="status" className="mt-3 text-xs text-[#9EE2B4]">
          {successMsg}
        </p>
      )}
    </section>
  );
}
