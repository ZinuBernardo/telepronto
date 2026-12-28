import { useEffect, useState } from 'react';
import { WHATSAPP_FEEDBACK_URL } from '../utils/copy';

interface LandingPageProps {
  onOpenApp: () => void;
}

// Altere apenas esta linha para "utilizador/repositorio" (ex.: "joao/telepronto")
const DEFAULT_GITHUB_REPO = 'ZinuBernardo/telepronto';
const MIN_SHOW_DOWNLOADS = 50;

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
  const [repo] = useState<string>(() => detectGitHubRepo());
  const [downloadUrl, setDownloadUrl] = useState<string>('#instalar');
  const [versionNote, setVersionNote] = useState<string>('Para telemóveis Android');
  const [downloadCountText, setDownloadCountText] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => (prev + 1) % 60);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!repo) {
      setVersionNote('Download disponível em breve');
      return;
    }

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
        setVersionNote(`Versão ${tag} · ${sizeMb} MB · Android`);
      })
      .catch(() => {
        // Keeps fallback release link if offline or API rate-limited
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
          setDownloadCountText(`${total.toLocaleString('pt-PT')} downloads até agora`);
        }
      })
      .catch(() => {
        // Silent fallback when offline
      });
  }, [repo]);

  const formattedTime = `00:${String(elapsedSec).padStart(2, '0')}`;

  return (
    <div className="min-h-[100dvh] bg-[#F6F5F2] text-[#151716] leading-relaxed">
      <header className="w-full">
        <div className="mx-auto flex h-[68px] max-w-[1040px] items-center justify-between px-5">
          <a
            href="#topo"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 text-[19px] font-extrabold tracking-[-0.02em] text-[#151716] no-underline whitespace-nowrap shrink-0"
          >
            <span
              className="tp-landing-dot h-3 w-3 rounded-full bg-[#C4271B]"
              aria-hidden="true"
            />
            <span>TelePronto</span>
          </a>

          <nav className="flex items-center gap-5">
            <button
              type="button"
              onClick={onOpenApp}
              className="py-3 text-[15px] font-semibold text-[#151716] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Abrir app
            </button>
          </nav>
        </div>
      </header>

      <main id="topo">
        <div className="mx-auto flex max-w-[1040px] flex-wrap items-center gap-12 px-5 pt-10 pb-[72px]">
          <div className="tp-landing-up flex-[1_1_360px]">
            <h1 className="mb-5 text-[clamp(36px,7vw,58px)] font-extrabold leading-[1.08] tracking-[-0.02em] text-[#151716] [text-wrap:balance]">
              Fala para a câmara sem te esqueceres de nada.
            </h1>
            <p className="mb-7 max-w-[32em] text-[19px] text-[#5F6360]">
              Chega de repetir o mesmo vídeo porque te fugiu uma frase. O teu texto passa junto à
              lente, tu lês com o olhar perto da câmara, e quem assiste não vê o roteiro.
            </p>
            <div className="flex flex-wrap gap-3">
              <a
                href={downloadUrl}
                className="inline-flex min-h-[56px] items-center justify-center rounded-[14px] border border-[#C4271B] bg-[#C4271B] px-[26px] text-[16px] font-bold text-white no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#A62016]"
              >
                Baixar para Android
              </a>
              <button
                type="button"
                onClick={onOpenApp}
                className="inline-flex min-h-[56px] items-center justify-center rounded-[14px] border border-[#151716] bg-transparent px-[26px] text-[16px] font-bold text-[#151716] transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer"
              >
                Abrir app
              </button>
            </div>
            <p className="mt-3.5 text-[14px] text-[#5F6360]" aria-live="polite">
              {versionNote} · Funciona também no navegador (iOS e computador)
            </p>
            {downloadCountText && (
              <p className="mt-1.5 text-[14px] font-bold text-[#5F6360]" aria-live="polite">
                {downloadCountText}
              </p>
            )}
          </div>

          <div
            className="tp-landing-phone relative mx-auto aspect-[346/747] w-full max-w-[300px] flex-[0_0_300px] overflow-hidden rounded-[38px] border-[8px] border-[#111312] bg-[#111312] shadow-[0_18px_40px_rgba(0,0,0,0.18)]"
            role="img"
            aria-label="Ecrã de gravação da app TelePronto, com o teleprompter a passar sobre a imagem da câmara"
          >
            <img
              src="/landing-phone.jpg"
              alt="Pré-visualização do ecrã de gravação TelePronto"
              referrerPolicy="no-referrer"
              className="block h-full w-full object-cover"
            />
            <div
              className="tp-landing-prompt pointer-events-none absolute left-[7%] right-[7%] top-[19.6%] h-[23%] overflow-hidden font-bold text-white"
              aria-hidden="true"
            >
              <p className="tp-landing-roll">
                Olá, pessoal! Este fim de semana na nossa loja em Talatona temos uma surpresa para
                vocês. Passem por cá, tragam um amigo e venham conhecer as novidades. Estamos à vossa
                espera!
              </p>
            </div>
            <span
              className="pointer-events-none absolute top-[4.4%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[20px] bg-[#5d5d55] px-[18px] py-1.5 text-[13px] font-bold text-white tabular-nums"
              aria-hidden="true"
            >
              {formattedTime}
            </span>
          </div>
        </div>

        <section className="border-t border-[#E3E1DC] bg-white py-16">
          <div className="mx-auto max-w-[1040px] px-5">
            <h2 className="mb-7 text-[clamp(26px,4vw,34px)] font-extrabold leading-[1.2] tracking-[-0.02em]">
              A tua mensagem merece sair completa
            </h2>
            <p className="mb-7 max-w-[32em] text-[19px] text-[#5F6360]">
              Para quem vende, ensina ou promove um negócio: prepara o que vais dizer uma vez e
              concentra-te em dizê-lo bem.
            </p>
            <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Texto junto à lente</h3>
                <p className="text-[#5F6360]">
                  O olhar fica perto da câmara. Também há modo de ecrã inteiro.
                </p>
              </div>
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Ao teu ritmo</h3>
                <p className="text-[#5F6360]">Ajusta a velocidade e o tamanho da letra.</p>
              </div>
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Zoom</h3>
                <p className="text-[#5F6360]">
                  Aproxima e afasta a imagem, conforme a tua câmara permitir.
                </p>
              </div>
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Roteiros no telemóvel</h3>
                <p className="text-[#5F6360]">Os textos ficam guardados no teu aparelho.</p>
              </div>
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Funciona offline</h3>
                <p className="text-[#5F6360]">Grava sem internet e sem criar conta.</p>
              </div>
              <div className="border-t border-[#E3E1DC] py-5">
                <h3 className="mb-1 text-[18px] font-bold">Sem anúncios</h3>
                <p className="text-[#5F6360]">Nada te interrompe a meio da gravação.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-[#E3E1DC] py-16">
          <div className="mx-auto max-w-[1040px] px-5">
            <h2 className="mb-7 text-[clamp(26px,4vw,34px)] font-extrabold leading-[1.2] tracking-[-0.02em]">
              Três passos até ao vídeo
            </h2>
            <ol className="max-w-[640px] list-none">
              {[
                'Escreve ou cola o teu roteiro.',
                'Toca em gravar e lê o texto que sobe no ecrã.',
                'Revê o vídeo, guarda na galeria e partilha.',
              ].map((step, i) => (
                <li key={step} className="flex gap-4 border-t border-[#E3E1DC] py-4">
                  <span className="min-w-[18px] font-extrabold text-[#C4271B] tabular-nums">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="instalar" className="border-t border-[#E3E1DC] bg-white py-16">
          <div className="mx-auto max-w-[1040px] px-5">
            <h2 className="mb-7 text-[clamp(26px,4vw,34px)] font-extrabold leading-[1.2] tracking-[-0.02em]">
              Como instalar no Android
            </h2>
            <ol className="max-w-[640px] list-none">
              {[
                'Toca em "Baixar para Android" e espera o fim da transferência.',
                'Abre o ficheiro APK transferido.',
                'Se o Android pedir, permite instalar apps desta fonte e conclui. Depois podes desativar essa permissão.',
              ].map((step, i) => (
                <li key={step} className="flex gap-4 border-t border-[#E3E1DC] py-4">
                  <span className="min-w-[18px] font-extrabold text-[#C4271B] tabular-nums">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t border-[#E3E1DC] py-16">
          <div className="mx-auto max-w-[1040px] px-5">
            <h2 className="mb-7 text-[clamp(26px,4vw,34px)] font-extrabold leading-[1.2] tracking-[-0.02em]">
              Perguntas frequentes
            </h2>
            <details className="max-w-[720px] border-t border-[#E3E1DC] py-4">
              <summary className="min-h-[32px] cursor-pointer font-bold">
                O texto aparece no vídeo?
              </summary>
              <p className="mt-2 text-[#5F6360]">Não. O teleprompter só aparece no teu ecrã.</p>
            </details>
            <details className="max-w-[720px] border-t border-[#E3E1DC] py-4">
              <summary className="min-h-[32px] cursor-pointer font-bold">
                Os meus roteiros vão para a internet?
              </summary>
              <p className="mt-2 text-[#5F6360]">
                Não. Ficam guardados no telemóvel. Se desinstalares a app, são apagados.
              </p>
            </details>
            <details className="max-w-[720px] border-t border-[#E3E1DC] py-4">
              <summary className="min-h-[32px] cursor-pointer font-bold">
                Funciona no iPhone?
              </summary>
              <p className="mt-2 text-[#5F6360]">
                Ainda não há APK para iOS, mas pode usar e instalar pela web no Safari (Partilhar →
                Adicionar ao ecrã principal).
              </p>
            </details>
            <details className="max-w-[720px] border-t border-[#E3E1DC] py-4">
              <summary className="min-h-[32px] cursor-pointer font-bold">
                Como atualizo a app?
              </summary>
              <p className="mt-2 text-[#5F6360]">
                Volta a esta página, baixa a versão mais recente e instala por cima.
              </p>
            </details>
          </div>
        </section>

        <div className="bg-[#111312] py-[72px] text-center text-white">
          <div className="mx-auto max-w-[1040px] px-5">
            <h2 className="mb-4 text-[clamp(26px,4vw,34px)] font-extrabold leading-[1.2] tracking-[-0.02em]">
              Aquele vídeo que andas a adiar? Grava-o hoje.
            </h2>
            <p className="mb-6 text-white/80">Cola o texto, carrega no botão vermelho e fala.</p>
            <a
              href={downloadUrl}
              className="inline-flex min-h-[56px] items-center justify-center rounded-[14px] border border-[#C4271B] bg-[#C4271B] px-[26px] text-[16px] font-bold text-white no-underline transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#A62016]"
            >
              Baixar para Android
            </a>
          </div>
        </div>
      </main>

      <footer className="py-8 text-[14px] text-[#5F6360]">
        <div className="mx-auto max-w-[1040px] px-5">
          TelePronto · Connectiva AZ, Luanda ·{' '}
          <a href="mailto:connectivaaz@gmail.com" className="underline hover:text-[#151716]">
            connectivaaz@gmail.com
          </a>
          {' · '}
          <a
            href={WHATSAPP_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-[#151716]"
          >
            Enviar opinião
          </a>
        </div>
      </footer>
    </div>
  );
}
