export interface GddSection {
  id: string;
  tabLabel: string;
  title: string;
  blocks: Array<{
    heading: string;
    items: string[];
  }>;
}

export const GDD_SECTIONS: GddSection[] = [
  {
    id: 'gdd',
    tabLabel: '1. GDD & Visão',
    title: 'Game Design Document — Yellow Bridgeth',
    blocks: [
      {
        heading: 'Conceito Central & Lema',
        items: [
          'Título: Yellow Bridgeth — Simulador de Vida em Mundo Aberto ambientado em Angola.',
          'Lema: "A TUA VIDA. AS TUAS ESCOLHAS. A TUA HISTÓRIA."',
          'Pilares: Liberdade narrativa (urbano vs. rural), economia em Kwanza (Kz), carreiras e empreendedorismo, mobilidade angolana (candongueiros/autocarros), habitação evoluível e interacção social/multijogador.',
        ],
      },
      {
        heading: 'Ciclo Principal de Jogabilidade (Core Loop)',
        items: [
          'Explorar o bairro (Viana ou Huambo) → Gerir necessidades (Fome, Sede, Energia, Saúde, Social) → Trabalhar ou estudar → Acumular Kwanza (Kz) → Melhorar habitação, comprar mantimentos e construir relações → Viajar entre regiões.',
        ],
      },
      {
        heading: 'Cultura & Identidade Angolana',
        items: [
          'Gastronomia integrada na economia: Muamba de Galinha, Mufete, Ginguba, Sumo de Múcua.',
          'Mobilidade autêntica: Candongueiros azul/branco, táxis e autocarros amarelos conduzíveis pelo jogador.',
          'Arquitectura diversa: Colonial pastel com varandas, blocos contemporâneos, oficinas e comércio popular de Viana, mais casas de adobe/tijolo e cooperativas no Planalto do Huambo.',
        ],
      },
    ],
  },
  {
    id: 'art',
    tabLabel: '2. Direcção Artística',
    title: 'Direcção Artística & Iluminação',
    blocks: [
      {
        heading: 'Paleta Cromática Oficial',
        items: [
          'Amarelo Principal (#F4C430) — Marca, indicadores activos, transportes e sinalização de destaque.',
          'Preto Carvão (#17191F) & Azul Urbano (#252B36) — Superfícies de HUD sem distracção e contraste.',
          'Branco Quente (#E8E5DC) — Tipografia legível (Outfit + Plus Jakarta Sans + JetBrains Mono).',
          'Verde (#39A879) — Progresso, vegetação tropical/planáltica e estados positivos.',
        ],
      },
      {
        heading: 'Pipeline 3D Semi-Realista & Materiais PBR',
        items: [
          'Composição modular multi-peça (3–12 partes por edifício, veículo e personagem) com variação de rugosidade PBR.',
          'Texturas procedurais de alta nitidez (asfalto, calçada, terra vermelha laterítica, mural urbano angolano, telhas).',
          'Ciclo Dia/Noite dinâmico: Manhã suave, Meio-dia tropical, Fim de tarde dourado (16:20 padrão) e Noite com postes iluminados e faróis activos.',
        ],
      },
    ],
  },
  {
    id: 'arch',
    tabLabel: '3. Arquitectura & Ficheiros',
    title: 'Arquitectura Técnica & Estrutura Modular',
    blocks: [
      {
        heading: 'Stack Seleccionada (Web MVP Escalável)',
        items: [
          'Motor 3D: Three.js com PBR, RoomEnvironment IBL, InstancedMesh para vegetação e detecção automática de Software WebGL.',
          'Interface: React 19 + TypeScript + Tailwind CSS v4 desacoplados do loop a 60Hz.',
          'Backend & Multiplayer: Express + servidor WebSocket (/ws) em server.ts com estado autoritativo no servidor.',
        ],
      },
      {
        heading: 'Estrutura de Ficheiros do Projecto',
        items: [
          'server.ts — Servidor HTTP/Express + WebSocket autoritativo de presença, emotes, chat, eventos musicais/comunitários, eleições, leilões e comércio P2P.',
          'src/game/ — Lógica pura desacoplada: types.ts, constants.ts, musicCatalog.ts, simulation.ts, simulation.test.ts, multiplayer.ts, gddData.ts.',
          'src/engine/ — Motor 3D: WorldEngine.ts, worldBuilder.ts (5 regiões incluindo Young Fine Street), characterMesh.ts, vehicleMesh.ts, textures.ts, atmosphere.ts, audio.ts, stageAudio.ts.',
          'src/components/ — Menu principal, Criador 3D, HUD com controlo contextual de palco, Modais de interacção/P2P, Eventos musicais e Abordagens.',
        ],
      },
    ],
  },
  {
    id: 'status',
    tabLabel: '4. Relatório & Expansão',
    title: 'Estado de Implementação, Execução & Expansão',
    blocks: [
      {
        heading: 'Implementado & Funcional neste Projecto (Fase 3)',
        items: [
          '5 Regiões Jogáveis em 3D: Luanda · Viana, Luanda · Cazenga (com caixas de água, Bar do Bigode e assaltantes de esquina), Luanda · Ilha & Praça da Festa, YOUNG FINE STREET (zona cultural Hip-Hop/Rap com pórtico, grafite, pórticos de poste e Palco Young Fine) e Huambo · Planalto.',
          'Palco Young Fine & Áudio Espacial: Música sincronizada por distância, controlos [E — Ouvir/Parar] e [G — Dançar/Parar], emotes sincronizados em multiplayer, troca de faixas, controlo de volume e captura de fotografia.',
          'Assaltantes de Esquina & Risco Pós-00h: Assaltantes encostados a paredes/becos com cigarro ou bastão perseguem ao passar próximo e furtam dinheiro/objectos ao alcançar — prejuízo agravado por cidade e a partir das 00h00 (2.0×).',
          'Comércio P2P & Patrulha Policial: Jogadores podem negociar objectos encontrados na mochila; efectuar trocas perto de uma patrulha policial resulta em multa, confisco do item e perda de reputação para ambos.',
          'Eventos Multiplayer em Tempo Real (WebSocket): Noite Hip Hop & DJ Sessions na Young Fine Street, Festa da Cidade, Eleições Municipais e Leilões Públicos.',
        ],
      },
      {
        heading: 'O que é Provisório & Plano das 21 Províncias',
        items: [
          'Faixas do Palco Young Fine: Pré-visualização instrumental original em Web Audio pronta para receber ficheiros oficiais autorizados (@YOUNGFINE).',
          'Persistência & Contas: Salvamento local (localStorage com migração automática) + estado multiplayer em memória no servidor.',
          'Streaming Regional: Carregamento independente validado em 5 zonas, preparado para escalar às 21 províncias de Angola.',
        ],
      },
      {
        heading: 'Guia de Execução e Testes',
        items: [
          'Controlos: WASD / Setas para caminhar · Shift para correr · E para interagir / ouvir palco · G para dançar no palco (ou abrir Codex fora da zona) · F para conduzir · M para som · H para modo Cinema · Esc/P para pausa.',
          'Execução local: npm install && npm run dev (servidor Express + Vite + WebSocket na porta 3000).',
        ],
      },
    ],
  },
];
