import type { MusicTrackId } from '../types/telepronto';
import { getVideoFileExtension, pickSupportedVideoMimeType } from './teleprompter';

export interface BuiltinMusicTrack {
  id: Exclude<MusicTrackId, 'none' | 'custom'>;
  label: string;
  description: string;
  /** Acordes em Hz para síntese ambiente suave offline */
  chords: number[][];
  bpm: number;
  wave: OscillatorType;
}

export const BUILTIN_MUSIC_TRACKS: BuiltinMusicTrack[] = [
  {
    id: 'calm-warm',
    label: 'Calmo e quente',
    description: 'Fundo suave e acolhedor para apresentações e dicas.',
    chords: [
      [196.0, 246.94, 293.66], // G major
      [164.81, 196.0, 246.94], // E minor
      [130.81, 196.0, 246.94], // Cmaj7-like warm spread
      [146.83, 220.0, 293.66], // D sus/5
    ],
    bpm: 72,
    wave: 'sine',
  },
  {
    id: 'soft-pulse',
    label: 'Ritmo leve',
    description: 'Pulso discreto ideal para promoções e novidades.',
    chords: [
      [220.0, 261.63, 329.63], // A minor
      [174.61, 220.0, 261.63], // F major
      [130.81, 196.0, 261.63], // C major
      [196.0, 246.94, 293.66], // G major
    ],
    bpm: 96,
    wave: 'triangle',
  },
  {
    id: 'modern-light',
    label: 'Estúdio limpo',
    description: 'Textura moderna e leve que não compete com a voz.',
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [130.81, 164.81, 196.0, 246.94], // Cmaj7
    ],
    bpm: 84,
    wave: 'sine',
  },
];

export interface MixSettings {
  trackId: MusicTrackId;
  /** 0.0 a 1.5 (predefinido 1.0 = 100%) */
  voiceVolume: number;
  /** 0.0 a 1.0 (predefinido 0.22 = 22%) */
  musicVolume: number;
  fadeInOut: boolean;
}

export const DEFAULT_MIX_SETTINGS: MixSettings = {
  trackId: 'none',
  voiceVolume: 1.0,
  musicVolume: 0.22,
  fadeInOut: true,
};

export function clampVolume(value: number, max = 1): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, value));
}

/**
 * Calcula o multiplicador de fade-in / fade-out (0..1) para um instante t (s)
 * dentro de um vídeo com duração total durationSec (s).
 */
export function calculateFadeMultiplier(
  timeSec: number,
  durationSec: number,
  fadeEnabled: boolean,
  fadeWindowSec = 1.2,
): number {
  if (!fadeEnabled || durationSec <= 0) return 1;
  const safeTime = Math.max(0, Math.min(durationSec, timeSec));
  const effectiveFade = Math.min(fadeWindowSec, durationSec * 0.35);
  if (effectiveFade <= 0.05) return 1;
  const fadeIn = Math.min(1, safeTime / effectiveFade);
  const fadeOut = Math.min(1, (durationSec - safeTime) / effectiveFade);
  return Number(Math.max(0, Math.min(fadeIn, fadeOut)).toFixed(4));
}

export function slugifyFilename(title: string, fallback = 'video'): string {
  const slug = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || fallback;
}

export function buildRecordingFilename(title: string, mimeType: string, indexSuffix?: number): string {
  const base = `telepronto-${slugifyFilename(title)}`;
  const ext = getVideoFileExtension(mimeType);
  if (typeof indexSuffix === 'number') {
    return `${base}-${indexSuffix}.${ext}`;
  }
  return `${base}.${ext}`;
}

export function getBuiltinTrack(trackId: MusicTrackId): BuiltinMusicTrack | undefined {
  return BUILTIN_MUSIC_TRACKS.find((t) => t.id === trackId);
}

/**
 * Gera um AudioBuffer estéreo limpo e em loop para a faixa integrada selecionada.
 * 100% offline, sem downloads externos e sem problemas de direitos de autor.
 */
