export type ReadingMode = 'near-lens' | 'fullscreen';

export type VideoQuality = '1080p' | '720p';

export type CountdownDuration = 3 | 5 | 10;

export type CameraFacing = 'user' | 'environment';

export type ColorFilterId = 'original' | 'natural' | 'warm' | 'cinema' | 'bw';

export interface Script {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
}

export interface Settings {
  /** Velocidade em palavras por minuto (60–220, predefinido 130) */
  speed: number;
  /** Tamanho da letra no teleprompter em px (20–48, predefinido 28) */
  fontSize: number;
  /** Opacidade do fundo sobreposto (0.25–0.92, predefinido 0.68) */
  overlayOpacity: number;
  /** Altura da zona de texto no modo "Junto à lente" em % do ecrã (24–55, predefinido 35) */
  overlayHeight: number;
  /** Modo de leitura: junto à lente ou ecrã inteiro */
  mode: ReadingMode;
  /** Contagem regressiva em segundos antes de gravar */
  countdown: CountdownDuration;
  /** Qualidade de vídeo preferida (recorre a 720p se 1080p não for suportado) */
  quality: VideoQuality;
  /** Filtro de cor/brilho gravado no vídeo (predefinido 'original' para máxima fluidez) */
  colorFilter: ColorFilterId;
  /** Intensidade do filtro selecionado (0–100, predefinido 75) */
  colorFilterIntensity: number;
  /** Mostrar grelha de enquadramento (regra dos terços) — nunca sai no vídeo */
  showGrid: boolean;
  /** Mostrar guia de olhar na câmara — nunca sai no vídeo */
  showEyeGuide: boolean;
  /** Espelhar texto do teleprompter (para quem usa vidro refletor) */
  mirrorText: boolean;
}

export type MusicTrackId = 'none' | 'calm-warm' | 'soft-pulse' | 'modern-light' | 'custom';

export interface Recording {
  id: string;
  scriptId: string;
  scriptTitle: string;
  durationSec: number;
  mimeType: string;
  createdAt: number;
  isDemoPreview: boolean;
  /** Indica se a faixa foi exportada com música de fundo misturada */
  hasBackgroundMusic?: boolean;
  /** Nome legível da faixa misturada, quando existir */
  musicLabel?: string;
  /** URL temporário criado via URL.createObjectURL para reprodução no cliente */
  blobUrl?: string;
}

export type ScreenRoute = 'home' | 'editor' | 'recorder' | 'review' | 'gallery' | 'settings';

export type PermissionStateLabel = 'granted' | 'denied' | 'prompt' | 'unknown';

/**
 * Pontos de extensão reservados para futuras versões (fora do escopo da v1):
 * - Geração assistida de roteiros
 * - Legendas automáticas locais
 * - Sincronização por reconhecimento de voz
 * - Planos e pagamentos Multicaixa Express
 * - Conta e cópia de segurança na nuvem
 */
export interface FutureExtensionHooks {
  aiScriptDraftAvailable: false;
  autoCaptionsAvailable: false;
  voiceScrollAvailable: false;
  multicaixaExpressAvailable: false;
  cloudAccountAvailable: false;
}
