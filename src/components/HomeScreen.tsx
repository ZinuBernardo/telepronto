import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Film,
  MessageCircle,
  MoreVertical,
  Pencil,
  Play,
  Trash2,
} from 'lucide-react';
import type { Recording, Script, Settings } from '../types/telepronto';
import {
  PT_COPY,
  SCRIPT_TEMPLATES,
  WHATSAPP_FEEDBACK_URL,
  type ScriptTemplate,
} from '../utils/copy';
import {
  countWords,
  estimateDurationSeconds,
  formatRelativeDate,
  formatShortDuration,
  getScriptPreview,
} from '../utils/teleprompter';
import { ConfirmDialog } from './ConfirmDialog';
import { PWAInstallButton } from './PWAInstallButton';

interface HomeScreenProps {
  scripts: Script[];
  recordings: Recording[];
  settings: Settings;
  onCreateScript: () => void;
  onCreateFromTemplate: (template: ScriptTemplate) => void;
  onEditScript: (scriptId: string) => void;
  onRecordScript: (scriptId: string) => void;
  onDuplicateScript: (scriptId: string) => void;
  onDeleteScript: (scriptId: string) => void;
  onOpenRecording: (recordingId: string) => void;
  onOpenGallery: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  scripts,
  recordings,
  settings,
  onCreateScript,
  onCreateFromTemplate,
  onEditScript,
  onRecordScript,
  onDuplicateScript,
  onDeleteScript,
  onOpenRecording,
  onOpenGallery,
  onOpenSettings,
}: HomeScreenProps) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Script | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId]);

  return (
    <div className="min-h-[100dvh] bg-[#F6F5F2] text-[#151716] flex flex-col">
      {/* Flat Top Header aligned to mockup */}
      <header className="sticky top-0 z-20 w-full bg-[#F6F5F2] pt-safe border-b border-[#E3E1DB]">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-2 px-4 sm:px-6">
          <h1 className="text-[28px] font-bold leading-none tracking-[-0.02em] text-[#151716]">
            {PT_COPY.home.title}
          </h1>

          <div className="flex items-center shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onOpenGallery}
              aria-label="Galeria"
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-[12px] px-2 text-[14px] font-medium text-[#5F6360] transition-colors hover:bg-[#ECEAE4] hover:text-[#151716] cursor-pointer"
            >
              <Film className="h-5 w-5 sm:hidden" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Galeria</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[48px] items-center justify-center rounded-[12px] px-2.5 text-[15px] font-medium text-[#151716] transition-colors hover:bg-[#ECEAE4] cursor-pointer whitespace-nowrap"
            >
              {PT_COPY.settings.title}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 pb-28 sm:pb-12">
        {scripts.length === 0 ? (
          <div
            data-testid="empty-scripts-state"
            className="mx-4 mt-8 rounded-[14px] border border-[#E3E1DB] bg-white px-6 py-12 text-center sm:mx-6"
          >
            <h2 className="text-[18px] font-semibold text-[#151716]">
              Sem roteiros ainda
            </h2>
            <p className="mx-auto mt-2 max-w-xs text-[14px] leading-relaxed text-[#5F6360]">
              {PT_COPY.home.emptyMessage}
            </p>
            <button
              type="button"
              onClick={onCreateScript}
              className="mt-6 inline-flex h-14 w-full max-w-xs items-center justify-center rounded-[14px] bg-[#151716] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#2A2D2B] cursor-pointer"
            >
              {PT_COPY.home.newScript}
            </button>

            <div className="mx-auto mt-6 max-w-sm border-t border-[#E3E1DB] pt-5">
              <p className="text-[12.5px] font-medium text-[#5F6360]">
                Ou comece com um modelo pronto:
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SCRIPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onCreateFromTemplate(tpl)}
                    className="inline-flex min-h-[40px] items-center rounded-[10px] border border-[#E3E1DB] bg-[#F6F5F2] px-3.5 text-[13.5px] font-medium text-[#151716] transition-colors hover:bg-[#ECEAE4] cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <ul
            data-testid="scripts-list"
            className="bg-white border-b border-[#E3E1DB] divide-y divide-[#E3E1DB] sm:mx-6 sm:mt-4 sm:border sm:rounded-[14px]"
          >
            {scripts.map((script) => {
              const words = countWords(script.body);
              const estSec = estimateDurationSeconds(words, settings.speed);
              const title = script.title.trim() || PT_COPY.home.untitled;
              const menuOpen = openMenuId === script.id;

              return (
                <li
                  key={script.id}
                  className="relative flex items-center gap-1 pl-4 pr-2 py-3.5 sm:pl-5 sm:pr-3 transition-colors hover:bg-[#FAF9F7]"
                >
                  <button
                    type="button"
                    onClick={() => onEditScript(script.id)}
                    className="min-w-0 flex-1 text-left py-1 cursor-pointer"
                  >
                    <span className="block text-[16px] font-semibold leading-snug text-[#151716] truncate">
                      {title}
                    </span>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-[#5F6360] truncate">
                      {getScriptPreview(script.body)}
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[12px] text-[#5F6360] tabular-nums">
                      <span>{formatShortDuration(estSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(script.updatedAt)}</span>
                    </div>
                  </button>

                  <div className="flex items-center shrink-0">
                    <div className="relative" ref={menuOpen ? menuContainerRef : undefined}>
                      <button
                        type="button"
                        onClick={() => setOpenMenuId(menuOpen ? null : script.id)}
                        aria-label={`Opções para ${title}`}
                        aria-expanded={menuOpen}
                        aria-haspopup="menu"
                        className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#5F6360] transition-colors hover:bg-[#ECEAE4] hover:text-[#151716] cursor-pointer"
                      >
                        <MoreVertical className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </button>

                      {menuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-12 z-30 w-44 rounded-[12px] border border-[#E3E1DB] bg-white py-1"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onEditScript(script.id);
                            }}
                            className="flex min-h-[48px] w-full items-center gap-2.5 px-4 text-left text-[15px] font-medium text-[#151716] hover:bg-[#F6F5F2] cursor-pointer"
                          >
                            <Pencil className="h-4 w-4 text-[#5F6360]" strokeWidth={1.75} aria-hidden="true" />
                            {PT_COPY.home.menuEdit}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              onDuplicateScript(script.id);
                            }}
                            className="flex min-h-[48px] w-full items-center gap-2.5 px-4 text-left text-[15px] font-medium text-[#151716] hover:bg-[#F6F5F2] cursor-pointer"
                          >
                            <Copy className="h-4 w-4 text-[#5F6360]" strokeWidth={1.75} aria-hidden="true" />
                            {PT_COPY.home.menuDuplicate}
                          </button>
                          <div className="my-1 border-t border-[#E3E1DB]" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuId(null);
                              setDeleteTarget(script);
                            }}
                            className="flex min-h-[48px] w-full items-center gap-2.5 px-4 text-left text-[15px] font-medium text-[#C4271B] hover:bg-[#FBF0EF] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            {PT_COPY.home.menuDelete}
                          </button>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRecordScript(script.id)}
                      aria-label={`${PT_COPY.home.recordQuick} ${title}`}
                      className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#E3E1DB] bg-white transition-colors hover:border-[#C4271B] active:bg-[#FBF0EF] cursor-pointer"
                    >
                      <span
                        className="block h-[18px] w-[18px] rounded-full bg-[#C4271B]"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Discreet desktop CTA below list */}
        {scripts.length > 0 && (
          <div className="hidden sm:block px-6 mt-5">
            <button
              type="button"
              onClick={onCreateScript}
              className="flex h-14 w-full items-center justify-center rounded-[14px] bg-[#151716] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#2A2D2B] cursor-pointer"
            >
              {PT_COPY.home.newScript}
            </button>
          </div>
        )}

        {/* Secondary section: Recent recordings (preserved feature, flat style) */}
        {recordings.length > 0 && (
          <section className="mx-4 mt-6 rounded-[14px] border border-[#E3E1DB] bg-white sm:mx-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#E3E1DB] px-4 py-2">
              <h2 className="text-[14px] font-semibold text-[#151716]">
                {PT_COPY.home.recentTakesLabel}
              </h2>
              <button
                type="button"
                onClick={onOpenGallery}
                className="inline-flex min-h-[48px] items-center px-2 text-[13.5px] font-medium text-[#5F6360] hover:text-[#151716] cursor-pointer"
              >
                Ver todas ({recordings.length})
              </button>
            </div>
            <ul className="divide-y divide-[#E3E1DB]">
              {recordings.slice(0, 3).map((rec) => (
                <li key={rec.id}>
                  <button
                    type="button"
                    onClick={() => onOpenRecording(rec.id)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#FAF9F7] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#151716] truncate">
                        {rec.scriptTitle}
                      </div>
                      <div className="text-[12px] text-[#5F6360] tabular-nums">
                        {formatShortDuration(rec.durationSec)} · {formatRelativeDate(rec.createdAt)}
                        {rec.hasBackgroundMusic ? ' · Com música' : ''}
                      </div>
                    </div>
                    <Play className="h-4 w-4 shrink-0 text-[#5F6360]" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mx-4 mt-6 flex justify-center sm:mx-6">
          <a
            href={WHATSAPP_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="whatsapp-feedback-home"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] px-4 text-[13.5px] font-medium text-[#5F6360] transition-colors hover:bg-[#ECEAE4] hover:text-[#151716]"
          >
            <MessageCircle className="h-4 w-4 text-[#1E8E4E]" strokeWidth={1.75} aria-hidden="true" />
            <span>Enviar opinião pelo WhatsApp</span>
          </a>
        </div>
      </main>

      {/* Mobile Docked Primary CTA matching mockup: solid #151716, 56px tall, 14px radius */}
      {scripts.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-20 sm:hidden bg-[#F6F5F2] border-t border-[#E3E1DB] px-4 pt-3 pb-safe">
          <div className="pb-3">
            <button
              type="button"
              onClick={onCreateScript}
              className="flex h-14 w-full items-center justify-center rounded-[14px] bg-[#151716] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#2A2D2B] active:bg-[#0D0E0E] cursor-pointer"
            >
              {PT_COPY.home.newScript}
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={PT_COPY.home.deleteTitle}
        body={
          deleteTarget
            ? `«${deleteTarget.title.trim() || PT_COPY.home.untitled}» — ${PT_COPY.home.deleteBody}`
            : ''
        }
        confirmLabel={PT_COPY.home.deleteConfirm}
        cancelLabel={PT_COPY.home.cancel}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteScript(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