export function renderBuiltinTrackBuffer(
  audioCtx: AudioContext,
  track: BuiltinMusicTrack,
  durationSec: number,
): AudioBuffer {
  const sampleRate = audioCtx.sampleRate || 44100;
  const safeDuration = Math.max(4, Math.min(durationSec, 360));
  const length = Math.ceil(safeDuration * sampleRate);
  const buffer = audioCtx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const beatDuration = 60 / track.bpm;
  const chordDuration = beatDuration * 4;
  const numChords = track.chords.length;

  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    const chordPos = (t / chordDuration) % numChords;
    const chordIdx = Math.floor(chordPos);
    const localChordT = (chordPos - chordIdx) * chordDuration;
    const chord = track.chords[chordIdx];

    // Envelope suave por acorde
    const attack = Math.min(1, localChordT / 0.45);
    const release = Math.min(1, (chordDuration - localChordT) / 0.55);
    const chordEnv = Math.sin(Math.PI * 0.5 * Math.min(attack, release));

    // Pulso discreto no modo "Ritmo leve"
    let pulseEnv = 1;
    if (track.id === 'soft-pulse') {
      const beatFrac = (t / beatDuration) % 1;
      pulseEnv = 0.72 + 0.28 * Math.exp(-beatFrac * 5.5);
    } else if (track.id === 'modern-light') {
      const beatFrac = (t / (beatDuration * 2)) % 1;
      pulseEnv = 0.8 + 0.2 * Math.cos(beatFrac * Math.PI * 2);
    }

    let sumL = 0;
    let sumR = 0;
    for (let n = 0; n < chord.length; n += 1) {
      const freq = chord[n];
      const phase = 2 * Math.PI * freq * t;
      let val = 0;
      if (track.wave === 'triangle') {
        val = (2 / Math.PI) * Math.asin(Math.sin(phase));
      } else {
        val = Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.08;
      }
      const pan = chord.length > 1 ? n / (chord.length - 1) : 0.5;
      sumL += val * (0.65 + 0.35 * (1 - pan));
      sumR += val * (0.65 + 0.35 * pan);
    }

    const norm = 0.22 / chord.length;
    left[i] = Math.max(-0.9, Math.min(0.9, sumL * norm * chordEnv * pulseEnv));
    right[i] = Math.max(-0.9, Math.min(0.9, sumR * norm * chordEnv * pulseEnv));
  }

  return buffer;
}

export interface MixVideoOptions {
  videoBlob: Blob;
  mix: MixSettings;
  customAudioBlob?: Blob | null;
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

export interface MixVideoResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

/**
 * Mistura a faixa de áudio de fundo com o vídeo gravado localmente,
 * gerando um novo ficheiro de vídeo com áudio combinado (sem texto sobreposto).
 */
export async function mixAudioIntoVideo(options: MixVideoOptions): Promise<MixVideoResult> {
  const { videoBlob, mix, customAudioBlob, onProgress, signal } = options;
  if (signal?.aborted) throw new Error('Cancelado');

  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('O seu navegador não suporta mistura de áudio local.');
  }

  const videoUrl = URL.createObjectURL(videoBlob);
  const video = document.createElement('video');
  video.src = videoUrl;
  video.playsInline = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  video.muted = false;

