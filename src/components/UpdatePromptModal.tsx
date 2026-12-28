import { RefreshCw, X } from 'lucide-react';

interface UpdatePromptModalProps {
  open: boolean;
  isUpdating: boolean;
  remoteVersion?: string | null;
  remoteSizeMb?: string | null;
  downloadProgress?: number | null;
  permissionNeeded?: boolean;
  errorMessage?: string | null;
  onUpdateNow: () => void;
  onDismiss: () => void;
}

export function UpdatePromptModal({
  open,
  isUpdating,
  remoteVersion,
  remoteSizeMb,
  downloadProgress,
  permissionNeeded = false,
  errorMessage,
  onUpdateNow,
  onDismiss,
}: UpdatePromptModalProps) {
  if (!open) return null;

  const metaParts: string[] = [];
  if (remoteVersion) metaParts.push(`Versão ${remoteVersion}`);
  if (remoteSizeMb) metaParts.push(`${remoteSizeMb} MB`);
  const metaLine = metaParts.join(' · ');

  const primaryLabel = isUpdating
    ? typeof downloadProgress === 'number'
      ? `A transferir… ${downloadProgress}%`
      : 'A atualizar…'
    : permissionNeeded
      ? 'Instalar atualização'
      : 'Atualizar agora';

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-labelledby="update-prompt-title"
      data-testid="update-prompt-dialog"
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto max-w-md rounded-[14px] border border-[#E3E1DB] bg-white p-5 text-[#151716]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FBF0EF] text-[#C4271B]"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={2} />
          </span>
          <div>
            <h2 id="update-prompt-title" className="text-[16px] font-semibold text-[#151716]">
              Nova atualização disponível
            </h2>
            {metaLine && (
              <p className="mt-0.5 text-[12.5px] font-medium text-[#5F6360] tabular-nums">
                {metaLine}
              </p>
            )}
            <p className="mt-1 text-[13.5px] leading-relaxed text-[#5F6360]">
              {permissionNeeded
                ? 'Ativa "Permitir desta fonte" nas definições e volta aqui para concluir a instalação.'
                : 'Há melhorias prontas para o TelePronto. Os seus roteiros e vídeos continuam guardados.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          disabled={isUpdating}
          aria-label="Fechar aviso de atualização"
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#5F6360] hover:bg-[#F6F5F2] hover:text-[#151716] cursor-pointer disabled:opacity-40 -mt-2 -mr-2"
        >
          <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {isUpdating && typeof downloadProgress === 'number' && (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEAE4]"
          role="progressbar"
          aria-valuenow={downloadProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-[#151716] transition-all duration-150"
            style={{ width: `${downloadProgress}%` }}
          />
        </div>
      )}

      {errorMessage && (
        <p className="mt-3 text-[13px] font-medium text-[#C4271B]" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onUpdateNow}
          disabled={isUpdating}
          data-testid="update-now-button"
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[14px] bg-[#151716] px-4 text-[14.5px] font-semibold text-white hover:bg-[#2A2D2B] cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="tabular-nums">{primaryLabel}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          disabled={isUpdating}
          className="inline-flex h-12 items-center justify-center rounded-[14px] border border-[#E3E1DB] bg-white px-4 text-[14px] font-semibold text-[#151716] hover:bg-[#F6F5F2] cursor-pointer disabled:opacity-50"
        >
          Mais tarde
        </button>
      </div>
    </div>
  );
}
