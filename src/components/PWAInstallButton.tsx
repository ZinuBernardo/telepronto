import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!showGuide) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGuide]);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <p className="text-[13.5px] text-[#5F6360]">
          O TelePronto já está instalado neste dispositivo.
        </p>
      );
    }
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  if (variant === 'compact') {
    if (!isInstallable && !isIOS) return null;
    return (
      <>
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[12px] px-2.5 text-[14px] font-medium text-[#151716] hover:bg-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Instalar</span>
        </button>

        {showGuide && (
          <InstallGuideDialog isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <p className="text-[13.5px] leading-relaxed text-[#5F6360]">
          Instale o TelePronto no ecrã inicial do telemóvel para abrir em ecrã inteiro e gravar mesmo sem internet.
        </p>
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#151716] px-5 text-[14.5px] font-semibold text-white hover:bg-[#2A2D2B] whitespace-nowrap cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {isInstallable ? 'Instalar no telemóvel' : 'Como instalar no telemóvel'}
        </button>
      </div>

      {showGuide && (
        <InstallGuideDialog isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
}

function InstallGuideDialog({ isIOS, onClose }: { isIOS: boolean; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111312]/60 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[14px] border border-[#E3E1DB] bg-white p-6 text-[#151716]"
      >
        <h2 id="install-guide-title" className="text-[19px] font-semibold">
          {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar no Android'}
        </h2>
        {isIOS ? (
          <ol className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#5F6360] list-decimal list-inside">
            <li>Toque no botão <strong className="font-semibold text-[#151716]">Partilhar</strong> na barra do Safari.</li>
            <li>Desloque para baixo e escolha <strong className="font-semibold text-[#151716]">Ecrã principal</strong>.</li>
            <li>Confirme tocando em <strong className="font-semibold text-[#151716]">Adicionar</strong>.</li>
          </ol>
        ) : (
          <ol className="mt-3 space-y-2 text-[14px] leading-relaxed text-[#5F6360] list-decimal list-inside">
            <li>Abra este endereço no <strong className="font-semibold text-[#151716]">Chrome</strong> do Android.</li>
            <li>Toque no menu <strong className="font-semibold text-[#151716]">⋮</strong> no canto superior direito.</li>
            <li>Escolha <strong className="font-semibold text-[#151716]">Instalar app</strong> ou <strong className="font-semibold text-[#151716]">Adicionar ao ecrã inicial</strong>.</li>
          </ol>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-6 h-12 w-full rounded-[14px] bg-[#ECEAE4] text-[14.5px] font-semibold text-[#151716] hover:bg-[#E3E1DB] cursor-pointer"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
