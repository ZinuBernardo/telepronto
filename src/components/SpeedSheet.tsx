import { useEffect } from 'react';
import type { Settings } from '../types/telepronto';
import { PT_COPY } from '../utils/copy';
import { SPEED_MAX, SPEED_MIN } from '../utils/teleprompter';

interface SpeedSheetProps {
  open: boolean;
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}

const PRESETS = [
  { label: PT_COPY.recorder.speedSlow, value: 95 },
  { label: PT_COPY.recorder.speedNormal, value: 130 },
  { label: PT_COPY.recorder.speedFast, value: 170 },
];

export function SpeedSheet({ open, settings, onChange, onClose }: SpeedSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={PT_COPY.recorder.speedSheetTitle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[20px] sm:rounded-[16px] border border-white/15 bg-[#1B1E1C] px-5 pt-3 pb-safe sm:pb-6 text-white"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />
        <div className="flex items-center justify-between">
          <h2 className="text-[18px] font-semibold text-white">
            {PT_COPY.recorder.speedSheetTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] min-w-[48px] rounded-[12px] px-3 text-[15px] font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            {PT_COPY.recorder.done}
          </button>
        </div>

        <div className="mt-4 flex items-baseline justify-center gap-2">
          <span className="font-mono text-4xl font-semibold text-white tabular-nums">
            {settings.speed}
          </span>
          <span className="text-sm text-white/70">{PT_COPY.recorder.speedUnit}</span>
        </div>

        <input
          aria-label="Velocidade em palavras por minuto"
          type="range"
          min={SPEED_MIN}
          max={SPEED_MAX}
          step={5}
          value={settings.speed}
          onChange={(e) => onChange({ speed: Number(e.target.value) })}
          className="tp-slider mt-5 w-full bg-white/20"
        />

        <div className="mt-2 flex justify-between text-xs text-white/55 font-mono tabular-nums">
          <span>{SPEED_MIN}</span>
          <span>{SPEED_MAX}</span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          {PRESETS.map((preset) => {
            const active = Math.abs(settings.speed - preset.value) <= 5;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChange({ speed: preset.value })}
                aria-pressed={active}
                className={`min-h-[48px] rounded-[12px] text-[14.5px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#151716]'
                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
