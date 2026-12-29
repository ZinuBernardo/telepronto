import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Download,
  Film,
  Music,
  Play,
  Share2,
  Square,
  Trash2,
} from 'lucide-react';
import type { Recording } from '../types/telepronto';
import { STUDIO_PREVIEW_PORTRAIT_URL } from '../utils/copy';
import { buildRecordingFilename } from '../utils/audioMixer';
import { formatRelativeDate, formatShortDuration } from '../utils/teleprompter';
import {
  isNativeMediaExportAvailable,
  saveBlobToGalleryNative,
  shareBlobsNative,
} from '../utils/nativeMedia';
import { loadVideoBlob } from '../utils/storage';
import { buildStoredZip } from '../utils/zip';
import { ConfirmDialog } from './ConfirmDialog';

interface GalleryScreenProps {
  recordings: Recording[];
  onBack: () => void;
  onOpenRecording: (recordingId: string) => void;
  onDeleteRecordings: (recordingIds: string[]) => void;
}

type GalleryFilter = 'all' | 'with-music' | 'original';

export function GalleryScreen({
  recordings,
  onBack,
  onOpenRecording,
  onDeleteRecordings,
}: GalleryScreenProps) {
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const visibleRecordings = useMemo(() => {
    if (filter === 'with-music') return recordings.filter((r) => Boolean(r.hasBackgroundMusic));
    if (filter === 'original') return recordings.filter((r) => !r.hasBackgroundMusic);
    return recordings;
  }, [filter, recordings]);

  const selectedCount = selectedIds.size;
  const allVisibleSelected =
    visibleRecordings.length > 0 && visibleRecordings.every((r) => selectedIds.has(r.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleRecordings.map((r) => r.id)));
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const collectSelectedFiles = async (): Promise<{ files: File[]; skipped: number }> => {
    const chosen = recordings.filter((r) => selectedIds.has(r.id));
    const files: File[] = [];
    const usedNames = new Map<string, number>();
    let skipped = 0;

    for (const rec of chosen) {
      const blob = await loadVideoBlob(rec.id);
      if (!blob || blob.size === 0) {
        skipped += 1;
        continue;
      }
      const baseKey = `${rec.scriptTitle}-${rec.mimeType}`;
      const count = (usedNames.get(baseKey) ?? 0) + 1;
      usedNames.set(baseKey, count);
      const name = buildRecordingFilename(
        rec.scriptTitle,
        rec.mimeType,
        count > 1 ? count : undefined,
      );
      files.push(new File([blob], name, { type: rec.mimeType || blob.type || 'video/webm' }));
    }
    return { files, skipped };
  };

  const downloadZip = async (files: File[]) => {
    const entries = await Promise.all(
      files.map(async (f) => ({
        name: f.name,
        data: new Uint8Array(await f.arrayBuffer()),
      })),
    );
    const zipBytes = buildStoredZip(entries);
    const zipBuffer = zipBytes.buffer.slice(
      zipBytes.byteOffset,
      zipBytes.byteOffset + zipBytes.byteLength,
    ) as ArrayBuffer;
    const zipBlob = new Blob([zipBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(zipBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `telepronto-${files.length}-videos.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleBatchExport = async () => {
    if (selectedCount === 0 || isBusy) return;
    setIsBusy(true);
    setStatusMessage(null);

    try {
      const { files, skipped } = await collectSelectedFiles();
      if (files.length === 0) {
        setStatusMessage('Os vídeos selecionados já não estão disponíveis neste dispositivo.');
        return;
      }

      // Inside the Android APK, blob downloads do not work in the WebView:
      // save each video through the native MediaStore plugin into the gallery.
      if (isNativeMediaExportAvailable()) {
        let savedCount = 0;
        for (const file of files) {
          try {
            const ok = await saveBlobToGalleryNative(
              file,
              file.name,
              file.type || 'video/mp4',
            );
            if (ok) savedCount += 1;
          } catch {
            // Continue with the remaining files
          }
        }
        if (savedCount === 0) {
          setStatusMessage('Não foi possível exportar os vídeos selecionados.');
          return;
        }
        const failed = files.length - savedCount;
        const parts = [
          savedCount === 1
            ? '1 vídeo guardado na galeria (álbum TelePronto).'
            : `${savedCount} vídeos guardados na galeria (álbum TelePronto).`,
        ];
        if (failed > 0) {
          parts.push(
            failed === 1
              ? '1 vídeo não foi guardado.'
              : `${failed} vídeos não foram guardados.`,
          );
        }
        if (skipped > 0) parts.push(`${skipped} indisponíveis.`);
        setStatusMessage(parts.join(' '));
        return;
      }

      if (files.length === 1) {
        const single = files[0];
        const url = URL.createObjectURL(single);
        const link = document.createElement('a');
        link.href = url;
        link.download = single.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatusMessage('1 vídeo exportado com sucesso.');
      } else {
        await downloadZip(files);
        setStatusMessage(
          skipped > 0
            ? `${files.length} vídeos exportados em ZIP (${skipped} indisponíveis).`
            : `${files.length} vídeos exportados num único ficheiro ZIP.`,
        );
      }
    } catch {
      setStatusMessage('Não foi possível exportar os vídeos selecionados.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBatchShare = async () => {
    if (selectedCount === 0 || isBusy) return;
    setIsBusy(true);
    setStatusMessage(null);

    try {
      const { files, skipped } = await collectSelectedFiles();
      if (files.length === 0) {
        setStatusMessage('Os vídeos selecionados já não estão disponíveis neste dispositivo.');
        return;
      }

      // Inside the Android APK, navigator.share is unavailable in the WebView:
      // open the native Android share sheet with the selected videos instead.
      if (isNativeMediaExportAvailable()) {
        const shared = await shareBlobsNative(
          files.map((file) => ({
            blob: file,
            fileName: file.name,
            mimeType: file.type || 'video/mp4',
          })),
          `TelePronto (${files.length} ${files.length === 1 ? 'vídeo' : 'vídeos'})`,
        );
        if (!shared) {
          setStatusMessage('Não foi possível partilhar os vídeos selecionados.');
          return;
        }
        setStatusMessage(
          skipped > 0
            ? `${files.length} ${files.length === 1 ? 'vídeo partilhado' : 'vídeos partilhados'} (${skipped} indisponíveis).`
            : `${files.length} ${files.length === 1 ? 'vídeo partilhado' : 'vídeos partilhados'}.`,
        );
        return;
      }

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title: `TelePronto (${files.length} vídeos)`,
          files,
        });
        setStatusMessage(
          skipped > 0
            ? `${files.length} vídeos partilhados (${skipped} indisponíveis).`
            : `${files.length} vídeos partilhados.`,
        );
        return;
      }

      // Fallback automático quando o browser não suporta partilha múltipla direta
      if (files.length === 1) {
        const url = URL.createObjectURL(files[0]);
        const link = document.createElement('a');
        link.href = url;
        link.download = files[0].name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatusMessage('Partilha direta indisponível neste navegador. O vídeo foi exportado.');
      } else {
        await downloadZip(files);
        setStatusMessage(
          'Partilha múltipla indisponível neste navegador. Os vídeos foram exportados em ZIP.',
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setStatusMessage('Não foi possível partilhar os vídeos selecionados.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmBatchDelete = () => {
    const ids = Array.from(selectedIds);
    onDeleteRecordings(ids);
    setConfirmDeleteOpen(false);
    exitSelectMode();
    setStatusMessage(`${ids.length} ${ids.length === 1 ? 'vídeo apagado' : 'vídeos apagados'}.`);
  };

  return (
    <div
      data-testid="gallery-screen"
      className="min-h-[100dvh] bg-[#F6F5F2] text-[#151716] flex flex-col"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 w-full border-b border-[#E3E1DB] bg-[#F6F5F2] pt-safe">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-2 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[12px] px-3 text-[16px] font-semibold text-[#151716] hover:bg-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            <span>Galeria</span>
          </button>

          {recordings.length > 0 && (
            <button
              type="button"
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[12px] px-3 text-[14px] font-semibold text-[#151716] hover:bg-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {selectMode ? (
                'Concluir'
              ) : (
                <>
                  <CheckSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Selecionar</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 sm:px-6 sm:pt-7 lg:px-8">
        <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-[24px] sm:text-[28px] font-bold tracking-[-0.02em] text-[#151716]">
              As minhas gravações
            </h1>
            <p className="mt-1 text-[13.5px] text-[#5F6360] tabular-nums">
              {recordings.length} {recordings.length === 1 ? 'vídeo guardado' : 'vídeos guardados'} neste dispositivo
            </p>
          </div>

          {recordings.length > 0 && (
            <div className="inline-flex items-center gap-1 rounded-[12px] bg-[#ECEAE4] p-1 self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'with-music', label: 'Com música' },
                  { id: 'original', label: 'Originais' },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-[10px] px-3.5 text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white font-semibold text-[#151716]'
                        : 'font-medium text-[#5F6360] hover:text-[#151716]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {selectMode && visibleRecordings.length > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#E8E5DE] bg-white px-4 py-2.5 text-[13px]">
            <span className="font-normal text-[#1C1B19] tabular-nums">
              {selectedCount}{' '}
              {selectedCount === 1 ? 'vídeo selecionado' : 'vídeos selecionados'}
            </span>
            <button
              type="button"
              onClick={toggleSelectAll}
              className="font-normal text-[#C8322B] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
            >
              {allVisibleSelected ? 'Limpar seleção' : 'Selecionar todos'}
            </button>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="mt-4 rounded-2xl border border-[#E8E5DE] bg-white px-4 py-3 text-[13px] font-light text-[#1C1B19]"
          >
            {statusMessage}
          </div>
        )}

        {visibleRecordings.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#E8E5DE] bg-white px-6 py-14 text-center">
            <Film className="mx-auto h-9 w-9 text-[#A8A39B]" strokeWidth={1.3} aria-hidden="true" />
            <p className="mt-3 text-[14px] font-light leading-relaxed text-[#6E6A63]">
              {recordings.length === 0
                ? 'Ainda não gravou nenhum vídeo. Volte ao Início e toque num roteiro para gravar.'
                : 'Nenhum vídeo nesta categoria.'}
            </p>
          </div>
        ) : (
          <div
            data-testid="gallery-grid"
            className="mt-5 sm:mt-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-3 lg:grid-cols-4"
          >
            {visibleRecordings.map((rec) => {
              const isSelected = selectedIds.has(rec.id);
              return (
                <article
                  key={rec.id}
                  className={`group relative overflow-hidden rounded-[14px] border bg-white transition-colors ${
                    isSelected ? 'border-[#C4271B]' : 'border-[#E3E1DB]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (selectMode) {
                        toggleSelect(rec.id);
                      } else {
                        onOpenRecording(rec.id);
                      }
                    }}
                    aria-label={
                      selectMode
                        ? `${isSelected ? 'Desmarcar' : 'Selecionar'} ${rec.scriptTitle}`
                        : `Abrir ${rec.scriptTitle}`
                    }
                    aria-pressed={selectMode ? isSelected : undefined}
                    className="block w-full text-left cursor-pointer"
                  >
                    <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#1B1E1C]">
                      {rec.isDemoPreview ? (
                        <img
                          src={STUDIO_PREVIEW_PORTRAIT_URL}
                          alt={rec.scriptTitle}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-center"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#1B1E1C] text-white/60">
                          <Play className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
                        </div>
                      )}

                      <span className="absolute bottom-2 right-2 rounded-[6px] bg-[#111312]/80 px-2 py-0.5 text-[11.5px] font-medium text-white tabular-nums">
                        {formatShortDuration(rec.durationSec)}
                      </span>

                      {selectMode && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                            isSelected
                              ? 'border-[#C4271B] bg-[#C4271B] text-white'
                              : 'border-white/80 bg-[#111312]/60 text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                      )}
                    </div>

                    <div className="p-2.5 sm:p-3">
                      <h2 className="font-display text-[13px] sm:text-[14px] font-medium tracking-[-0.01em] text-[#1C1B19] line-clamp-1">
                        {rec.scriptTitle}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-[11.5px] font-light text-[#8A857D]">
                        <span>{formatRelativeDate(rec.createdAt)}</span>
                        {rec.hasBackgroundMusic && (
                          <>
                            <span aria-hidden="true" className="text-[#C8C3BA]">·</span>
                            <span className="inline-flex items-center gap-1 font-normal text-[#4D4A45]">
                              <Music className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                              Com música
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {!selectMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectMode(true);
                        setSelectedIds(new Set([rec.id]));
                      }}
                      aria-label={`Selecionar ${rec.scriptTitle}`}
                      className="absolute left-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white opacity-90 backdrop-blur-sm transition-colors hover:bg-black/60 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Bottom Batch Action Bar */}
      {selectMode && selectedCount > 0 && (
        <div
          data-testid="batch-action-bar"
          className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E3E1DB] bg-[#F6F5F2] px-4 py-3 pb-safe"
        >
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={handleBatchExport}
              disabled={isBusy}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#C4271B] px-4 text-[14.5px] font-semibold text-white hover:bg-[#A62016] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{isBusy ? 'A preparar…' : 'Exportar'}</span>
            </button>

            <button
              type="button"
              onClick={handleBatchShare}
              disabled={isBusy}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#151716] px-4 text-[14.5px] font-semibold text-white hover:bg-[#2A2D2B] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Partilhar</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              disabled={isBusy}
              aria-label="Apagar selecionados"
              className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border border-[#E3E1DB] bg-white text-[#C4271B] hover:bg-[#FBF0EF] cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Apagar vídeos selecionados?"
        body={`Vai remover ${selectedCount} ${selectedCount === 1 ? 'vídeo' : 'vídeos'} deste dispositivo. Os seus roteiros continuam guardados.`}
        confirmLabel="Apagar vídeos"
        cancelLabel="Cancelar"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmBatchDelete}
      />
    </div>
  );
}
