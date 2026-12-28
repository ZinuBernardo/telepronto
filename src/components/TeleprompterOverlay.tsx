import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { Settings } from '../types/telepronto';
import { PT_COPY } from '../utils/copy';
import {
  calculatePixelsPerSecond,
  countWords,
  splitScriptParagraphs,
} from '../utils/teleprompter';

interface TeleprompterOverlayProps {
  body: string;
  settings: Settings;
  isScrolling: boolean;
  isRecording: boolean;
  resetSignal: number;
  variant?: 'portrait' | 'landscape';
  onToggleScroll: () => void;
  onResetComplete?: () => void;
}

function renderLineWithPauseBadges(line: string) {
  const parts = line.split(/(\[(?:pausa|pause)\])/gi);
  if (parts.length === 1) return line;
  return parts.map((part, idx) =>
    /^\[(?:pausa|pause)\]$/i.test(part) ? (
      <span
        key={idx}
        className="mx-0.5 inline-block rounded-[6px] bg-white/20 px-1.5 py-0.5 align-middle text-[0.72em] font-semibold tracking-wide text-white"
      >
        {part}
      </span>
    ) : (
      <span key={idx}>{part}</span>
    ),
  );
}

export function TeleprompterOverlay({
  body,
  settings,
  isScrolling,
  isRecording,
  resetSignal,
  variant = 'portrait',
  onToggleScroll,
}: TeleprompterOverlayProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const paragraphRefs = useRef<(HTMLParagraphElement | null)[]>([]);

  const offsetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(260);
  const prevMaxScrollRef = useRef(0);
  const activePointersRef = useRef<Set<number>>(new Set());
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    startOffset: number;
    moved: boolean;
  } | null>(null);
  const activeParagraphRef = useRef(0);

  const [offsetY, setOffsetY] = useState(0);
  const [progressRatio, setProgressRatio] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [reachedEnd, setReachedEnd] = useState(false);

  const paragraphs = useMemo(() => splitScriptParagraphs(body), [body]);
  const totalWords = useMemo(() => countWords(body), [body]);

  const applyOffset = useCallback((nextValue: number) => {
    const vpH = viewportHeightRef.current;
    const contentH = contentHeightRef.current;
    const maxScroll = Math.max(0, contentH);
    const clamped = Math.max(0, Math.min(maxScroll, nextValue));
    offsetRef.current = clamped;
    setOffsetY(clamped);
    setProgressRatio(maxScroll > 0 ? Math.min(1, clamped / maxScroll) : 0);

    const endNow = maxScroll > 0 && clamped >= maxScroll - 2;
    setReachedEnd(endNow);

    // Highlight paragraph closest to the very top edge (right beside the camera lens)
    const focalInContent = clamped + 16;
    let closestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    const nodes = paragraphRefs.current;
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node) continue;
      const top = node.offsetTop;
      const bottom = top + node.offsetHeight;
      const dist =
        focalInContent >= top && focalInContent <= bottom
          ? 0
          : Math.min(Math.abs(focalInContent - top), Math.abs(focalInContent - bottom));
      if (dist < bestDist) {
        bestDist = dist;
        closestIdx = i;
      }
    }
    if (closestIdx !== activeParagraphRef.current) {
      activeParagraphRef.current = closestIdx;
      setActiveIndex(closestIdx);
    }
  }, []);

  useEffect(() => {
    setReachedEnd(false);
    applyOffset(0);
  }, [resetSignal, body, applyOffset]);

  useEffect(() => {
    const vp = viewportRef.current;
    const content = contentRef.current;
    if (!vp || !content) return;

    const updateMeasurements = () => {
      const newVpH = vp.clientHeight || 240;
      const newContentH = content.scrollHeight || 0;
      const prevMax = prevMaxScrollRef.current;
      const ratio = prevMax > 0 ? offsetRef.current / prevMax : 0;

      viewportHeightRef.current = newVpH;
      contentHeightRef.current = newContentH;
      prevMaxScrollRef.current = Math.max(0, newContentH);

      if (prevMax > 0 && newContentH > 0) {
        applyOffset(ratio * newContentH);
      } else {
        applyOffset(offsetRef.current);
      }
    };

    updateMeasurements();
    const observer = new ResizeObserver(updateMeasurements);
    observer.observe(vp);
    observer.observe(content);
    return () => observer.disconnect();
  }, [settings.fontSize, settings.mode, settings.overlayHeight, variant, paragraphs.length, applyOffset]);

  useEffect(() => {
    if (!isScrolling || totalWords === 0) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const contentH = contentHeightRef.current;
      const pxPerSec = calculatePixelsPerSecond(contentH, totalWords, settings.speed);

      if (pxPerSec > 0 && offsetRef.current < contentH) {
        applyOffset(offsetRef.current + pxPerSec * dt);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isScrolling, settings.speed, totalWords, applyOffset]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    activePointersRef.current.add(event.pointerId);
    if (activePointersRef.current.size >= 2) {
      // Yield immediately to two-finger pinch-to-zoom on parent camera container
      dragRef.current = null;
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startOffset: offsetRef.current,
      moved: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.size >= 2) {
      dragRef.current = null;
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaY) > 8) {
      drag.moved = true;
    }
    if (drag.moved) {
      applyOffset(drag.startOffset - deltaY);
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(event.pointerId);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const wasTap = !drag.moved && activePointersRef.current.size === 0;
    dragRef.current = null;
    if (wasTap) {
      onToggleScroll();
    }
  };

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    applyOffset(offsetRef.current + event.deltaY * 0.6);
  };

  const handleRestart = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    applyOffset(0);
  };

  const isNearLens = settings.mode === 'near-lens';
  const isLandscape = variant === 'landscape';
  const lineHeightPx = settings.fontSize === 24 ? 33 : Math.round(settings.fontSize * 1.38);

  // Portrait stays frameless by default; dark tint fades in gently when opacity is raised above 0.6
  const portraitTintAlpha = Math.max(0, Math.min(0.78, (settings.overlayOpacity - 0.5) * 1.4));

  const containerStyle = isLandscape
    ? {
        backgroundColor: `rgba(17, 19, 18, ${Math.min(0.85, Math.max(0.28, settings.overlayOpacity * 0.78))})`,
      }
    : isNearLens
      ? {
          height: `${Math.max(38, settings.overlayHeight)}%`,
          maxHeight: '50%',
          background:
            portraitTintAlpha > 0.02
              ? `linear-gradient(to bottom, rgba(17,19,18,${portraitTintAlpha.toFixed(2)}) 0%, rgba(17,19,18,${(portraitTintAlpha * 0.75).toFixed(2)}) 72%, rgba(17,19,18,0) 100%)`
              : 'transparent',
        }
      : {
          backgroundColor: `rgba(17, 19, 18, ${Math.min(0.86, Math.max(0.2, settings.overlayOpacity * 0.75)).toFixed(2)})`,
        };

  const focalPaddingTop = isLandscape ? 12 : 4;

  const portraitFadeMask =
    'linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 74%, transparent 98%)';

  return (
    <div
      data-testid="teleprompter-overlay"
      data-mode={settings.mode}
      data-scrolling={isScrolling ? 'true' : 'false'}
      role="region"
      aria-label="Teleprompter"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={(event) => {
        activePointersRef.current.delete(event.pointerId);
        dragRef.current = null;
      }}
      onWheel={handleWheel}
      style={containerStyle}
      className={`relative flex w-full flex-col select-none touch-none overflow-hidden transition-colors duration-200 ${
        isLandscape
          ? 'h-full rounded-[18px] border border-white/10'
          : isNearLens
            ? 'min-h-[220px]'
            : 'h-full'
      }`}
    >
      {/* Soft gradient behind top reading area beside the camera lens (no harsh box seam) */}
      {!isLandscape && (
        <div
          aria-hidden="true"
          style={{
            top: '0px',
            height: `${Math.max(110, lineHeightPx * 3.2)}px`,
          }}
          className="pointer-events-none absolute inset-x-0 bg-gradient-to-b from-[#111312]/65 via-[#111312]/35 to-transparent"
        />
      )}

      {/* Slim top reading progress bar on landscape only */}
      {isLandscape && (
        <div className="relative h-[2px] w-full shrink-0 bg-white/10" aria-hidden="true">
          <div
            data-testid="teleprompter-progress"
            className="h-full w-full origin-left bg-[#C4271B] transition-transform duration-75"
            style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
          />
        </div>
      )}

      {/* Floating left-aligned script viewport with soft top/bottom fade */}
      <div
        ref={viewportRef}
        className="relative min-h-0 flex-1 w-full overflow-hidden"
        style={
          !isLandscape
            ? {
                WebkitMaskImage: portraitFadeMask,
                maskImage: portraitFadeMask,
              }
            : undefined
        }
      >
        {paragraphs.length === 0 ? (
          <div className="flex h-full items-center justify-center px-5 text-center">
            <p className="text-[15px] font-medium text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {PT_COPY.editor.emptyScriptWarning}
            </p>
          </div>
        ) : (
          <div
            ref={contentRef}
            data-mirrored={settings.mirrorText ? 'true' : 'false'}
            className={`${
              isLandscape ? 'px-4' : 'px-5 pr-12'
            } pb-32 will-change-transform text-left`}
            style={{
              paddingTop: `${focalPaddingTop}px`,
              transform: `${settings.mirrorText ? 'scaleX(-1) ' : ''}translate3d(0, -${offsetY.toFixed(2)}px, 0)`,
            }}
          >
            {paragraphs.map((line, index) => {
              const isCurrent = index === activeIndex;
              const isPast = index < activeIndex;
              return (
                <p
                  key={`${index}-${line.slice(0, 12)}`}
                  ref={(el) => {
                    paragraphRefs.current[index] = el;
                  }}
                  style={{
                    fontSize: `${settings.fontSize}px`,
                    lineHeight: `${lineHeightPx}px`,
                    textShadow: '0 2px 10px rgba(0,0,0,0.78), 0 1px 2px rgba(0,0,0,0.85)',
                  }}
                  className={`mb-4 tracking-[-0.015em] transition-opacity duration-200 ${
                    isCurrent
                      ? 'font-semibold text-white opacity-100'
                      : isPast
                        ? 'font-medium text-white opacity-45'
                        : 'font-medium text-white opacity-70'
                  }`}
                >
                  {renderLineWithPauseBadges(line)}
                </p>
              );
            })}
          </div>
        )}
      </div>

      {/* Landscape keeps its inline footer; Portrait uses quiet hairline progress + subtle pause cue */}
      {isLandscape ? (
        <div className="relative z-10 flex shrink-0 items-center justify-between gap-1 px-1.5 border-t border-white/10 bg-[#111312]/55">
          <button
            type="button"
            onClick={handleRestart}
            aria-label={PT_COPY.recorder.restartPrompt}
            className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[10px] text-white/85 transition-opacity hover:bg-white/10 cursor-pointer shrink-0 ${
              isRecording && isScrolling ? 'opacity-60 hover:opacity-100' : 'opacity-95'
            }`}
          >
            <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </button>

          {reachedEnd ? (
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[48px] items-center gap-1.5 px-2 text-[12.5px] font-semibold text-white cursor-pointer truncate"
            >
              {PT_COPY.recorder.endOfScript} · {PT_COPY.recorder.restartPrompt}
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleScroll();
              }}
              aria-label={isScrolling ? 'Pausar teleprompter' : 'Retomar teleprompter'}
              className={`inline-flex min-h-[48px] min-w-0 items-center gap-1.5 px-2 text-[12.5px] font-medium text-white/90 transition-opacity cursor-pointer ${
                isRecording && isScrolling ? 'opacity-65 hover:opacity-100' : 'opacity-95'
              }`}
            >
              {isScrolling ? (
                <>
                  <Pause className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">Toque para pausar</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 shrink-0 fill-current" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">Em pausa</span>
                </>
              )}
            </button>
          )}

          <span className="w-11 pr-2 text-right text-[12px] font-medium text-white/70 tabular-nums shrink-0">
            {Math.round(progressRatio * 100)}%
          </span>
        </div>
      ) : (
        <div className="relative z-10 flex shrink-0 items-center justify-center pb-1">
          <div
            data-testid="teleprompter-progress"
            className="h-[2px] w-20 overflow-hidden rounded-full bg-white/15"
            aria-hidden="true"
          >
            <div
              className="h-full w-full origin-left bg-[#C4271B] transition-transform duration-75"
              style={{ transform: `scaleX(${progressRatio.toFixed(4)})` }}
            />
          </div>
          {reachedEnd && (
            <button
              type="button"
              onClick={handleRestart}
              className="ml-3 rounded-full bg-white/15 px-3 py-1 text-[11.5px] font-semibold text-white backdrop-blur-sm cursor-pointer"
            >
              Recomeçar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
