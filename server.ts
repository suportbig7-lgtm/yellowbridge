import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

type RegionId = 'viana' | 'cazenga' | 'ilha' | 'young_fine' | 'huambo';

interface PlayerPresence {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  isDriving: boolean;
  level: number;
  emote: string;
  appearance: {
    skinTone: string;
    hairStyle: string;
    hairColor: string;
    shirtColor: string;
    pantsColor: string;
    accessory: string;
  };
  lastSeen: number;
}

interface ChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  region: string;
  text: string;
  timestamp: number;
}

interface CityEventEntry {
  id: string;
  title: string;
  category: 'festival' | 'desporto' | 'cultura' | 'empreendedorismo' | 'musica';
  region: RegionId;
  locationName: string;
  scheduleLabel: string;
  dateLabel?: string;
  artist?: string;
  trackTitle?: string;
  status?: 'ao_vivo' | 'agendado' | 'encerrado';
  description: string;
  rewardKz: number;
  rewardXp: number;
  participants: Array<{ id: string; name: string }>;
}

interface P2PTradeOfferEntry {
  id: string;
  sellerId: string;
  sellerName: string;
  region: RegionId;
  itemId: string;
  itemName: string;
  rarity: 'comum' | 'raro' | 'epico';
  priceKz: number;
  sellerNearPatrol: boolean;
  createdAtMs: number;
}

interface ElectionCandidateEntry {
  id: string;
  playerId: string;
  name: string;
  roleTitle: string;
  proposal: string;
  votes: number;
}

interface ElectionState {
  cycleNumber: number;
  title: string;
  endsAtMs: number;
  status: 'campanha' | 'apurado';
  winnerName: string | null;
  candidates: ElectionCandidateEntry[];
  votedPlayerIds: string[];
}

interface AuctionBidEntry {
  bidderId: string;
  bidderName: string;
  amountKz: number;
  timestamp: number;
}

interface AuctionLotEntry {
  id: string;
  title: string;
  category: 'veiculo' | 'imovel' | 'coleccionavel' | 'equipamento';
  description: string;
  sellerName: string;
  startPriceKz: number;
  minIncrementKz: number;
  currentBidKz: number;
  highestBidderId: string | null;
  highestBidderName: string | null;
  endsAtMs: number;
  closed: boolean;
  bids: AuctionBidEntry[];
}

const VALID_REGIONS: RegionId[] = ['viana', 'cazenga', 'ilha', 'young_fine', 'huambo'];
function sanitizeRegion(r: unknown): RegionId {
  return typeof r === 'string' && VALID_REGIONS.includes(r as RegionId)
    ? (r as RegionId)
    : 'viana';
}

