import { useEffect, useState } from 'react';
import type { ColorFilterId, ReadingMode, Settings } from '../types/telepronto';
import { COLOR_FILTER_PRESETS, getColorFilterPreset } from '../utils/colorFilters';
import { PT_COPY } from '../utils/copy';
import {
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  HEIGHT_MAX,
  HEIGHT_MIN,
  OPACITY_MAX,
  OPACITY_MIN,
} from '../utils/teleprompter';

interface AppearanceSheetProps {
  open: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

type SheetTab = 'text' | 'color' | 'framing';

export function AppearanceSheet({ open, settings, onChange, onClose }: AppearanceSheetProps) {
  const [tab, setTab] = useState<SheetTab>('text');

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const setMode = (mode: ReadingMode) => onChange({ mode });
  const setColorFilter = (colorFilter: ColorFilterId) => onChange({ colorFilter });
  const activePreset = getColorFilterPreset(settings.colorFilter);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ajustes do gravador"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[20px] sm:rounded-[16px] border border-white/15 bg-[#1B1E1C] px-5 pt-3 pb-safe sm:pb-6 text-white max-h-[82dvh] overflow-y-auto"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-white">
            Ajustes do gravador
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] rounded-[12px] px-3 text-[15px] font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            {PT_COPY.recorder.done}
          </button>
        </div>

        {/* Clean 3-tab selector: Texto | Cor | Grelha */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-white/10 p-1">
          {(
            [
              { id: 'text', label: 'Texto' },
              { id: 'color', label: 'Cor' },
              { id: 'framing', label: 'Grelha' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={active}
                className={`min-h-[48px] rounded-[10px] text-[14px] font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-white text-[#151716]' : 'text-white/80 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === 'text' && (
          <div className="mt-4 space-y-5">
            <div>
              <span className="text-[13px] font-medium text-white/70">{PT_COPY.recorder.readingMode}</span>
              <div className="mt-2 grid grid-cols-2 gap-1 rounded-[12px] bg-white/10 p-1">
                <button
                  type="button"
                  onClick={() => setMode('near-lens')}
                  aria-pressed={settings.mode === 'near-lens'}
                  className={`min-h-[48px] rounded-[10px] text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    settings.mode === 'near-lens'
                      ? 'bg-white text-[#151716]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {PT_COPY.recorder.nearLens}
                </button>
                <button
                  type="button"
                  onClick={() => setMode('fullscreen')}
                  aria-pressed={settings.mode === 'fullscreen'}
                  className={`min-h-[48px] rounded-[10px] text-[14px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    settings.mode === 'fullscreen'
                      ? 'bg-white text-[#151716]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {PT_COPY.recorder.fullscreen}
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sheet-font-size" className="text-white/85">
                  {PT_COPY.recorder.fontSize}
                </label>
                <span className="font-mono text-xs text-white/70 tabular-nums">{settings.fontSize} px</span>
              </div>
              <input
                id="sheet-font-size"
                type="range"
                min={FONT_SIZE_MIN}
                max={FONT_SIZE_MAX}
                step={1}
                value={settings.fontSize}
                onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
                className="tp-slider mt-2.5 w-full bg-white/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sheet-opacity" className="text-white/85">
                  {PT_COPY.recorder.opacity}
                </label>
                <span className="font-mono text-xs text-white/70 tabular-nums">
                  {Math.round(settings.overlayOpacity * 100)}%
                </span>
              </div>
              <input
                id="sheet-opacity"
                type="range"
                min={Math.round(OPACITY_MIN * 100)}
                max={Math.round(OPACITY_MAX * 100)}
                step={1}
                value={Math.round(settings.overlayOpacity * 100)}
                onChange={(e) => onChange({ overlayOpacity: Number(e.target.value) / 100 })}
                className="tp-slider mt-2.5 w-full bg-white/20"
              />
            </div>

            <div className={`transition-opacity ${settings.mode === 'near-lens' ? 'opacity-100' : 'opacity-45'}`}>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sheet-height" className="text-white/85">
                  {PT_COPY.recorder.zoneHeight}
                </label>
                <span className="font-mono text-xs text-white/70 tabular-nums">{settings.overlayHeight}%</span>
              </div>
              <input
                id="sheet-height"
                type="range"
                min={HEIGHT_MIN}
                max={HEIGHT_MAX}
                step={1}
                disabled={settings.mode !== 'near-lens'}
                value={settings.overlayHeight}
                onChange={(e) => onChange({ overlayHeight: Number(e.target.value) })}
                className="tp-slider mt-2.5 w-full bg-white/20"
              />
            </div>

            <label className="flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-sm text-white/90 cursor-pointer select-none">
              <div>
                <div className="font-medium">Espelhar texto (vidro)</div>
                <div className="text-xs text-white/60">Para quem lê num teleprompter refletor</div>
              </div>
              <input
                type="checkbox"
                checked={settings.mirrorText}
                onChange={(e) => onChange({ mirrorText: e.target.checked })}
                className="h-5 w-5 rounded accent-[#C4271B] cursor-pointer"
              />
            </label>
          </div>
        )}

        {tab === 'color' && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {COLOR_FILTER_PRESETS.map((preset) => {
                const active = settings.colorFilter === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setColorFilter(preset.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-xl px-3 text-left text-sm font-medium transition-colors cursor-pointer last:odd:col-span-2 ${
                      active
                        ? 'bg-white text-[#161614]'
                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <p className="text-xs leading-relaxed text-white/70">
              {activePreset.shortHint}
            </p>

            <div className={`transition-opacity ${settings.colorFilter !== 'original' ? 'opacity-100' : 'opacity-45'}`}>
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="sheet-filter-intensity" className="text-white/85">
                  Intensidade da cor
                </label>
                <span className="font-mono text-xs text-white/70 tabular-nums">
                  {settings.colorFilterIntensity}%
                </span>
              </div>
              <input
                id="sheet-filter-intensity"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={settings.colorFilter === 'original'}
                value={settings.colorFilterIntensity}
                onChange={(e) => onChange({ colorFilterIntensity: Number(e.target.value) })}
                className="tp-slider mt-2.5 w-full bg-white/20"
              />
            </div>

            <p className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-white/70">
              A cor escolhida sai gravada diretamente no vídeo (sem o texto). Em telemóveis mais simples, mantenha <strong>Original</strong> para máxima fluidez e poupança de bateria.
            </p>
          </div>
        )}

        {tab === 'framing' && (
          <div className="mt-4 space-y-4">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3.5 text-sm text-white/90 cursor-pointer select-none">
              <div>
                <div className="font-medium">Grelha de enquadramento (3×3)</div>
                <div className="text-xs text-white/60">Ajuda a alinhar o rosto com a regra dos terços</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showGrid}
                onChange={(e) => onChange({ showGrid: e.target.checked })}
                className="h-5 w-5 rounded accent-[#C4271B] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3.5 text-sm text-white/90 cursor-pointer select-none">
              <div>
                <div className="font-medium">Guia de olhar na câmara</div>
                <div className="text-xs text-white/60">Marca a linha dos olhos perto da lente frontal</div>
              </div>
              <input
                type="checkbox"
                checked={settings.showEyeGuide}
                onChange={(e) => onChange({ showEyeGuide: e.target.checked })}
                className="h-5 w-5 rounded accent-[#C4271B] cursor-pointer"
              />
            </label>

            <p className="text-xs leading-relaxed text-white/65">
              Tanto a grelha como o guia de olhar são apenas auxiliares visuais e nunca aparecem no vídeo gravado.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
