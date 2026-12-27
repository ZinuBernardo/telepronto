import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import type { Script, Settings } from '../types/telepronto';
import { deriveTitleFromFilename } from '../utils/colorFilters';
import { PT_COPY, SCRIPT_TEMPLATES, type ScriptTemplate } from '../utils/copy';
import {
  countWords,
  estimateDurationSeconds,
  formatEstimatedReadTime,
} from '../utils/teleprompter';

interface EditorScreenProps {
  script: Script;
  isNew: boolean;
  settings: Settings;
  onUpdate: (patch: Partial<Pick<Script, 'title' | 'body'>>) => void;
  onBack: () => void;
  onRecord: () => void;
}

export function EditorScreen({
  script,
  settings,
  onUpdate,
  onBack,
  onRecord,
}: EditorScreenProps) {
  const [title, setTitle] = useState(script.title);
  const [body, setBody] = useState(script.body);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTitle(script.title);
    setBody(script.body);
    setSaveStatus('saved');
  }, [script.id]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedbackMsg(null), 3200);
  };

  const scheduleSave = (nextTitle: string, nextBody: string) => {
    setSaveStatus('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      onUpdate({ title: nextTitle, body: nextBody });
      setSaveStatus('saved');
    }, 180);
  };

  const handleTitleChange = (value: string) => {
    setTitle(value);
    scheduleSave(value, body);
  };

  const handleBodyChange = (value: string) => {
    setBody(value);
    scheduleSave(title, value);
  };

  const handleFlushAndGo = (callback: () => void) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    onUpdate({ title, body });
    setSaveStatus('saved');
    callback();
  };

  const handlePaste = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        showFeedback(PT_COPY.editor.pasteError);
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showFeedback(PT_COPY.editor.pasteError);
        return;
      }
      const nextBody = body.trim() ? `${body.trimEnd()}\n\n${text.trim()}` : text.trim();
      setBody(nextBody);
      onUpdate({ title, body: nextBody });
      setSaveStatus('saved');
      showFeedback(PT_COPY.editor.pastedToast);
    } catch {
      showFeedback(PT_COPY.editor.pasteError);
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const content = await file.text();
      const trimmed = content.trim();
      if (!trimmed) {
        showFeedback('O ficheiro selecionado está vazio.');
        return;
      }
      const nextTitle = title.trim() ? title : deriveTitleFromFilename(file.name);
      const nextBody = body.trim() ? `${body.trimEnd()}\n\n${trimmed}` : trimmed;
      setTitle(nextTitle);
      setBody(nextBody);
      onUpdate({ title: nextTitle, body: nextBody });
      setSaveStatus('saved');
      showFeedback('Roteiro importado.');
    } catch {
      showFeedback('Não foi possível ler este ficheiro de texto.');
    }
  };

  const handleApplyTemplate = (template: ScriptTemplate) => {
    const nextTitle = title.trim() ? title : template.title;
    setTitle(nextTitle);
    setBody(template.body);
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    onUpdate({ title: nextTitle, body: template.body });
    setSaveStatus('saved');
    showFeedback(`Modelo «${template.label}» aplicado.`);
  };

  const words = countWords(body);
  const estSeconds = estimateDurationSeconds(words, settings.speed);

  return (
    <div className="min-h-[100dvh] bg-white sm:bg-[#F6F5F2] text-[#151716] flex flex-col">
      {/* Header matching mockup */}
      <header className="sticky top-0 z-20 w-full bg-white sm:bg-[#F6F5F2] pt-safe">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-4 px-2 sm:px-6">
          <button
            type="button"
            onClick={() => handleFlushAndGo(onBack)}
            className="inline-flex min-h-[48px] items-center rounded-[12px] px-3 text-[15px] font-medium text-[#151716] transition-colors hover:bg-[#ECEAE4] cursor-pointer whitespace-nowrap"
          >
            {PT_COPY.editor.back}
          </button>

          <span
            aria-live="polite"
            className="pr-2 text-[13px] font-normal text-[#5F6360] whitespace-nowrap shrink-0"
          >
            {saveStatus === 'saved' ? PT_COPY.editor.saved : PT_COPY.editor.saving}
          </span>
        </div>
      </header>

      {/* Editor Body */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col bg-white pb-36 sm:my-2 sm:rounded-[14px] sm:border sm:border-[#E3E1DB] sm:pb-6">
        <div className="flex flex-1 flex-col px-4 pt-2 sm:px-8 sm:pt-6">
          <label htmlFor="script-title-input" className="sr-only">
            {PT_COPY.editor.titleLabel}
          </label>
          <input
            id="script-title-input"
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder={PT_COPY.editor.titlePlaceholder}
            className="w-full border-b border-[#E3E1DB] bg-transparent pb-3 text-[24px] font-semibold leading-snug tracking-[-0.02em] text-[#151716] placeholder:text-[#8E928F] focus:border-[#151716] focus:outline-none sm:text-[26px]"
          />

          {!body.trim() && (
            <div className="mt-3.5" data-testid="script-templates-bar">
              <p className="text-[12.5px] font-medium text-[#5F6360]">Modelos prontos:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SCRIPT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="inline-flex min-h-[38px] items-center rounded-[10px] border border-[#E3E1DB] bg-[#F6F5F2] px-3 text-[13px] font-medium text-[#151716] transition-colors hover:bg-[#ECEAE4] cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label htmlFor="script-body-input" className="sr-only">
            {PT_COPY.editor.bodyLabel}
          </label>
          <textarea
            id="script-body-input"
            value={body}
            onChange={(e) => handleBodyChange(e.target.value)}
            placeholder={PT_COPY.editor.bodyPlaceholder}
            rows={12}
            className="mt-4 w-full flex-1 resize-none bg-transparent text-[17px] font-normal leading-[1.6] text-[#151716] placeholder:text-[#8E928F] focus:outline-none"
          />

          {feedbackMsg && (
            <p role="status" className="mt-3 text-[13px] font-medium text-[#5F6360]">
              {feedbackMsg}
            </p>
          )}
        </div>

        {/* Hidden file input for .txt / .md import */}
        <input
          ref={fileInputRef}
          data-testid="import-script-input"
          type="file"
          accept=".txt,.md,text/plain"
          onChange={handleImportFile}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />

        {/* Desktop Footer inside card */}
        <div className="hidden sm:block border-t border-[#E3E1DB] mt-4 pt-2 px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[13.5px] text-[#5F6360] tabular-nums">
              <span>
                {words} {words === 1 ? PT_COPY.editor.wordsSingular : PT_COPY.editor.wordsPlural}
              </span>
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>{formatEstimatedReadTime(estSeconds)}</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                data-testid="import-script-button"
                aria-label="Importar ficheiro de texto"
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[12px] px-3 text-[14px] font-medium text-[#5F6360] hover:bg-[#F6F5F2] hover:text-[#151716] cursor-pointer"
              >
                <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>.txt</span>
              </button>
              <button
                type="button"
                onClick={handlePaste}
                className="inline-flex min-h-[48px] items-center rounded-[12px] px-3 text-[14.5px] font-semibold text-[#151716] hover:bg-[#F6F5F2] cursor-pointer"
              >
                {PT_COPY.editor.paste}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleFlushAndGo(onRecord)}
            className="mt-2 flex h-14 w-full items-center justify-center rounded-[14px] bg-[#C4271B] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#A62016] cursor-pointer"
          >
            {PT_COPY.editor.record}
          </button>
        </div>
      </main>

      {/* Mobile Sticky Bottom Footer matching mockup */}
      <div className="fixed bottom-0 left-0 right-0 z-20 sm:hidden border-t border-[#E3E1DB] bg-white px-4 pb-safe">
        <div className="flex items-center justify-between gap-2 min-h-[48px]">
          <div className="text-[13px] text-[#5F6360] tabular-nums truncate">
            <span>
              {words} {words === 1 ? PT_COPY.editor.wordsSingular : PT_COPY.editor.wordsPlural}
            </span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>{formatEstimatedReadTime(estSeconds)}</span>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Importar ficheiro de texto"
              className="inline-flex h-12 w-12 items-center justify-center rounded-[12px] text-[#5F6360] hover:bg-[#F6F5F2] hover:text-[#151716] cursor-pointer"
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handlePaste}
              className="inline-flex h-12 items-center justify-center rounded-[12px] px-3 text-[14.5px] font-semibold text-[#151716] hover:bg-[#F6F5F2] cursor-pointer"
            >
              {PT_COPY.editor.paste}
            </button>
          </div>
        </div>

        <div className="pb-3">
          <button
            type="button"
            onClick={() => handleFlushAndGo(onRecord)}
            className="flex h-14 w-full items-center justify-center rounded-[14px] bg-[#C4271B] px-6 text-[16px] font-semibold text-white transition-colors hover:bg-[#A62016] active:bg-[#8E1B12] cursor-pointer"
          >
            {PT_COPY.editor.record}
          </button>
        </div>
      </div>
    </div>
  );
}
