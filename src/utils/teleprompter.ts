import type { CountdownDuration, Settings } from '../types/telepronto';
import { isValidColorFilterId } from './colorFilters';

export const SPEED_MIN = 60;
export const SPEED_MAX = 220;
export const FONT_SIZE_MIN = 20;
export const FONT_SIZE_MAX = 48;
export const OPACITY_MIN = 0.25;
export const OPACITY_MAX = 0.92;
export const HEIGHT_MIN = 24;
export const HEIGHT_MAX = 55;

export const DEFAULT_SETTINGS: Settings = {
  speed: 130,
  fontSize: 24,
  overlayOpacity: 0.72,
  overlayHeight: 35,
  mode: 'near-lens',
  countdown: 3,
  quality: '1080p',
  colorFilter: 'original',
  colorFilterIntensity: 75,
  showGrid: false,
  showEyeGuide: true,
  mirrorText: false,
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeSettings(input: Partial<Settings> | null | undefined): Settings {
  const countdownCandidate = input?.countdown;
  const countdown: CountdownDuration =
    countdownCandidate === 3 || countdownCandidate === 5 || countdownCandidate === 10
      ? countdownCandidate
      : DEFAULT_SETTINGS.countdown;

  return {
    speed: Math.round(clamp(Number(input?.speed ?? DEFAULT_SETTINGS.speed), SPEED_MIN, SPEED_MAX)),
    fontSize: Math.round(
      clamp(Number(input?.fontSize ?? DEFAULT_SETTINGS.fontSize), FONT_SIZE_MIN, FONT_SIZE_MAX),
    ),
    overlayOpacity: Number(
      clamp(Number(input?.overlayOpacity ?? DEFAULT_SETTINGS.overlayOpacity), OPACITY_MIN, OPACITY_MAX).toFixed(2),
    ),
    overlayHeight: Math.round(
      clamp(Number(input?.overlayHeight ?? DEFAULT_SETTINGS.overlayHeight), HEIGHT_MIN, HEIGHT_MAX),
    ),
    mode: input?.mode === 'fullscreen' ? 'fullscreen' : 'near-lens',
    countdown,
    quality: input?.quality === '720p' ? '720p' : '1080p',
    colorFilter: isValidColorFilterId(input?.colorFilter) ? input.colorFilter : DEFAULT_SETTINGS.colorFilter,
    colorFilterIntensity: Math.round(
      clamp(Number(input?.colorFilterIntensity ?? DEFAULT_SETTINGS.colorFilterIntensity), 0, 100),
    ),
    showGrid: Boolean(input?.showGrid ?? DEFAULT_SETTINGS.showGrid),
    showEyeGuide: input?.showEyeGuide === undefined ? DEFAULT_SETTINGS.showEyeGuide : Boolean(input.showEyeGuide),
    mirrorText: Boolean(input?.mirrorText ?? DEFAULT_SETTINGS.mirrorText),
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function estimateDurationSeconds(wordCount: number, wpm: number): number {
  const safeWords = Math.max(0, wordCount);
  if (safeWords === 0) return 0;
  const safeWpm = clamp(wpm, SPEED_MIN, SPEED_MAX);
  return Math.max(1, Math.round((safeWords / safeWpm) * 60));
}

export function formatShortDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRecordingTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Calcula a velocidade de deslocamento vertical (px/s) de forma independente
 * do tamanho da letra: quando a letra aumenta e o bloco de texto fica mais alto,
 * a velocidade em px/s escala proporcionalmente para manter o ritmo exato em
 * palavras por minuto (WPM).
 */
export function calculatePixelsPerSecond(
  contentHeightPx: number,
  wordCount: number,
  wpm: number,
): number {
  if (contentHeightPx <= 0 || wordCount <= 0) return 0;
  const safeWpm = clamp(wpm, SPEED_MIN, SPEED_MAX);
  const readingDurationSec = (wordCount / safeWpm) * 60;
  if (readingDurationSec <= 0) return 0;
  return contentHeightPx / readingDurationSec;
}

export function splitScriptParagraphs(body: string): string[] {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Extrai a primeira linha curta para pré-visualização na lista de roteiros.
 */
export function getScriptPreview(body: string, maxLength = 72): string {
  const lines = splitScriptParagraphs(body);
  const first = lines[0] ?? 'Sem texto ainda…';
  if (first.length <= maxLength) return first;
  return `${first.slice(0, maxLength).trimEnd()}…`;
}

/**
 * Formata a data de última alteração de forma simples e natural em pt-AO.
 */
export function formatRelativeDate(timestamp: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - timestamp);
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Agora mesmo';
  if (diffMin < 60) return `Há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ontem';
  if (diffDays < 7) return `Há ${diffDays} dias`;
  const date = new Date(timestamp);
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Escolhe o MIME type suportado pelo MediaRecorder no dispositivo.
 * Quando o stream não tem áudio (ex.: pré-visualização de estúdio em canvas),
 * escolhe apenas codecs de vídeo para evitar NotSupportedError.
 */
export function pickSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean,
  includeAudio = true,
): string {
  const candidates = includeAudio
    ? [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ];
  if (!isTypeSupported) return 'video/webm';
  for (const mime of candidates) {
    if (isTypeSupported(mime)) return mime;
  }
  return '';
}

export function getVideoFileExtension(mimeType: string): string {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

/**
 * Devolve apenas os níveis de zoom (1×, 2×, 3×) realmente suportados pelo hardware da câmara.
 */
export function getSupportedZoomLevels(minZoom?: number, maxZoom?: number): number[] {
  if (
    typeof minZoom !== 'number' ||
    typeof maxZoom !== 'number' ||
    !Number.isFinite(minZoom) ||
    !Number.isFinite(maxZoom) ||
    maxZoom <= minZoom
  ) {
    return [];
  }
  const levels = [1, 2, 3].filter((lvl) => lvl >= minZoom - 0.01 && lvl <= maxZoom + 0.01);
  return levels.length > 0 ? levels : [Math.max(1, Number(minZoom.toFixed(1)))];
}

export function formatEstimatedReadTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) return `cerca de ${safe} s`;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return secs > 0 ? `cerca de ${mins} min ${secs} s` : `cerca de ${mins} min`;
}
