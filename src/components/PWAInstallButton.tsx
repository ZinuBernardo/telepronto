import { useState } from 'react';
import { Download } from 'lucide-react';
import { isIOSDevice, isStandalonePWA } from '../utils/appVersion';
import { IOSInstallModal } from './IOSInstallModal';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export function PWAInstallButton({ variant = 'compact' }: PWAInstallButtonProps) {
  const isIOS = isIOSDevice();
  const isStandalone = isStandalonePWA();
  const [showGuide, setShowGuide] = useState(false);

  // PWA install UI is shown strictly on iOS browsers outside standalone mode
  if (!isIOS) {
    return null;
  }

  if (isStandalone) {
    if (variant === 'card') {
      return (
        <p className="text-[13.5px] text-[#5F6360]">
          O TelePronto já está instalado no ecrã principal deste iPhone.
        </p>
      );
    }
    return null;
  }

  if (variant === 'compact') {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[12px] px-2.5 text-[14px] font-medium text-[#151716] hover:bg-[#ECEAE4] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Instalar</span>
        </button>

        <IOSInstallModal open={showGuide} onClose={() => setShowGuide(false)} />
      </>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <p className="text-[13.5px] leading-relaxed text-[#5F6360]">
          Adiciona o TelePronto ao ecrã inicial do Safari para abrir em ecrã inteiro e gravar mesmo sem internet.
        </p>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-[14px] bg-[#151716] px-5 text-[14.5px] font-semibold text-white hover:bg-[#2A2D2B] whitespace-nowrap cursor-pointer"
        >
          <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Instalar no iPhone
        </button>
      </div>

      <IOSInstallModal open={showGuide} onClose={() => setShowGuide(false)} />
    </>
  );
}
