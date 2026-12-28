import { PlusSquare, Share, X } from 'lucide-react';

interface IOSInstallModalProps {
  open: boolean;
  onClose: () => void;
  onOpenApp?: () => void;
}

export function IOSInstallModal({ open, onClose, onOpenApp }: IOSInstallModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#111110]/45 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ios-install-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] rounded-[20px] border border-[#E9E8E3] bg-white p-6 text-[#111110]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/apple-touch-icon.png"
              alt=""
              aria-hidden="true"
              className="h-11 w-11 shrink-0 rounded-[12px] border border-[#EFEFED]"
            />
            <div>
              <h2
                id="ios-install-title"
                className="text-[17px] font-bold tracking-[-0.02em] text-[#111110]"
              >
                Instalar no iPhone
              </h2>
              <p className="text-[13px] text-[#61605B]">TelePronto · Ecrã principal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar instruções"
            className="-mt-1 -mr-1 inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#61605B] hover:bg-[#F1F1EE] hover:text-[#111110]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <p className="mt-4 text-[14px] leading-[1.55] text-[#4A4945]">
          Adiciona o TelePronto ao ecrã inicial do Safari para abrir em ecrã inteiro e gravar mesmo
          offline.
        </p>

        <ol className="mt-4 divide-y divide-[#EFEFED] border-t border-b border-[#EFEFED]">
          <li className="flex items-start gap-3 py-3.5 text-[14px] leading-[1.45]">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F1EE] text-[#111110]">
              <Share className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span>
              Toca no ícone <strong className="font-semibold text-[#111110]">Partilhar</strong> na
              barra do Safari.
            </span>
          </li>
          <li className="flex items-start gap-3 py-3.5 text-[14px] leading-[1.45]">
            <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F1F1EE] text-[#111110]">
              <PlusSquare className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span>
              Desce e escolhe{' '}
              <strong className="font-semibold text-[#111110]">Adicionar ao Ecrã Principal</strong>,
              depois toca em <strong className="font-semibold text-[#111110]">Adicionar</strong>.
            </span>
          </li>
        </ol>

        <div className="mt-5 flex flex-col gap-2.5">
          {onOpenApp && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenApp();
              }}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#111110] px-5 text-[14px] font-semibold text-white hover:bg-[#2B2B29]"
            >
              Abrir TelePronto agora
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#F1F1EE] px-5 text-[14px] font-semibold text-[#111110] hover:bg-[#E7E6E2]"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
}
