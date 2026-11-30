import type {
  CharacterAppearance,
  CharacterEmote,
  ChatMessage,
  ItemRarity,
  MultiplayerWorldEventsState,
  P2PTradeSettlement,
  RegionId,
  RemotePlayer,
} from './types';

export interface ServerActionAck {
  ok: boolean;
  message: string;
  kind?: 'event_reward' | 'election_action' | 'auction_bid';
  eventTitle?: string;
  rewardKz?: number;
  rewardXp?: number;
  lotTitle?: string;
  amountKz?: number;
}

export interface MultiplayerEvents {
  onStatusChange: (connected: boolean) => void;
  onPlayersChange: (players: RemotePlayer[]) => void;
  onChatMessage: (message: ChatMessage) => void;
  onChatHistory: (messages: ChatMessage[]) => void;
  onEventsUpdate: (eventsState: MultiplayerWorldEventsState) => void;
  onActionAck: (ack: ServerActionAck) => void;
  onP2PTradeSettled: (settlement: P2PTradeSettlement) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private players = new Map<string, RemotePlayer>();
  private events: MultiplayerEvents;
  private playerId: string;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 12;
  private closed = false;
  private lastSentMove: {
    region: RegionId;
    x: number;
    z: number;
    rotY: number;
    isDriving: boolean;
    emote: CharacterEmote;
    sentAtMs: number;
  } | null = null;
  private visibilityListener: (() => void) | null = null;
  private latestJoinPayload: {
    name: string;
    region: RegionId;
    x: number;
    y: number;
    z: number;
    rotY: number;
    isDriving: boolean;
    level: number;
    emote?: CharacterEmote;
    appearance: CharacterAppearance;
  } | null = null;

  constructor(playerId: string, events: MultiplayerEvents) {
    this.playerId = playerId;
    this.events = events;
    if (typeof document !== 'undefined') {
      this.visibilityListener = () => {
        if (
          document.visibilityState === 'visible' &&
          !this.closed &&
          (!this.ws || this.ws.readyState === WebSocket.CLOSED)
        ) {
          this.reconnectAttempts = 0;
          this.scheduleReconnect(400);
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  public getPlayerId(): string {
    return this.playerId;
  }

  public connect(initialPlayer: {
    name: string;
    region: RegionId;
    x: number;
    y: number;
    z: number;
    rotY: number;
    isDriving: boolean;
    level: number;
    emote?: CharacterEmote;
    appearance: CharacterAppearance;
  }) {
    this.latestJoinPayload = initialPlayer;
    this.closed = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  private scheduleReconnect(explicitDelayMs?: number) {
    if (this.closed) return;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      return;
    }
    const baseDelay =
      explicitDelayMs ?? Math.min(30_000, 2500 * Math.pow(2, this.reconnectAttempts));
    const jitter = Math.floor(Math.random() * 800);
    this.reconnectAttempts += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, baseDelay + jitter);
  }

  private openSocket() {
    if (this.closed) return;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)
    ) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
        this.events.onStatusChange(true);
        if (this.latestJoinPayload) {
          ws.send(
            JSON.stringify({
              type: 'player:join',
              player: {
                id: this.playerId,
                ...this.latestJoinPayload,
              },
            })
          );
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'world:init') {
            this.reconnectAttempts = 0;
            this.players.clear();
            for (const p of msg.players as RemotePlayer[]) {
              this.players.set(p.id, p);
            }
            this.events.onPlayersChange(Array.from(this.players.values()));
            if (Array.isArray(msg.chat)) {
              this.events.onChatHistory(msg.chat);
            }
            if (msg.eventsState) {
              this.events.onEventsUpdate(msg.eventsState as MultiplayerWorldEventsState);
            }
          } else if (msg.type === 'player:joined' && msg.player) {
            const p = msg.player as RemotePlayer;
            this.players.set(p.id, p);
            this.events.onPlayersChange(Array.from(this.players.values()));
          } else if (msg.type === 'player:moved') {
            const p = this.players.get(msg.id);
            if (p) {
              p.region = msg.region;
              p.x = msg.x;
              p.y = msg.y;
              p.z = msg.z;
              p.rotY = msg.rotY;
              p.isDriving = msg.isDriving;
              if (typeof msg.level === 'number') p.level = msg.level;
              if (typeof msg.emote === 'string') p.emote = msg.emote as CharacterEmote;
              p.lastSeen = Date.now();
              this.events.onPlayersChange(Array.from(this.players.values()));
            }
          } else if (msg.type === 'player:left') {
            if (this.players.delete(msg.id)) {
              this.events.onPlayersChange(Array.from(this.players.values()));
            }
          } else if (msg.type === 'chat:message' && msg.message) {
            this.events.onChatMessage(msg.message as ChatMessage);
          } else if (msg.type === 'events:update' && msg.payload) {
            this.events.onEventsUpdate(msg.payload as MultiplayerWorldEventsState);
          } else if (msg.type === 'action:ack') {
            this.events.onActionAck(msg as ServerActionAck);
          } else if (msg.type === 'p2p:settled' && msg.settlement) {
            this.events.onP2PTradeSettled(msg.settlement as P2PTradeSettlement);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.events.onStatusChange(false);
        this.ws = null;
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      };
    } catch {
      this.events.onStatusChange(false);
      this.scheduleReconnect();
    }
  }

