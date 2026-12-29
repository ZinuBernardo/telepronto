import type { Script } from '../types/telepronto';

export const STUDIO_PREVIEW_PORTRAIT_URL = '/src/assets/images/studio_preview_portrait_1798303154383.jpg';
export const HOME_STUDIO_GUIDE_URL = '/src/assets/images/home_studio_guide_1798303154940.jpg';

export function createSeedScripts(now = Date.now()): Script[] {
  return [
    {
      id: 'script_loja_luanda',
      title: 'Promoção de fim de semana',
      body: [
        'Olá, pessoal! Este fim de semana na nossa loja em Talatona temos uma campanha especial pensada para quem quer renovar o visual sem gastar muito.',
        'Todos os conjuntos de linho e acessórios estão com desconto direto na caixa. Aceitamos Multicaixa, transferência e pagamento na entrega em Luanda.',
        'Passe por cá entre as nove e as dezanove horas ou envie mensagem pelo WhatsApp para reservar o seu tamanho antes que esgote.',
        'Esperamos por si!',
      ].join('\n\n'),
      createdAt: now - 3 * 3600_000,
      updatedAt: now - 3 * 3600_000,
    },
    {
      id: 'script_dica_clientes',
      title: 'Como fazer a sua encomenda',
      body: [
        'Muitos clientes perguntam como é simples encomendar connosco. Em menos de um minuto resolve tudo.',
        'Primeiro, escolha o produto no nosso perfil e mande uma captura de ecrã por mensagem. Segundo, confirme a cor e o ponto de entrega.',
        'Entregamos em Kilamba, Benfica, Maianga e Mutamba no mesmo dia para pedidos feitos até às catorze horas.',
        'Clique no botão abaixo e fale já com a nossa equipa.',
      ].join('\n\n'),
      createdAt: now - 26 * 3600_000,
      updatedAt: now - 26 * 3600_000,
    },
  ];
}

export const WHATSAPP_FEEDBACK_URL =
  'https://wa.me/244951683487?text=' +
  encodeURIComponent('Olá! Testei o TelePronto e quero dar a minha opinião:');

export interface ScriptTemplate {
  id: string;
  label: string;
  title: string;
  body: string;
}

export const SCRIPT_TEMPLATES: ScriptTemplate[] = [
  {
    id: 'promocao',
    label: 'Promoção',
    title: 'Promoção especial',
    body: [
      'Olá, pessoal! Só até [dia], temos uma promoção especial em [produto ou serviço].',
      'Antes custava [preço antigo] e agora está por apenas [preço novo]. [pausa]',
      'Atenção que o stock é limitado e estamos a atender por ordem de mensagem.',
      'Envie já mensagem no WhatsApp ou passe na nossa loja em [local] para garantir o seu!',
    ].join('\n\n'),
  },
  {
    id: 'produto_novo',
    label: 'Produto novo',
    title: 'Novidade na loja',
    body: [
      'Acabou de chegar novidade aqui na [nome da loja]!',
      'Apresento o [nome do produto] — pensado para [principal benefício no dia a dia]. [pausa]',
      'Já está disponível em [cores/tamanhos] e fazemos entrega em [zonas de entrega].',
      'Comente «eu quero» ou mande mensagem privada para reservar o seu hoje mesmo.',
    ].join('\n\n'),
  },
  {
    id: 'preco',
    label: 'Preço',
    title: 'Quanto custa',
    body: [
      'Muita gente pergunta quanto custa o [produto ou serviço]. Vou responder direto!',
      'O valor é [preço], e já inclui [o que está incluído: garantia, entrega, montagem…]. [pausa]',
      'Aceitamos Multicaixa, transferência e pagamento na entrega.',
      'Quer fechar o seu? Toque no botão de mensagem que a nossa equipa responde agora.',
    ].join('\n\n'),
  },
  {
    id: 'apresentacao',
    label: 'Apresentação',
    title: 'Quem somos',
    body: [
      'Olá! Eu sou [o seu nome] e trabalho com [nome do negócio ou área].',
      'Ajudamos [quem são os clientes] a [resultado que entregam], de forma simples e rápida. [pausa]',
      'Estamos localizados em [cidade/bairro] e também atendemos online pelo WhatsApp.',
      'Se precisar de ajuda com [problema do cliente], fale connosco sem compromisso!',
    ].join('\n\n'),
  },
];

