import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  ChevronDown,
  Clapperboard,
  Eye,
  Gauge,
  Pause,
  Play,
  Share,
  SquarePen,
  WifiOff,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import { WHATSAPP_FEEDBACK_URL } from '../utils/copy';
import { isIOSDevice } from '../utils/appVersion';
import { IOSInstallModal } from './IOSInstallModal';

interface LandingPageProps {
  onOpenApp?: () => void;
}

const DEFAULT_GITHUB_REPO = 'ZinuBernardo/telepronto';
const MIN_SHOW_DOWNLOADS = 0;

type FeatureVisualId = 'lens' | 'rhythm' | 'zoom' | 'notes' | 'offline' | 'clean';

interface FeatureItem {
  title: string;
  body: string;
  icon: LucideIcon;
  visual: FeatureVisualId;
  /** Gradient classes for the mini illustration area */
  tint: string;
  /** Classes for the small icon tile next to the title */
  tile: string;
}

const FEATURES: FeatureItem[] = [
  {
    title: 'Texto junto à lente',
    body: 'O olhar fica perto da câmara. Também há modo de ecrã inteiro.',
    icon: Eye,
    visual: 'lens',
    tint: 'from-[#EAF2FE] to-[#F6FAFF]',
    tile: 'bg-[#D9E7FD] text-[#2463D8]',
  },
  {
    title: 'Ao teu ritmo',
    body: 'Ajusta a velocidade e o tamanho da letra.',
    icon: Gauge,
    visual: 'rhythm',
    tint: 'from-[#FFF3E0] to-[#FFFAF2]',
    tile: 'bg-[#FCE3C2] text-[#B45309]',
  },
  {
    title: 'Zoom e brilho/exposição',
    body: 'Aproxima, afasta e ajusta a exposição, conforme a tua câmara permitir.',
    icon: ZoomIn,
    visual: 'zoom',
    tint: 'from-[#F1ECFE] to-[#F9F7FF]',
    tile: 'bg-[#E2D9FD] text-[#6D4AE8]',
  },
  {
    title: 'Roteiros no telemóvel',
    body: 'Os textos ficam guardados no teu aparelho.',
    icon: SquarePen,
    visual: 'notes',
    tint: 'from-[#E7F5EC] to-[#F5FBF7]',
    tile: 'bg-[#CDEAD8] text-[#16794D]',
  },
  {
    title: 'Funciona offline',
    body: 'Grava sem internet e sem criar conta.',
    icon: WifiOff,
    visual: 'offline',
    tint: 'from-[#FCEDEA] to-[#FFF8F6]',
    tile: 'bg-[#F8D5CF] text-[#B02116]',
  },
  {
    title: 'Sem anúncios',
    body: 'Nada te interrompe a meio da gravação.',
    icon: BadgeCheck,
    visual: 'clean',
    tint: 'from-[#F0EFEB] to-[#FAFAF8]',
    tile: 'bg-[#E4E2DC] text-[#111110]',
  },
];

const THREE_STEPS = [
  {
    title: 'Escreve o roteiro',
    body: 'Escreve ou cola o teu roteiro.',
    icon: SquarePen,
    tile: 'text-[#2463D8]',
  },
  {
    title: 'Grava a ler',
    body: 'Toca em gravar e lê o texto que sobe no ecrã.',
    icon: Clapperboard,
    tile: 'text-[#B02116]',
  },
  {
    title: 'Revê e partilha',
    body: 'Revê o vídeo, guarda na galeria e partilha.',
    icon: Share,
    tile: 'text-[#16794D]',
  },
] as const;

const INSTALL_STEPS = [
  'Toca em "Baixar para Android" e espera o fim da transferência.',
  'Abre o ficheiro APK transferido.',
  'Se o Android pedir, permite instalar apps desta fonte e conclui. Depois podes desativar essa permissão.',
] as const;

const INSTALL_STEPS_IOS = [
  'Abre este site no Safari do teu iPhone ou iPad.',
  'Toca no ícone Partilhar na barra inferior do Safari.',
  'Escolhe "Adicionar ao Ecrã Principal" e confirma em "Adicionar".',
] as const;

