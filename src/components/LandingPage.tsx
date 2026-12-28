import { useEffect, useState } from 'react';
import { ChevronDown, Pause, Play } from 'lucide-react';
import { WHATSAPP_FEEDBACK_URL } from '../utils/copy';
import { isIOSDevice } from '../utils/appVersion';
import { IOSInstallModal } from './IOSInstallModal';

interface LandingPageProps {
  onOpenApp?: () => void;
}

const DEFAULT_GITHUB_REPO = 'ZinuBernardo/telepronto';
const MIN_SHOW_DOWNLOADS = 0;
const HERO_BACKDROP_URL = '/src/assets/images/hero_stage_backdrop_1798455022858.jpg';

const FEATURES = [
  {
    title: 'Texto junto à lente',
    body: 'O olhar fica perto da câmara. Também há modo de ecrã inteiro.',
  },
  {
    title: 'Ao teu ritmo',
    body: 'Ajusta a velocidade e o tamanho da letra.',
  },
  {
    title: 'Zoom e brilho/exposição',
    body: 'Aproxima, afasta e ajusta a exposição, conforme a tua câmara permitir.',
  },
  {
    title: 'Roteiros no telemóvel',
    body: 'Os textos ficam guardados no teu aparelho.',
  },
  {
    title: 'Funciona offline',
    body: 'Grava sem internet e sem criar conta.',
  },
  {
    title: 'Sem anúncios',
    body: 'Nada te interrompe a meio da gravação.',
  },
] as const;

const THREE_STEPS = [
  'Escreve ou cola o teu roteiro.',
  'Toca em gravar e lê o texto que sobe no ecrã.',
  'Revê o vídeo, guarda na galeria e partilha.',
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
    a: 'Sim. No iPhone usa o TelePronto pelo Safari e adiciona ao ecrã inicial para abrir como app.',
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
          <nav className="hidden items-center gap-6 text-[13.5px] font-medium text-[#4A4945] md:flex">
            <a href="#funcionalidades" className="whitespace-nowrap transition-colors hover:text-[#111110]">
              Funcionalidades
            </a>
            <a href="#passos" className="whitespace-nowrap transition-colors hover:text-[#111110]">
              Como funciona
            </a>
            <a href="#instalar" className="whitespace-nowrap transition-colors hover:text-[#111110]">
              Instalar
            </a>
            <a href="#perguntas" className="whitespace-nowrap transition-colors hover:text-[#111110]">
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

            {/* Atmospheric Backdrop Stage showcasing ONLY the real TelePronto mobile screen */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto overflow-hidden rounded-[24px] bg-[#2D4747] px-6 py-8 sm:px-8 sm:py-10">
                <img
                  src={HERO_BACKDROP_URL}
                  alt=""
                  referrerPolicy="no-referrer"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-black/15" />

                <div className="relative z-10 mx-auto flex max-w-[260px] flex-col items-center">
              <div
                className="tp-landing-phone relative aspect-[346/747] w-full overflow-hidden rounded-[36px] border-[8px] border-[#111110] bg-[#111110] shadow-[0_28px_70px_rgba(0,0,0,0.34)]"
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
                className="mt-5 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-white/92 px-4 text-[12.5px] font-semibold text-[#111110] shadow-[0_8px_20px_rgba(0,0,0,0.16)] backdrop-blur-md transition-colors hover:bg-white"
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
          </div>
        </section>

        {/* SECTION 2: Original 6 Features ("A tua mensagem merece sair completa") */}
        <section
          id="funcionalidades"
          className="mx-auto max-w-[1120px] border-t border-[#EFEFED] px-5 py-16 sm:px-8 sm:py-24"
        >
          <div className="max-w-[700px]">
            <h2 className="text-[clamp(28px,4.4vw,46px)] font-bold leading-[1.09] tracking-[-0.036em] text-[#111110] [text-wrap:balance]">
              A tua mensagem merece sair completa
            </h2>
            <p className="mt-4 max-w-[580px] text-[16.5px] leading-[1.58] text-[#61605B]">
              Para quem vende, ensina ou promove um negócio: prepara o que vais dizer uma vez e
              concentra-te em dizê-lo bem.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-0 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item) => (
              <div key={item.title} className="border-t border-[#EFEFED] py-6">
                <h3 className="text-[16.5px] font-bold tracking-[-0.015em] text-[#111110]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-[14.5px] leading-[1.55] text-[#61605B]">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 3: Original "Três passos até ao vídeo" */}
        <section
          id="passos"
          className="mx-auto max-w-[1120px] border-t border-[#EFEFED] px-5 py-16 sm:px-8 sm:py-24"
        >
          <h2 className="text-[clamp(28px,4vw,42px)] font-bold leading-[1.1] tracking-[-0.035em] text-[#111110]">
            Três passos até ao vídeo
          </h2>
          <ol className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
            {THREE_STEPS.map((step, idx) => (
              <li key={step} className="border-t border-[#EFEFED] pt-5">
                <span className="text-[13px] font-bold text-[#C4271B] tabular-nums">
                  {idx + 1}.
                </span>
                <p className="mt-2 text-[17px] font-semibold leading-[1.4] tracking-[-0.015em] text-[#111110]">
                  {step}
                </p>
              </li>
            ))}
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