export const PT_COPY = {
  appName: 'TelePronto',
  home: {
    title: 'Roteiros',
    subtitle: 'Grave vídeos verticais lendo o texto junto à lente — o texto nunca entra no vídeo.',
    newScript: 'Novo roteiro',
    emptyMessage: 'Ainda não tem roteiros. Crie o primeiro para começar a gravar em menos de um minuto.',
    menuEdit: 'Editar',
    menuDuplicate: 'Duplicar',
    menuDelete: 'Apagar',
    recordQuick: 'Gravar',
    copySuffix: ' (cópia)',
    untitled: 'Sem título',
    deleteTitle: 'Apagar roteiro?',
    deleteBody: 'Esta ação remove o roteiro guardado neste telefone. Não pode ser desfeita.',
    deleteConfirm: 'Apagar roteiro',
    cancel: 'Cancelar',
    studioGuideTitle: 'Dica para gravar melhor',
    studioGuideText:
      'Mantenha o texto no modo Junto à lente. Assim os seus olhos ficam alinhados com a câmara e quem vê sente uma conversa natural.',
    recentTakesLabel: 'Últimas gravações',
    noTakesYet: 'As suas gravações aparecem aqui durante esta sessão e ficam disponíveis offline.',
  },
  editor: {
    back: 'Voltar',
    headingNew: 'Voltar',
    headingEdit: 'Voltar',
    saved: 'Guardado no telefone',
    saving: 'A guardar…',
    titleLabel: 'Título do roteiro',
    titlePlaceholder: 'Ex.: Apresentação da loja',
    bodyLabel: 'Texto do roteiro',
    bodyPlaceholder: 'Escreva ou cole aqui o que quer dizer à câmara…',
    paste: 'Colar',
    pastedToast: 'Texto colado.',
    pasteError: 'Não foi possível ler a área de transferência. Cole manualmente no campo de texto.',
    record: 'Gravar com este roteiro',
    wordsSingular: 'palavra',
    wordsPlural: 'palavras',
    emptyScriptWarning: 'Escreva algumas palavras no roteiro para o teleprompter rolar durante a gravação.',
  },
  recorder: {
    close: 'Fechar câmara',
    switchCamera: 'Trocar câmara',
    nearLens: 'Junto à lente',
    fullscreen: 'Ecrã inteiro',
    appearanceBtn: 'Aa',
    appearanceLabel: 'Texto',
    speedBtn: 'Velocidade',
    startRec: 'Iniciar gravação',
    stopRec: 'Parar gravação',
    pausedHint: 'Em pausa · toque no texto para retomar',
    tapHint: 'Toque no texto para pausar · arraste para voltar atrás',
    endOfScript: 'Fim do roteiro',
    restartPrompt: 'Voltar ao início',
    demoBadge: 'Pré-visualização de estúdio',
    demoSub: 'Sem câmara disponível · o vídeo gravado continua sem texto',
    permissionDeniedTitle: 'Precisamos da câmara e do microfone',
    permissionDeniedBody:
      'Para gravar vídeo com som e ler o seu roteiro ao mesmo tempo, ative a Câmara e o Microfone nas definições do telemóvel (Chrome/Safari → Definições do site → Câmara e Microfone).',
    permissionPromptTitle: 'Ativar câmara e microfone',
    permissionPromptBody:
      'Precisamos da câmara para gravar o seu vídeo vertical e do microfone para captar a sua voz. O vídeo fica apenas neste telefone.',
    tryAgain: 'Permitir e tentar novamente',
    testWithoutCamera: 'Testar sem câmara',
    backgroundSaved: 'A gravação foi parada e guardada automaticamente porque a app ficou em segundo plano.',
    appearanceSheetTitle: 'Aparência do texto',
    fontSize: 'Tamanho da letra',
    opacity: 'Opacidade do fundo',
    zoneHeight: 'Altura da zona',
    readingMode: 'Modo de leitura',
    speedSheetTitle: 'Velocidade de leitura',
    speedUnit: 'ppm',
    speedSlow: 'Calma',
    speedNormal: 'Natural',
    speedFast: 'Ágil',
    done: 'Feito',
    mirrorNote: 'Pré-visualização espelhada · vídeo final natural',
    cleanVideoNote: 'O texto não sai no vídeo gravado',
  },
  review: {
    title: 'O teu vídeo',
    back: 'Voltar',
    save: 'Guardar na galeria',
    savedSuccess: 'Vídeo guardado no dispositivo.',
    savedToGallery: 'Vídeo guardado na galeria (álbum TelePronto).',
    saveError: 'Não foi possível guardar o vídeo. Tenta novamente.',
    saving: 'A guardar…',
    share: 'Partilhar',
    preparing: 'A preparar…',
    shareError: 'Não foi possível partilhar o vídeo. Tenta novamente.',
    shareFallback: 'Partilha direta não disponível neste navegador. O ficheiro foi descarregado.',
    recordAgain: 'Gravar de novo',
    delete: 'Apagar',
    deleteTitle: 'Apagar esta gravação?',
    deleteBody: 'O vídeo gravado será removido deste dispositivo. O seu roteiro continua guardado.',
    deleteConfirm: 'Apagar vídeo',
    demoNote: 'Gravado em modo de pré-visualização de estúdio (sem câmara real). O vídeo não contém texto sobreposto.',
    cleanNote: 'Vídeo limpo — apenas câmara e microfone.',
    missingVideoTitle: 'Vídeo indisponível',
    missingVideoBody: 'Este ficheiro já não está disponível nesta sessão. Pode gravar uma nova tomada.',
  },
  settings: {
    title: 'Definições',
    back: 'Voltar',
    defaultsHeading: 'Valores predefinidos',
    speed: 'Velocidade',
    fontSize: 'Tamanho da letra',
    opacity: 'Opacidade do fundo',
    overlayHeight: 'Altura da zona de texto',
    mode: 'Modo de leitura',
    countdown: 'Contagem regressiva',
    quality: 'Qualidade do vídeo',
    qualityHint: 'Usa 1080p vertical com recurso automático a 720p em aparelhos mais modestos.',
    permissionsHeading: 'Permissões',
    cameraLabel: 'Câmara',
    micLabel: 'Microfone',
    permGranted: 'Permitido',
    permDenied: 'Recusado',
    permPrompt: 'Por pedir',
    permUnknown: 'Verificar',
    requestPermissions: 'Verificar permissões',
    offlineHeading: 'Armazenamento local',
    offlineText: 'Todos os roteiros e definições ficam guardados neste dispositivo. Não precisa de internet nem de conta.',
    resetDefaults: 'Repor predefinições',
    futureHeading: 'Fora desta versão',
    futureText:
      'Estrutura preparada para futuras atualizações: roteiro assistido, legendas automáticas, rolagem por voz, pagamentos Multicaixa Express e conta de utilizador.',
  },
} as const;