const FAQ_ITEMS = [
  {
    q: 'O texto aparece no vídeo?',
    a: 'Não. O teleprompter só aparece no teu ecrã.',
  },
  {
    q: 'Os meus roteiros vão para a internet?',
    a: 'Não. Ficam guardados no telemóvel. Se desinstalares a app, são apagados.',
  },
  {
    q: 'Funciona no iPhone?',
    a: 'Sim. No iPhone o TelePronto funciona pelo Safari, sem precisar da App Store. Adiciona-o ao ecrã inicial para abrir como uma app.',
  },
  {
    q: 'Como uso no iPhone?',
    a: '1. Abre este site no Safari. 2. Toca em Partilhar → "Adicionar ao Ecrã Principal" → "Adicionar". 3. Abre o TelePronto pelo ícone no ecrã inicial. 4. Escreve ou cola o roteiro e toca em Gravar. 5. Na primeira vez, aceita o acesso à câmara e ao microfone. O texto sobe no ecrã enquanto a câmara frontal grava, e o vídeo fica guardado na galeria do telemóvel.',
  },
  {
    q: 'Como atualizo a app?',
    a: 'No Android, a app avisa quando houver uma nova versão. No iPhone, atualiza automaticamente pelo Safari.',
  },
] as const;

function TeleProntoLogo({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <img
      src="/icon.svg"
      alt=""
      aria-hidden="true"
      className={`shrink-0 rounded-[8px] ${className}`}
    />
  );
}

function detectGitHubRepo(): string {
  if (typeof window === 'undefined') return DEFAULT_GITHUB_REPO;
  const params = new URLSearchParams(window.location.search || '');
  const fromQuery = (params.get('repo') || '').trim();
  if (fromQuery.includes('/')) return fromQuery;
  if (DEFAULT_GITHUB_REPO.includes('/')) return DEFAULT_GITHUB_REPO.trim();
  const host = window.location.hostname || '';
  if (host.endsWith('.github.io')) {
    const owner = host.replace('.github.io', '');
    const pathParts = (window.location.pathname || '/').split('/').filter(Boolean);
    const repo = pathParts[0] || '';
    if (owner && repo) return `${owner}/${repo}`;
  }
  return '';
}

/** Adds `.is-visible` to `[data-reveal]` elements as they scroll into view. */
function useScrollReveal() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      nodes.forEach((node) => node.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
}