const VALID_EMOTES = ['none', 'dance', 'clap', 'celebrate'];
function sanitizeEmote(e: unknown): string {
  return typeof e === 'string' && VALID_EMOTES.includes(e) ? e : 'none';
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  const players = new Map<string, PlayerPresence>();
  const socketsById = new Map<string, WebSocket>();
  const chatHistory: ChatEntry[] = [];

  const cityEvents: CityEventEntry[] = [
    {
      id: 'evt_yf_noite_hiphop',
      title: 'Noite Hip Hop · Young Fine Street',
      category: 'musica',
      region: 'young_fine',
      locationName: 'Palco Young Fine · Young Fine Street',
      scheduleLabel: 'Ao vivo agora · 20:00–00:30',
      dateLabel: 'Sexta-feira · Palco Principal',
      artist: 'YOUNG FINE',
      trackTitle: 'Young Fine Street (Instrumental Hip-Hop)',
      status: 'ao_vivo',
      description:
        'Actuação especial em homenagem ao grupo angolano YOUNG FINE com iluminação de palco, grafite urbano e dança colectiva.',
      rewardKz: 4500,
      rewardXp: 50,
      participants: [],
    },
    {
      id: 'evt_yf_dj_session',
      title: 'DJ Session · Batidas da Banda',
      category: 'musica',
      region: 'young_fine',
      locationName: 'Palco Young Fine · Zona Sul',
      scheduleLabel: 'Sábado · 18:30–22:00',
      dateLabel: 'Sábado · DJ Fine',
      artist: 'YOUNG FINE · Convidados',
      trackTitle: 'Luzes da Banda (Afro-Rap Beat)',
      status: 'agendado',
      description:
        'Sessão aberta de Afro-Rap e batidas de Luanda com troca de vinis raros e encontro de fãs na rua cultural.',
      rewardKz: 3800,
      rewardXp: 40,
      participants: [],
    },
    {
      id: 'evt_yf_lancamento',
      title: 'Lançamento & Cypher · Palco Young Fine',
      category: 'musica',
      region: 'young_fine',
      locationName: 'Palco Young Fine · Young Fine Street',
      scheduleLabel: 'Domingo · 19:00–23:00',
      dateLabel: 'Domingo · Especial Street',
      artist: 'YOUNG FINE · DJ Set',
      trackTitle: 'Cypher do Asfalto (808 Groove)',
      status: 'agendado',
      description:
        'Cypher aberto ao público para improvisos, fotografia no pórtico Young Fine Street e prémios de cultura urbana.',
      rewardKz: 5200,
      rewardXp: 55,
      participants: [],
    },
    {
      id: 'evt_festa_cidade',
      title: 'Festa da Cidade de Luanda',
      category: 'festival',
      region: 'ilha',
      locationName: 'Praça da Independência & Ilha',
      scheduleLabel: 'Ao vivo hoje · 18:00–23:30',
      description:
        'Palco principal com música angolana, barracas de gastronomia, espaço de fotografias e prémios comunitários.',
      rewardKz: 5000,
      rewardXp: 45,
      participants: [],
    },
    {
      id: 'evt_futebol_cazenga',
      title: 'Torneio Comunitário de Futebol 7',
      category: 'desporto',
      region: 'cazenga',
      locationName: 'Campo Comunitário · Cazenga',
      scheduleLabel: 'Sábado · 16:30',
      description:
        'Equipas dos bairros de Luanda defrontam-se num campeonato saudável para fortalecer a comunidade.',
      rewardKz: 4200,
      rewardXp: 35,
      participants: [],
    },
    {
      id: 'evt_feira_viana',
      title: 'Feira de Emprego & Negócios de Viana',
      category: 'empreendedorismo',
      region: 'viana',
      locationName: 'Centro de Formação · Viana',
      scheduleLabel: 'Quinta-feira · 10:00–17:00',
      description:
        'Encontro de oficinas, comerciantes e jovens empreendedores para novas parcerias em Kwanza.',
      rewardKz: 3500,
      rewardXp: 30,
      participants: [],
    },
    {
      id: 'evt_festival_huambo',
      title: 'Festival Cultural & Colheita do Planalto',
      category: 'cultura',
      region: 'huambo',
      locationName: 'Praça da Cooperativa · Huambo',
      scheduleLabel: 'Domingo · 14:00',
      description:
        'Danças tradicionais, exposição de produtos agrícolas e intercâmbio entre províncias.',
      rewardKz: 4000,
      rewardXp: 40,
      participants: [],
    },
  ];
  const p2pOffers: P2PTradeOfferEntry[] = [];

  const createInitialElection = (cycleNumber: number): ElectionState => ({
    cycleNumber,
    title: 'Eleições Municipais Comunitárias · Luanda & Províncias',
    endsAtMs: Date.now() + 18 * 60 * 1000,
    status: 'campanha',
    winnerName: null,
    candidates: [
      {
        id: 'cand_claudia',
        playerId: 'npc_claudia',
        name: 'Dra. Cláudia Nogueira',
        roleTitle: 'Gestora Municipal',
        proposal: 'Expandir iluminação solar nos becos do Cazenga e apoiar mercados locais.',
        votes: 14,
      },
      {
        id: 'cand_mateus',
        playerId: 'npc_mateus',
        name: 'Eng. Mateus Silva',
        roleTitle: 'Representante Comunitário',
        proposal: 'Melhorar rotas de candongueiros e criar bolsas de formação técnica.',
        votes: 11,
      },
    ],
    votedPlayerIds: [],
  });

  let electionState: ElectionState = createInitialElection(1);

  const auctionLots: AuctionLotEntry[] = [
    {
      id: 'lot_candongueiro_vip',
      title: 'Candongueiro Executivo Azul & Ouro',
      category: 'veiculo',
      description: 'Viatura de transporte urbano personalizada com alta durabilidade.',
      sellerName: 'Garagem Central de Luanda',
      startPriceKz: 18000,
      minIncrementKz: 1500,
      currentBidKz: 18000,
      highestBidderId: null,
      highestBidderName: null,
      endsAtMs: Date.now() + 12 * 60 * 1000,
      closed: false,
      bids: [],
    },
    {
      id: 'lot_terreno_viana',
      title: 'Lote Comercial na Avenida de Viana',
      category: 'imovel',
      description: 'Espaço licenciado junto à avenida principal para futura loja ou oficina.',
      sellerName: 'Administração Comunitária',
      startPriceKz: 28000,
      minIncrementKz: 2500,
      currentBidKz: 28000,
      highestBidderId: null,
      highestBidderName: null,
      endsAtMs: Date.now() + 15 * 60 * 1000,
      closed: false,
      bids: [],
    },
    {
      id: 'lot_mascara_chokwe',
      title: 'Peça Histórica Mwana Pwo (Edição Museu)',
      category: 'coleccionavel',
      description: 'Obra artesanal rara certificada pela Casa da Cultura.',
      sellerName: 'Colecção Dundo',
      startPriceKz: 11000,
      minIncrementKz: 1000,
      currentBidKz: 11000,
      highestBidderId: null,
      highestBidderName: null,
      endsAtMs: Date.now() + 10 * 60 * 1000,
      closed: false,
      bids: [],
    },
  ];

  function getEventsPayload() {
    return {
      events: cityEvents,
      election: electionState,
      auctions: auctionLots,
      p2pOffers,
      serverTimeMs: Date.now(),
    };
  }

  function broadcast(payload: unknown, excludeId?: string) {
    const raw = JSON.stringify(payload);
    for (const [id, client] of socketsById.entries()) {
      if (excludeId && id === excludeId) continue;
      if (client.readyState === WebSocket.OPEN) {
        client.send(raw);
      }
    }
  }

  // Periodic server tick to settle expired auctions & election cycles cleanly
  const lifecycleTimer = setInterval(() => {
    const now = Date.now();
    let changed = false;

    for (const lot of auctionLots) {
      if (!lot.closed && now >= lot.endsAtMs) {
        lot.closed = true;
        changed = true;
      }
    }

    if (electionState.status === 'campanha' && now >= electionState.endsAtMs) {
      const sorted = [...electionState.candidates].sort((a, b) => b.votes - a.votes);
      electionState.status = 'apurado';
      electionState.winnerName = sorted[0]?.name ?? 'Empate Técnico';
      changed = true;
    }

    if (changed) {
      broadcast({ type: 'events:update', payload: getEventsPayload() });
    }
  }, 2500);

  // Prune stale ghost sockets/players inactive for > 120s
  const pruneTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, p] of players.entries()) {
      if (now - p.lastSeen > 120_000) {
        players.delete(id);
        socketsById.delete(id);
        broadcast({ type: 'player:left', id });
      }
    }
  }, 30_000);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'yellow-bridgeth-world-server',
      onlinePlayers: players.size,
      activeEvents: cityEvents.length,
      openAuctions: auctionLots.filter((a) => !a.closed).length,
      timestamp: Date.now(),
    });
  });

  app.get('/api/world/status', (_req, res) => {
    res.json({
      onlinePlayers: Array.from(players.values()).map((p) => ({
        id: p.id,
        name: p.name,
        region: p.region,
        level: p.level,
      })),
      recentMessages: chatHistory.slice(-15),
      ...getEventsPayload(),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 32 * 1024,
    perMessageDeflate: false,
  });

  wss.on('connection', (ws) => {
    let clientId: string | null = null;
    let windowStartMs = Date.now();
    let msgCountInWindow = 0;
    let lastChatAtMs = 0;

    const sendToSelf = (payload: unknown) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
      }
    };

    ws.on('message', (data) => {
      try {
        const nowMs = Date.now();
        if (nowMs - windowStartMs >= 1000) {
          windowStartMs = nowMs;
          msgCountInWindow = 0;
        }
        msgCountInWindow += 1;
        if (msgCountInWindow > 24) return;

        const msg = JSON.parse(String(data));
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'player:join' && msg.player && typeof msg.player.id === 'string') {
          const p = msg.player as PlayerPresence;
          clientId = p.id.slice(0, 48);
          const sanitized: PlayerPresence = {
            id: clientId,
            name: String(p.name || 'Viajante').slice(0, 28),
            region: sanitizeRegion(p.region),
            x: Number.isFinite(p.x) ? Math.max(-180, Math.min(180, p.x)) : 0,
            y: Number.isFinite(p.y) ? Math.max(-10, Math.min(30, p.y)) : 0,
            z: Number.isFinite(p.z) ? Math.max(-180, Math.min(180, p.z)) : 0,
            rotY: Number.isFinite(p.rotY) ? p.rotY : 0,
            isDriving: Boolean(p.isDriving),
            level: Number.isFinite(p.level) ? Math.max(1, Math.round(p.level)) : 1,
            emote: sanitizeEmote((p as { emote?: unknown }).emote),
            appearance: p.appearance,
            lastSeen: Date.now(),
          };
          players.set(clientId, sanitized);
          socketsById.set(clientId, ws);

          sendToSelf({
            type: 'world:init',
            players: Array.from(players.values()),
            chat: chatHistory.slice(-25),
            eventsState: getEventsPayload(),
            serverTime: Date.now(),
          });

          broadcast({ type: 'player:joined', player: sanitized }, clientId);
          return;
        }

        if (!clientId) return;
        const current = players.get(clientId);
        if (!current) return;

        if (msg.type === 'player:move') {
          current.x = Number.isFinite(msg.x) ? Math.max(-180, Math.min(180, msg.x)) : current.x;
          current.y = Number.isFinite(msg.y) ? Math.max(-10, Math.min(30, msg.y)) : current.y;
          current.z = Number.isFinite(msg.z) ? Math.max(-180, Math.min(180, msg.z)) : current.z;
          current.rotY = Number.isFinite(msg.rotY) ? msg.rotY : current.rotY;
          current.region = sanitizeRegion(msg.region);
          current.isDriving = Boolean(msg.isDriving);
          if (msg.emote !== undefined) {
            current.emote = sanitizeEmote(msg.emote);
          }
          if (Number.isFinite(msg.level)) {
            current.level = Math.max(1, Math.round(msg.level));
          }
          current.lastSeen = Date.now();

          broadcast(
            {
              type: 'player:moved',
              id: clientId,
              region: current.region,
              x: current.x,
              y: current.y,
              z: current.z,
              rotY: current.rotY,
              isDriving: current.isDriving,
              level: current.level,
              emote: current.emote,
            },
            clientId
          );
          return;
        }

        if (msg.type === 'player:chat' && typeof msg.text === 'string') {
          const nowChat = Date.now();
          if (nowChat - lastChatAtMs < 650) return;
          lastChatAtMs = nowChat;
          const clean = msg.text.trim().slice(0, 220);
          if (!clean) return;
          const entry: ChatEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            senderId: clientId,
            senderName: current.name,
            region: current.region,
            text: clean,
            timestamp: Date.now(),
          };
          chatHistory.push(entry);
          if (chatHistory.length > 50) chatHistory.shift();
          broadcast({ type: 'chat:message', message: entry });
          return;
        }

        // Authoritative Event Participation
        if (msg.type === 'event:join' && typeof msg.eventId === 'string') {
          const evt = cityEvents.find((e) => e.id === msg.eventId);
          if (!evt) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Evento não encontrado.' });
            return;
          }
          const already = evt.participants.some((p) => p.id === clientId);
          if (already) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: `Já estás inscrito em ${evt.title}!`,
            });
            return;
          }
          evt.participants.push({ id: clientId, name: current.name });
          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({
            type: 'action:ack',
            ok: true,
            kind: 'event_reward',
            eventTitle: evt.title,
            rewardKz: evt.rewardKz,
            rewardXp: evt.rewardXp,
            message: `Inscrição confirmada em ${evt.title}! +${evt.rewardKz.toLocaleString('pt-PT')} Kz · +${evt.rewardXp} XP`,
          });
          return;
        }

        // Authoritative Election Registration
        if (msg.type === 'election:register') {
          if (electionState.status !== 'campanha') {
            sendToSelf({ type: 'action:ack', ok: false, message: 'O período de campanha já encerrou.' });
            return;
          }
          if (electionState.candidates.some((c) => c.playerId === clientId)) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Já apresentaste a tua candidatura neste ciclo.' });
            return;
          }
          const roleTitle = String(msg.roleTitle || 'Representante Comunitário').trim().slice(0, 42);
          const proposal = String(msg.proposal || '').trim().slice(0, 140);
          if (proposal.length < 6) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Escreve uma proposta com pelo menos 6 caracteres.' });
            return;
          }
          electionState.candidates.push({
            id: `cand_${clientId}`,
            playerId: clientId,
            name: current.name,
            roleTitle,
            proposal,
            votes: 0,
          });
          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({
            type: 'action:ack',
            ok: true,
            kind: 'election_action',
            message: `Candidatura registada como ${roleTitle}! Podes pedir votos na comunidade.`,
          });
          return;
        }

        // Authoritative Election Vote (1 vote per player per cycle)
        if (msg.type === 'election:vote' && typeof msg.candidateId === 'string') {
          if (electionState.status !== 'campanha') {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Votação encerrada neste ciclo.' });
            return;
          }
          if (electionState.votedPlayerIds.includes(clientId)) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Já votaste neste ciclo eleitoral!' });
            return;
          }
          const candidate = electionState.candidates.find((c) => c.id === msg.candidateId);
          if (!candidate) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Candidato inválido.' });
            return;
          }
          candidate.votes += 1;
          electionState.votedPlayerIds.push(clientId);
          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({
            type: 'action:ack',
            ok: true,
            kind: 'event_reward',
            eventTitle: 'Voto Cívico nas Eleições',
            rewardKz: 1000,
            rewardXp: 25,
            message: `Voto registado em ${candidate.name}! Recebeste 1 000 Kz de incentivo cívico (+25 XP).`,
          });
          return;
        }

        // Authoritative Public Auction Bid
        if (msg.type === 'auction:bid' && typeof msg.lotId === 'string') {
          const lot = auctionLots.find((l) => l.id === msg.lotId);
          if (!lot || lot.closed || Date.now() >= lot.endsAtMs) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Este lote de leilão já encerrou.' });
            return;
          }
          const amountKz = Math.round(Number(msg.amountKz));
          const reportedBalance = Math.round(Number(msg.playerBalanceKz));
          const minRequired = lot.highestBidderId
            ? lot.currentBidKz + lot.minIncrementKz
            : lot.startPriceKz;

          if (!Number.isFinite(amountKz) || amountKz < minRequired) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: `Lance mínimo exigido: ${minRequired.toLocaleString('pt-PT')} Kz.`,
            });
            return;
          }
          if (!Number.isFinite(reportedBalance) || amountKz > reportedBalance) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: 'Saldo em Kz insuficiente para cobrir este lance.',
            });
            return;
          }
          if (lot.highestBidderId === clientId) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: 'Já deténs o maior lance actual neste lote!',
            });
            return;
          }

          lot.currentBidKz = amountKz;
          lot.highestBidderId = clientId;
          lot.highestBidderName = current.name;
          lot.bids.unshift({
            bidderId: clientId,
            bidderName: current.name,
            amountKz,
            timestamp: Date.now(),
          });
          if (lot.bids.length > 10) lot.bids.pop();

          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({
            type: 'action:ack',
            ok: true,
            kind: 'auction_bid',
            lotTitle: lot.title,
            amountKz,
            message: `Lance aceite em ${lot.title}: ${amountKz.toLocaleString('pt-PT')} Kz!`,
          });
          return;
        }

        // Authoritative P2P Found-Item Offer
        if (msg.type === 'p2p:offer' && typeof msg.itemId === 'string' && typeof msg.itemName === 'string') {
          const priceKz = Math.round(Number(msg.priceKz));
          if (!Number.isFinite(priceKz) || priceKz < 500 || priceKz > 500000) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: 'Define um preço válido entre 500 Kz e 500 000 Kz.',
            });
            return;
          }
          const existingOffer = p2pOffers.find(
            (o) => o.sellerId === clientId && o.itemId === msg.itemId
          );
          if (existingOffer) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: 'Já tens uma oferta activa para este item encontrado.',
            });
            return;
          }
          const rarity =
            msg.rarity === 'epico' || msg.rarity === 'raro' ? msg.rarity : 'comum';
          const offer: P2PTradeOfferEntry = {
            id: `p2p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            sellerId: clientId,
            sellerName: current.name,
            region: current.region,
            itemId: msg.itemId.slice(0, 64),
            itemName: msg.itemName.slice(0, 64),
            rarity,
            priceKz,
            sellerNearPatrol: Boolean(msg.nearPatrol),
            createdAtMs: Date.now(),
          };
          p2pOffers.unshift(offer);
          if (p2pOffers.length > 24) p2pOffers.pop();
          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({
            type: 'action:ack',
            ok: true,
            message: `Oferta P2P publicada: ${offer.itemName} por ${priceKz.toLocaleString('pt-PT')} Kz!`,
          });
          return;
        }

        // Authoritative P2P Offer Cancel
        if (msg.type === 'p2p:cancel' && typeof msg.offerId === 'string') {
          const idx = p2pOffers.findIndex((o) => o.id === msg.offerId && o.sellerId === clientId);
          if (idx === -1) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Oferta P2P não encontrada.' });
            return;
          }
          p2pOffers.splice(idx, 1);
          broadcast({ type: 'events:update', payload: getEventsPayload() });
          sendToSelf({ type: 'action:ack', ok: true, message: 'Oferta P2P removida do mercado.' });
          return;
        }

        // Authoritative P2P Buy with Police Patrol Interception Check
        if (msg.type === 'p2p:buy' && typeof msg.offerId === 'string') {
          const idx = p2pOffers.findIndex((o) => o.id === msg.offerId);
          if (idx === -1) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Esta oferta já não está disponível.' });
            return;
          }
          const offer = p2pOffers[idx];
          if (offer.sellerId === clientId) {
            sendToSelf({ type: 'action:ack', ok: false, message: 'Não podes comprar a tua própria oferta.' });
            return;
          }
          const buyerBalanceKz = Math.round(Number(msg.buyerBalanceKz));
          if (!Number.isFinite(buyerBalanceKz) || buyerBalanceKz < offer.priceKz) {
            sendToSelf({
              type: 'action:ack',
              ok: false,
              message: `Saldo insuficiente para pagar ${offer.priceKz.toLocaleString('pt-PT')} Kz.`,
            });
            return;
          }

          p2pOffers.splice(idx, 1);
          const caughtByPatrol = Boolean(offer.sellerNearPatrol || msg.buyerNearPatrol);
          const fineKz = caughtByPatrol ? Math.max(2500, Math.round(offer.priceKz * 0.65)) : 0;

          const sellerSocket = socketsById.get(offer.sellerId);
          if (sellerSocket && sellerSocket.readyState === WebSocket.OPEN) {
            sellerSocket.send(
              JSON.stringify({
                type: 'p2p:settled',
                settlement: {
                  offerId: offer.id,
                  role: 'seller',
                  itemId: offer.itemId,
                  itemName: offer.itemName,
                  rarity: offer.rarity,
                  priceKz: offer.priceKz,
                  caughtByPatrol,
                  fineKz,
                  counterpartyName: current.name,
                },
              })
            );
          }

          sendToSelf({
            type: 'p2p:settled',
            settlement: {
              offerId: offer.id,
              role: 'buyer',
              itemId: offer.itemId,
              itemName: offer.itemName,
              rarity: offer.rarity,
              priceKz: offer.priceKz,
              caughtByPatrol,
              fineKz,
              counterpartyName: offer.sellerName,
            },
          });

          broadcast({ type: 'events:update', payload: getEventsPayload() });
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      if (clientId) {
        players.delete(clientId);
        socketsById.delete(clientId);
        let removedOffer = false;
        for (let i = p2pOffers.length - 1; i >= 0; i--) {
          if (p2pOffers[i].sellerId === clientId) {
            p2pOffers.splice(i, 1);
            removedOffer = true;
          }
        }
        if (removedOffer) {
          broadcast({ type: 'events:update', payload: getEventsPayload() });
        }
        broadcast({ type: 'player:left', id: clientId });
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Yellow Bridgeth server listening on http://0.0.0.0:${PORT}`);
  });

  server.on('close', () => {
    clearInterval(lifecycleTimer);
    clearInterval(pruneTimer);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