  public sendMove(
    region: RegionId,
    x: number,
    y: number,
    z: number,
    rotY: number,
    isDriving: boolean,
    level = 1,
    emote: CharacterEmote = 'none'
  ) {
    if (this.latestJoinPayload) {
      this.latestJoinPayload = {
        ...this.latestJoinPayload,
        region,
        x,
        y,
        z,
        rotY,
        isDriving,
        level,
        emote,
      };
    }
    const selfEntry = this.players.get(this.playerId);
    if (selfEntry && (selfEntry.region !== region || selfEntry.level !== level || selfEntry.emote !== emote)) {
      selfEntry.region = region;
      selfEntry.x = x;
      selfEntry.y = y;
      selfEntry.z = z;
      selfEntry.rotY = rotY;
      selfEntry.isDriving = isDriving;
      selfEntry.level = level;
      selfEntry.emote = emote;
      this.events.onPlayersChange(Array.from(this.players.values()));
    }
    const now = Date.now();
    const prev = this.lastSentMove;
    const unchanged =
      prev &&
      prev.region === region &&
      prev.isDriving === isDriving &&
      prev.emote === emote &&
      Math.hypot(prev.x - x, prev.z - z) < 0.04 &&
      Math.abs(prev.rotY - rotY) < 0.04 &&
      now - prev.sentAtMs < 4000;
    if (unchanged) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.lastSentMove = { region, x, z, rotY, isDriving, emote, sentAtMs: now };
      this.ws.send(
        JSON.stringify({
          type: 'player:move',
          region,
          x,
          y,
          z,
          rotY,
          isDriving,
          level,
          emote,
        })
      );
    }
  }

  public sendChat(text: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'player:chat', text }));
    }
  }

  public joinEvent(eventId: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'event:join', eventId }));
    }
  }

  public registerCandidate(roleTitle: string, proposal: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'election:register', roleTitle, proposal }));
    }
  }

  public voteCandidate(candidateId: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'election:vote', candidateId }));
    }
  }

  public placeAuctionBid(lotId: string, amountKz: number, playerBalanceKz: number) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'auction:bid', lotId, amountKz, playerBalanceKz }));
    }
  }

  public sendP2POffer(
    itemId: string,
    itemName: string,
    rarity: ItemRarity,
    priceKz: number,
    nearPatrol: boolean
  ) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'p2p:offer',
          itemId,
          itemName,
          rarity,
          priceKz,
          nearPatrol,
        })
      );
    }
  }

  public cancelP2POffer(offerId: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'p2p:cancel', offerId }));
    }
  }

  public buyP2POffer(offerId: string, buyerBalanceKz: number, buyerNearPatrol: boolean) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'p2p:buy',
          offerId,
          buyerBalanceKz,
          buyerNearPatrol,
        })
      );
    }
  }

  public disconnect() {
    this.closed = true;
    if (this.visibilityListener && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