function FeatureVisual({ id }: { id: FeatureVisualId }) {
  if (id === 'lens') {
    return (
      <div className="flex h-full items-center justify-center gap-4">
        <div className="relative grid h-14 w-14 place-items-center rounded-full bg-white shadow-[0_8px_20px_-10px_rgba(36,99,216,0.55)] ring-1 ring-[#CFE0FC]">
          <span
            aria-hidden="true"
            className="tp-ping-ring absolute inset-0 rounded-full border-2 border-[#3B82F6]/45"
          />
          <Eye className="h-6 w-6 text-[#2463D8]" strokeWidth={1.9} aria-hidden="true" />
        </div>
        <div className="flex w-[112px] flex-col gap-[7px]" aria-hidden="true">
          {[100, 74, 88, 52].map((w, i) => (
            <span
              key={i}
              className="tp-text-line block h-[7px] rounded-full bg-[#3B82F6]/35"
              style={{ width: `${w}%`, animationDelay: `${i * 0.4}s` }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (id === 'rhythm') {
    return (
      <div className="flex h-full items-center justify-center" aria-hidden="true">
        <div className="flex h-[54px] items-end gap-[6px]">
          {[16, 34, 24, 46, 30, 54, 22, 40, 18].map((h, i) => (
            <span
              key={i}
              className="tp-eq-bar block w-[7px] rounded-full bg-[#E08A1E]"
              style={{
                height: `${h}px`,
                animationDelay: `${(i % 5) * 0.14}s`,
                animationDuration: `${0.8 + (i % 3) * 0.18}s`,
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (id === 'zoom') {
    return (
      <div className="relative grid h-full place-items-center" aria-hidden="true">
        <span className="tp-zoom-ring absolute h-16 w-16 rounded-full border-2 border-[#7C5CFC]/40" />
        <span
          className="tp-zoom-ring absolute h-16 w-16 rounded-full border-2 border-[#7C5CFC]/40"
          style={{ animationDelay: '0.9s' }}
        />
        <div className="relative grid h-11 w-11 place-items-center rounded-full bg-white shadow-[0_8px_20px_-10px_rgba(109,74,232,0.6)] ring-1 ring-[#D9CFFC]">
          <ZoomIn className="h-5 w-5 text-[#6D4AE8]" strokeWidth={2} />
        </div>
      </div>
    );
  }

  if (id === 'notes') {
    return (
      <div className="flex h-full items-center justify-center" aria-hidden="true">
        <div className="relative w-[158px] rounded-[12px] bg-white p-3 shadow-[0_12px_26px_-16px_rgba(22,121,77,0.55)] ring-1 ring-[#CDE8D8]">
          <div className="flex gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#16794D]/55" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#16794D]/35" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#16794D]/20" />
          </div>
          <div className="mt-2.5 space-y-1.5">
            <span className="tp-type-line block h-[6px] w-[92%] rounded-full bg-[#16794D]/35" />
            <span
              className="tp-type-line block h-[6px] w-[76%] rounded-full bg-[#16794D]/30"
              style={{ animationDelay: '0.45s' }}
            />
            <span
              className="tp-type-line block h-[6px] w-[58%] rounded-full bg-[#16794D]/25"
              style={{ animationDelay: '0.9s' }}
            />
          </div>
          <span className="tp-blink absolute bottom-2.5 right-3 h-3 w-[2px] rounded-full bg-[#16794D]" />
        </div>
      </div>
    );
  }

  if (id === 'offline') {
    return (
      <div className="relative grid h-full place-items-center" aria-hidden="true">
        <span className="tp-spin-slow absolute h-[70px] w-[70px] rounded-full border-2 border-dashed border-[#C4271B]/25" />
        <div className="relative grid h-12 w-12 place-items-center rounded-full bg-white shadow-[0_8px_20px_-10px_rgba(196,39,27,0.6)] ring-1 ring-[#F2CFC9]">
          <WifiOff className="h-[22px] w-[22px] text-[#B02116]" strokeWidth={2} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center" aria-hidden="true">
      <div className="tp-float flex items-center gap-2 rounded-full bg-white px-3.5 py-2 shadow-[0_10px_22px_-14px_rgba(17,17,16,0.5)] ring-1 ring-[#E4E1DA]">
        <BadgeCheck className="h-5 w-5 text-[#111110]" strokeWidth={2} />
        <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#111110]">
          Só tu e a câmara
        </span>
      </div>
    </div>
  );
}

export function LandingPage({ onOpenApp }: LandingPageProps) {
  const [isIOS] = useState<boolean>(() => isIOSDevice());
  const [iosGuideOpen, setIosGuideOpen] = useState<boolean>(false);
  const [repo] = useState<string>(() => detectGitHubRepo());
  const [downloadUrl, setDownloadUrl] = useState<string>(
    () => `https://github.com/${DEFAULT_GITHUB_REPO}/releases/latest/download/telepronto.apk`,
  );
  const [versionMeta, setVersionMeta] = useState<string>('Para telemóveis Android');
  const [downloadCountText, setDownloadCountText] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(true);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useScrollReveal();

  // Android visitors must install the APK rather than a browser PWA
  useEffect(() => {
    if (isIOS) return;
    const preventWebInstall = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener('beforeinstallprompt', preventWebInstall);
    return () => window.removeEventListener('beforeinstallprompt', preventWebInstall);
  }, [isIOS]);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !previewPlaying) return;

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => (prev + 1) % 60);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [previewPlaying]);

  useEffect(() => {
    if (!repo || isIOS) return;

    const baseRepoUrl = `https://github.com/${repo}`;
    setDownloadUrl(`${baseRepoUrl}/releases/latest/download/telepronto.apk`);

    fetch(`https://api.github.com/repos/${repo}/releases/latest`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('no release'))))
      .then((release) => {
        const assets = Array.isArray(release?.assets) ? release.assets : [];
        const apk = assets.find(
          (a: { name?: string }) =>
            typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'),
        );
        if (!apk?.browser_download_url) return;
        setDownloadUrl(apk.browser_download_url);
        const tag = String(release.tag_name || '').replace(/^v/, '');
        const sizeMb = (Number(apk.size || 0) / 1048576).toFixed(1);
        setVersionMeta(`Versão ${tag} · ${sizeMb} MB · Android`);
      })
      .catch(() => {
        // Keeps direct latest APK fallback URL
      });

    fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('no releases'))))
      .then((list) => {
        if (!Array.isArray(list)) return;
        const total = list
          .flatMap((r: { assets?: Array<{ name?: string; download_count?: number }> }) =>
            Array.isArray(r?.assets) ? r.assets : [],
          )
          .filter((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk'))
          .reduce((sum, a) => sum + Number(a.download_count || 0), 0);
        if (total >= MIN_SHOW_DOWNLOADS) {
          setDownloadCountText(
            total === 1
              ? '1 download até agora'
              : `${total.toLocaleString('pt-PT')} downloads até agora`,
          );
        }
      })
      .catch(() => {
        // Silent fallback
      });
  }, [isIOS, repo]);

  const formattedTime = `00:${String(elapsedSec).padStart(2, '0')}`;

  return (
    <div className="min-h-[100dvh] bg-white text-[#111110]">
      {/* Pure white Notion-style top bar with centered monochrome mark */}
      <header className="sticky top-0 z-30 border-b border-[#F2F1EC] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-5 sm:px-8">
          <nav className="hidden items-center gap-1 text-[13.5px] font-medium text-[#4A4945] md:flex">
            <a href="#funcionalidades" className="whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:bg-[#F1F1EE] hover:text-[#111110]">
              Funcionalidades
            </a>
            <a href="#passos" className="whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:bg-[#F1F1EE] hover:text-[#111110]">
              Como funciona
            </a>
            <a href="#instalar" className="whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:bg-[#F1F1EE] hover:text-[#111110]">
              Instalar
            </a>
            <a href="#perguntas" className="whitespace-nowrap rounded-full px-3 py-1.5 transition-colors hover:bg-[#F1F1EE] hover:text-[#111110]">
              Perguntas
            </a>
          </nav>

          <a
            href="#topo"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="TelePronto — Início"
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap md:absolute md:left-1/2 md:-translate-x-1/2"
          >
            <TeleProntoLogo className="h-7 w-7" />
            <span className="text-[16px] font-bold tracking-[-0.03em] text-[#111110]">
              TelePronto
            </span>
          </a>

          <div className="flex shrink-0 items-center gap-4">
            {isIOS ? (
              <button
                type="button"
                onClick={() => setIosGuideOpen(true)}
                className="inline-flex h-9 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-4 text-[13px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
              >
                Instalar no iPhone
              </button>
            ) : (
              <a
                href={downloadUrl}
                className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-4 text-[13px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
              >
                Baixar APK
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="topo">
        {/* SECTION 1: Original Hero Copy (left) + Real Phone Screen inside Atmospheric Frame (right) */}
        <section className="mx-auto max-w-[1120px] px-5 pt-10 pb-16 sm:px-8 sm:pt-14 sm:pb-24">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="text-center lg:col-span-6 lg:text-left">
              <h1 className="text-[clamp(38px,4.8vw,60px)] font-bold leading-[1.04] tracking-[-0.042em] text-[#111110] [text-wrap:balance]">
                Fala para a câmara sem te esqueceres de nada.
              </h1>
              <p className="mx-auto mt-5 max-w-[500px] text-[16.5px] leading-[1.58] text-[#61605B] sm:text-[18px] lg:mx-0">
                Chega de repetir o mesmo vídeo porque te fugiu uma frase. O teu texto passa junto à
                lente, tu lês com o olhar perto da câmara, e quem assiste não vê o roteiro.
              </p>

              {isIOS ? (
                <>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                    <button
                      type="button"
                      onClick={() => onOpenApp?.()}
                      className="inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-6 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
                    >
                      Abrir no iPhone
                    </button>
                    <button
                      type="button"
                      onClick={() => setIosGuideOpen(true)}
                      className="inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#F1F1EE] px-6 text-[14.5px] font-semibold text-[#111110] transition-all duration-150 hover:bg-[#E7E6E2] active:scale-[0.98]"
                    >
                      Instalar no ecrã inicial
                    </button>
                  </div>
                  <p className="mt-4 text-[13px] text-[#61605B]">
                    Funciona no Safari · Sem precisar da App Store
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
                    <a
                      href={downloadUrl}
                      className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-6 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
                    >
                      Baixar para Android
                    </a>
                    <a
                      href="#instalar"
                      className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#F1F1EE] px-6 text-[14.5px] font-semibold text-[#111110] transition-all duration-150 hover:bg-[#E7E6E2] active:scale-[0.98]"
                    >
                      Como instalar
                    </a>
                  </div>

                  <p className="mt-4 text-[13px] text-[#61605B] tabular-nums" aria-live="polite">
                    {versionMeta}
                  </p>
                  {downloadCountText && (
                    <p className="mt-1.5 text-[13.5px] font-semibold text-[#111110] tabular-nums" aria-live="polite">
                      {downloadCountText}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Clean white stage showcasing ONLY the TelePronto phone preview (no backdrop) */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto flex max-w-[268px] flex-col items-center">
                <div
                  className="tp-landing-phone relative aspect-[346/747] w-full overflow-hidden rounded-[36px] border-[8px] border-[#111110] bg-[#111110] shadow-[0_36px_70px_-28px_rgba(17,17,16,0.5),0_14px_28px_-16px_rgba(17,17,16,0.28)]"
                  role="img"
                  aria-label="Ecrã de gravação da app TelePronto, com o teleprompter a passar sobre a imagem da câmara"
                >
                  <img
                    src="/landing-phone.jpg"
                    alt="Ecrã de gravação da app TelePronto"
                    referrerPolicy="no-referrer"
                    className="block h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-[36%] bg-gradient-to-b from-[#111110]/80 via-[#111110]/55 to-transparent"
                  />
                  <div
                    className="tp-landing-prompt pointer-events-none absolute left-[6%] right-[6%] top-[2%] h-[27%] overflow-hidden text-left font-bold text-white"
                    style={{ fontSize: '7.2cqw', lineHeight: 1.38 }}
                    aria-hidden="true"
                  >
                    <p
                      className="tp-landing-roll"
                      style={{
                        animationDuration: '14s',
                        animationPlayState: previewPlaying ? 'running' : 'paused',
                      }}
                    >
                      Olá, pessoal! Este fim de semana na nossa loja em Talatona temos uma surpresa
                      para vocês. Passem por cá, tragam um amigo e venham conhecer as novidades.
                      Estamos à vossa espera!
                    </p>
                  </div>
                  <span
                    className="pointer-events-none absolute bottom-[18%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#111110]/80 px-3.5 py-0.5 text-[11.5px] font-semibold text-white tabular-nums"
                    aria-hidden="true"
                  >
                    {formattedTime}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewPlaying((p) => !p)}
                  className="mt-6 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[#ECEAE4] bg-white px-4 text-[12.5px] font-semibold text-[#111110] shadow-[0_8px_20px_-12px_rgba(17,17,16,0.3)] transition-all duration-150 hover:-translate-y-0.5 hover:border-[#DEDAD1] hover:shadow-[0_12px_24px_-14px_rgba(17,17,16,0.35)] active:scale-[0.98]"
                >
                  {previewPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pausar leitura</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Retomar leitura</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: Original 6 Features ("A tua mensagem merece sair completa") */}
        <section
          id="funcionalidades"
          className="mx-auto max-w-[1120px] border-t border-[#EFEFED] px-5 py-16 sm:px-8 sm:py-24"
        >
          <div className="max-w-[700px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ECEAE4] bg-[#FBFBF9] px-3 py-1 text-[12px] font-semibold text-[#61605B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C4271B]" aria-hidden="true" />
              Funcionalidades
            </span>
            <h2 className="mt-4 text-[clamp(28px,4.4vw,46px)] font-bold leading-[1.09] tracking-[-0.036em] text-[#111110] [text-wrap:balance]">
              A tua mensagem merece sair completa
            </h2>
            <p className="mt-4 max-w-[580px] text-[16.5px] leading-[1.58] text-[#61605B]">
              Para quem vende, ensina ou promove um negócio: prepara o que vais dizer uma vez e
              concentra-te em dizê-lo bem.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  data-reveal
                  className="tp-reveal"
                  style={{ transitionDelay: `${(idx % 3) * 85}ms` }}
                >
                  <article className="group relative flex h-full flex-col overflow-hidden rounded-[22px] border border-[#ECEAE4] bg-[#FBFBF9] p-3 transition-[transform,border-color,box-shadow,background-color] duration-300 ease-out hover:-translate-y-1 hover:border-[#DEDAD1] hover:bg-white hover:shadow-[0_26px_50px_-30px_rgba(17,17,16,0.35)]">
                    <div
                      className={`relative h-[124px] overflow-hidden rounded-[16px] bg-gradient-to-br ${item.tint}`}
                    >
                      <FeatureVisual id={item.visual} />
                    </div>
                    <div className="flex flex-1 items-start gap-3 px-3 pb-3 pt-5">
                      <span
                        className={`tp-card-icon grid h-9 w-9 shrink-0 place-items-center rounded-[11px] ${item.tile}`}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-[16.5px] font-bold tracking-[-0.015em] text-[#111110]">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-[14.5px] leading-[1.55] text-[#61605B]">
                          {item.body}
                        </p>
                      </div>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: Original "Três passos até ao vídeo" */}
        <section
          id="passos"
          className="mx-auto max-w-[1120px] border-t border-[#EFEFED] px-5 py-16 sm:px-8 sm:py-24"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ECEAE4] bg-[#FBFBF9] px-3 py-1 text-[12px] font-semibold text-[#61605B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C4271B]" aria-hidden="true" />
            Como funciona
          </span>
          <h2 className="mt-4 text-[clamp(28px,4vw,42px)] font-bold leading-[1.1] tracking-[-0.035em] text-[#111110]">
            Três passos até ao vídeo
          </h2>
          <ol className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {THREE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  data-reveal
                  className="tp-reveal"
                  style={{ transitionDelay: `${idx * 95}ms` }}
                >
                  <div className="group relative flex h-full flex-col rounded-[22px] border border-[#ECEAE4] bg-[#FBFBF9] p-6 transition-[transform,border-color,box-shadow,background-color] duration-300 ease-out hover:-translate-y-1 hover:border-[#DEDAD1] hover:bg-white hover:shadow-[0_26px_50px_-30px_rgba(17,17,16,0.35)]">
                    <div className="flex items-center justify-between">
                      <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-white shadow-[0_8px_18px_-12px_rgba(17,17,16,0.35)] ring-1 ring-[#ECEAE4]">
                        <span className={`tp-card-icon grid place-items-center ${step.tile}`}>
                          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                        </span>
                      </span>
                      <span className="text-[13px] font-bold text-[#C4271B] tabular-nums">
                        {idx + 1}.
                      </span>
                    </div>
                    <h3 className="mt-5 text-[17px] font-semibold leading-[1.35] tracking-[-0.015em] text-[#111110]">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-[14.5px] leading-[1.55] text-[#61605B]">
                      {step.body}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* SECTION 4: Original "Como instalar no Android" & "Perguntas frequentes" */}
        <section
          id="instalar"
          className="mx-auto max-w-[1120px] border-t border-[#EFEFED] px-5 py-16 sm:px-8 sm:py-24"
        >
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="text-[28px] font-bold tracking-[-0.03em] text-[#111110]">
                {isIOS ? 'Como instalar no iPhone' : 'Como instalar no Android'}
              </h2>
              <ol className="mt-6 divide-y divide-[#EFEFED]">
                {(isIOS ? INSTALL_STEPS_IOS : INSTALL_STEPS).map((step, idx) => (
                  <li key={step} className="flex gap-3.5 py-4 text-[14.5px] leading-[1.55]">
                    <span className="min-w-[18px] font-bold text-[#C4271B] tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="text-[#4A4945]">{step}</span>
                  </li>
                ))}
              </ol>

              {!isIOS && (
                <div className="mt-6 rounded-[16px] border border-[#ECEAE4] bg-[#FBFBF9] p-4 text-[13.5px] leading-[1.55] text-[#4A4945]">
                  <p className="font-semibold text-[#111110]">Estás no iPhone?</p>
                  <p className="mt-1">
                    Também funciona: abre este site no Safari, toca em Partilhar e escolhe{' '}
                    <strong className="font-semibold text-[#111110]">
                      Adicionar ao Ecrã Principal
                    </strong>
                    . Não precisas da App Store.
                  </p>
                </div>
              )}
            </div>

            <div id="perguntas" className="lg:col-span-7">
              <h2 className="text-[28px] font-bold tracking-[-0.03em] text-[#111110]">
                Perguntas frequentes
              </h2>
              <div className="mt-6 divide-y divide-[#EFEFED] border-t border-b border-[#EFEFED]">
                {FAQ_ITEMS.map((item) => (
                  <details key={item.q} className="group py-4">
                    <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-[#111110]">
                      <span>{item.q}</span>
                      <ChevronDown
                        className="h-4 w-4 shrink-0 text-[#61605B] transition-transform duration-150 group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="mt-2 max-w-[60ch] text-[14.5px] leading-[1.6] text-[#61605B]">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 6: Original Finale CTA on pure WHITE */}
        <section className="mx-auto max-w-[900px] border-t border-[#EFEFED] px-5 py-20 text-center sm:px-8 sm:py-28">
          <h2 className="text-[clamp(32px,5.2vw,54px)] font-bold leading-[1.08] tracking-[-0.038em] text-[#111110] [text-wrap:balance]">
            Aquele vídeo que andas a adiar? Grava-o hoje.
          </h2>
          <p className="mx-auto mt-4 max-w-[460px] text-[16.5px] text-[#61605B]">
            Cola o texto, carrega no botão vermelho e fala.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {isIOS ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenApp?.()}
                  className="inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-6 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
                >
                  Abrir no iPhone
                </button>
                <button
                  type="button"
                  onClick={() => setIosGuideOpen(true)}
                  className="inline-flex h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-[#F1F1EE] px-6 text-[14.5px] font-semibold text-[#111110] transition-all duration-150 hover:bg-[#E7E6E2] active:scale-[0.98]"
                >
                  Como instalar no iPhone
                </button>
              </>
            ) : (
              <a
                href={downloadUrl}
                className="inline-flex h-11 items-center justify-center whitespace-nowrap rounded-full bg-[#111110] px-6 text-[14.5px] font-semibold text-white transition-all duration-150 hover:bg-[#2B2B29] active:scale-[0.98]"
              >
                Baixar para Android
              </a>
            )}
          </div>
        </section>
      </main>

      {/* Clean Pure-White Footer preserving exact original footer information */}
      <footer className="border-t border-[#EFEFED] bg-white py-10 text-[13.5px] text-[#61605B]">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 sm:px-8">
          <div className="inline-flex items-center gap-2.5">
            <TeleProntoLogo className="h-6 w-6" />
            <span>
              <strong className="font-semibold text-[#111110]">TelePronto</strong> · Connectiva AZ,
              Luanda
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href={WHATSAPP_FEEDBACK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-[#111110]"
            >
              Enviar opinião (WhatsApp)
            </a>
          </div>
        </div>
      </footer>

      {isIOS && (
        <IOSInstallModal
          open={iosGuideOpen}
          onClose={() => setIosGuideOpen(false)}
          onOpenApp={onOpenApp}
        />
      )}
    </div>
  );
}
