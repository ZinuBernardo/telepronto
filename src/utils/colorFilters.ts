import type { ColorFilterId } from '../types/telepronto';

export interface ColorFilterPreset {
  id: ColorFilterId;
  label: string;
  shortHint: string;
  /** Ajustes alvo a 100% de intensidade */
  brightness: number;
  contrast: number;
  saturate: number;
  sepia: number;
  grayscale: number;
}

export const COLOR_FILTER_PRESETS: ColorFilterPreset[] = [
  {
    id: 'original',
    label: 'Original',
    shortHint: 'Sem processamento extra — máxima fluidez e poupança de bateria.',
    brightness: 1,
    contrast: 1,
    saturate: 1,
    sepia: 0,
    grayscale: 0,
  },
  {
    id: 'natural',
    label: 'Natural limpo',
    shortHint: 'Brilho ligeiramente mais aberto e cores fiéis à pele.',
    brightness: 1.07,
    contrast: 1.06,
    saturate: 1.08,
    sepia: 0,
    grayscale: 0,
  },
  {
    id: 'warm',
    label: 'Luz quente',
    shortHint: 'Tom dourado acolhedor, ideal para interiores e apresentações.',
    brightness: 1.05,
    contrast: 1.05,
    saturate: 1.12,
    sepia: 0.16,
    grayscale: 0,
  },
  {
    id: 'cinema',
    label: 'Cinema suave',
    shortHint: 'Contraste equilibrado com cores discretas e elegantes.',
    brightness: 0.98,
    contrast: 1.16,
    saturate: 0.86,
    sepia: 0.05,
    grayscale: 0,
  },
  {
    id: 'bw',
    label: 'Preto e branco',
    shortHint: 'Monocromático limpo com contraste suave.',
    brightness: 1.04,
    contrast: 1.15,
    saturate: 1,
    sepia: 0,
    grayscale: 1,
  },
];

export function getColorFilterPreset(id: ColorFilterId): ColorFilterPreset {
  return COLOR_FILTER_PRESETS.find((preset) => preset.id === id) ?? COLOR_FILTER_PRESETS[0];
}

export function isValidColorFilterId(value: unknown): value is ColorFilterId {
  return (
    value === 'original' ||
    value === 'natural' ||
    value === 'warm' ||
    value === 'cinema' ||
    value === 'bw'
  );
}

/**
 * Constrói a string de filtro compatível com CSS e Canvas 2D (`ctx.filter`),
 * interpolando linearmente entre Original e o preset escolhido pela intensidade (0–100).
 */
export function buildColorFilterString(id: ColorFilterId, intensityPercent = 75): string {
  const preset = getColorFilterPreset(id);
  const t = Math.max(0, Math.min(1, Number.isFinite(intensityPercent) ? intensityPercent / 100 : 0.75));
  if (preset.id === 'original' || t <= 0.01) {
    return 'none';
  }

  const lerp = (target: number, neutral = 1) => neutral + (target - neutral) * t;
  const parts: string[] = [];

  const brightness = lerp(preset.brightness, 1);
  if (Math.abs(brightness - 1) > 0.005) {
    parts.push(`brightness(${brightness.toFixed(3)})`);
  }
  const contrast = lerp(preset.contrast, 1);
  if (Math.abs(contrast - 1) > 0.005) {
    parts.push(`contrast(${contrast.toFixed(3)})`);
  }
  const saturate = lerp(preset.saturate, 1);
  if (Math.abs(saturate - 1) > 0.005) {
    parts.push(`saturate(${saturate.toFixed(3)})`);
  }
  const sepia = lerp(preset.sepia, 0);
  if (sepia > 0.005) {
    parts.push(`sepia(${sepia.toFixed(3)})`);
  }
  const grayscale = lerp(preset.grayscale, 0);
  if (grayscale > 0.005) {
    parts.push(`grayscale(${grayscale.toFixed(3)})`);
  }

  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function deriveTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.(txt|md|markdown)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}