  const audioCtx = new AudioCtx();

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Não foi possível abrir o vídeo para mistura.'));
      };
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      video.load();
    });

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const durationSec =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;

    // Preparar buffer de música (integrada ou ficheiro carregado)
    let musicBuffer: AudioBuffer | null = null;
    if (mix.trackId === 'custom' && customAudioBlob) {
      const arr = await customAudioBlob.arrayBuffer();
      musicBuffer = await audioCtx.decodeAudioData(arr.slice(0));
    } else if (mix.trackId !== 'none') {
      const builtin = getBuiltinTrack(mix.trackId);
      if (builtin) {
        musicBuffer = renderBuiltinTrackBuffer(audioCtx, builtin, durationSec + 2);
      }
    }

    if (signal?.aborted) throw new Error('Cancelado');

    // Canvas limpo com as dimensões do vídeo original
    const width = video.videoWidth || 720;
    const height = video.videoHeight || 1280;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível preparar o processador de vídeo.');

    const canvasStream = canvas.captureStream(24);
    const destination = audioCtx.createMediaStreamDestination();

    // Ligar áudio original do vídeo
    try {
      const videoSource = audioCtx.createMediaElementSource(video);
      const voiceGain = audioCtx.createGain();
      voiceGain.gain.value = clampVolume(mix.voiceVolume, 1.5);
      videoSource.connect(voiceGain);
      voiceGain.connect(destination);
    } catch {
      // Caso o vídeo não tenha trilha de áudio (ex.: demonstração em canvas)
    }

    // Ligar música de fundo com fade in / fade out
    let musicSource: AudioBufferSourceNode | null = null;
    if (musicBuffer && mix.musicVolume > 0) {
      musicSource = audioCtx.createBufferSource();
      musicSource.buffer = musicBuffer;
      musicSource.loop = true;
      const musicGain = audioCtx.createGain();
      const targetGain = clampVolume(mix.musicVolume, 1);

      if (mix.fadeInOut) {
        const now = audioCtx.currentTime;
        const fadeWin = Math.min(1.2, durationSec * 0.35);
        musicGain.gain.setValueAtTime(0.0001, now);
        musicGain.gain.linearRampToValueAtTime(targetGain, now + fadeWin);
        if (durationSec > fadeWin * 2) {
          musicGain.gain.setValueAtTime(targetGain, now + durationSec - fadeWin);
        }
        musicGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
      } else {
        musicGain.gain.value = targetGain;
      }

      musicSource.connect(musicGain);
      musicGain.connect(destination);
    }

    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ]);

    const hasAudio = combinedStream.getAudioTracks().length > 0;
    const mimeType = pickSupportedVideoMimeType(
      typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
        ? (m) => MediaRecorder.isTypeSupported(m)
        : undefined,
      hasAudio,
    );

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType })
        : new MediaRecorder(combinedStream);
    } catch {
      recorder = new MediaRecorder(combinedStream);
    }

    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }));
      };
    });

    let rafId = 0;
    const drawLoop = () => {
      ctx.drawImage(video, 0, 0, width, height);
      if (onProgress && durationSec > 0) {
        onProgress(Math.min(0.99, video.currentTime / durationSec));
      }
      if (!video.paused && !video.ended) {
        rafId = window.requestAnimationFrame(drawLoop);
      }
    };

    const abortHandler = () => {
      video.pause();
      if (musicSource) {
        try {
          musicSource.stop();
        } catch {
          // ignore
        }
      }
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    signal?.addEventListener('abort', abortHandler, { once: true });

    video.currentTime = 0;
    recorder.start(250);
    if (musicSource) musicSource.start(0);
    await video.play();
    drawLoop();

    await new Promise<void>((resolve) => {
      const onEnded = () => {
        video.removeEventListener('ended', onEnded);
        resolve();
      };
      video.addEventListener('ended', onEnded);
      signal?.addEventListener('abort', () => resolve(), { once: true });
    });

    window.cancelAnimationFrame(rafId);
    ctx.drawImage(video, 0, 0, width, height);
    if (musicSource) {
      try {
        musicSource.stop();
      } catch {
        // ignore
      }
    }
    if (recorder.state !== 'inactive') {
      try {
        recorder.requestData();
      } catch {
        // ignore
      }
      recorder.stop();
    }

    const resultBlob = await donePromise;
    signal?.removeEventListener('abort', abortHandler);

    if (signal?.aborted) {
      throw new Error('Cancelado');
    }

    onProgress?.(1);
    return {
      blob: resultBlob,
      mimeType: recorder.mimeType || mimeType || 'video/webm',
      durationSec,
    };
  } finally {
    video.pause();
    video.src = '';
    URL.revokeObjectURL(videoUrl);
    audioCtx.close().catch(() => {});
  }
}
