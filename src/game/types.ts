export type GameScreenState = 'title' | 'creator' | 'playing' | 'paused';

export type RegionId = 'viana' | 'cazenga' | 'ilha' | 'young_fine' | 'huambo';

export type HairStyleId = 'afro' | 'fade' | 'braids' | 'bun' | 'wavy' | 'locs' | 'buzz';
export type AccessoryId = 'none' | 'glasses' | 'cap' | 'backpack';
export type OutfitStyleId = 'classic' | 'urban_jacket' | 'tech_hoodie';
export type FacialExpressionId = 'neutral' | 'happy' | 'angry' | 'surprised' | 'confident';

export type CharacterEmote = 'none' | 'dance' | 'clap' | 'celebrate';
export type CharacterHeldProp = 'none' | 'cigarette' | 'bat' | 'bacia';
export type BodyBuildId = 'athletic' | 'curvy_heavy';

export interface CharacterAppearance {
  skinTone: string;
  hairStyle: HairStyleId;
  hairColor: string;
  shirtColor: string;
  pantsColor: string;
  accessory: AccessoryId;
  outfitStyle?: OutfitStyleId;
  expression?: FacialExpressionId;
  bodyBuild?: BodyBuildId;
}

export interface PlayerNeeds {
  hunger: number;
  energy: number;
  thirst: number;
  hygiene: number;
  social: number;
  health: number;
}

export type ItemCategory = 'food' | 'drink' | 'tool' | 'produce' | 'collectible' | 'merchandise';
export type ItemRarity = 'comum' | 'raro' | 'epico';

export interface CatalogItem {
  id: string;
  name: string;
  category: ItemCategory;
  priceKz: number;
  resaleKz?: number;
  isRisky?: boolean;
  description: string;
  rarity?: ItemRarity;
  hungerRestore?: number;
  thirstRestore?: number;
  energyRestore?: number;
  healthRestore?: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  quantity: number;
  priceKz: number;
  resaleKz?: number;
  isRisky?: boolean;
  rarity?: ItemRarity;
  hungerRestore?: number;
  thirstRestore?: number;
  energyRestore?: number;
  healthRestore?: number;
}

export interface ObjectiveItem {
  id: string;
  title: string;
  completed: boolean;
  rewardKz: number;
}

export type DailyTaskKind =
  | 'visit_market'
  | 'socialize'
  | 'work_shift'
  | 'study_course'
  | 'listen_young_fine'
  | 'caop_or_zungueira'
  | 'rest_seat';

export interface DailyTaskItem {
  id: string;
  day: number;
  kind: DailyTaskKind;
  title: string;
  hint: string;
  xpReward: number;
  completed: boolean;
}

export interface PlayerSkills {
  mecanica: number;
  comercio: number;
  agricultura: number;
  cultura: number;
}

export interface JobDefinition {
  id: string;
  region: RegionId;
  title: string;
  locationName: string;
  payKz: number;
  energyCost: number;
  hungerCost: number;
  thirstCost: number;
  skillKey: keyof PlayerSkills;
  requiredSkillLevel: number;
  description: string;
}

export interface CourseDefinition {
  id: string;
  title: string;
  feeKz: number;
  energyCost: number;
  skillKey: keyof PlayerSkills;
  gainLevels: number;
  description: string;
}

export type SecurityLevel = 'segura' | 'moderada' | 'risco';

export interface SecurityZoneDef {
  id: string;
  region: RegionId;
  name: string;
  level: SecurityLevel;
  x: number;
  z: number;
  radius: number;
  hasPolicePatrol: boolean;
  streetLightCoverage: number; // 0..1
}

export interface RestrictedVendZone {
  id: string;
  region: RegionId;
  label: string;
  kind: 'loja' | 'esquadra' | 'publico';
  x: number;
  z: number;
  radius: number;
}

export interface CollectiblePoint {
  id: string;
  region: RegionId;
  itemId: string;
  name: string;
  rarity: ItemRarity;
  valueKz: number;
  x: number;
  z: number;
  description: string;
}

export interface CrimeIncident {
  id: string;
  region: RegionId;
  attackerName: string;
  stolenKz: number;
  stolenItemName?: string;
  timestamp: number;
  recovered: boolean;
}

export interface GameState {
  characterName: string;
  appearance: CharacterAppearance;
  region: RegionId;
  moneyKz: number;
  level: number;
  xp: number;
  communityRep: number;
  criminalRep: number;
  needs: PlayerNeeds;
  inventory: InventoryItem[];
  objectives: ObjectiveItem[];
  dailyTasks: DailyTaskItem[];
  skills: PlayerSkills;
  housingLevel: number;
  friendships: Record<string, number>;
  romance: Record<string, number>;
  datingPartnerIds: string[];
  timeOfDayMinutes: number; // 0 .. 1439
  dayCount: number;
  playerPos: { x: number; z: number; rotY: number };
  visitedRegions: RegionId[];
  collectedIds: string[];
  lastRobberyTimeMs: number;
  pendingRecoveryIncident: CrimeIncident | null;
}

export type CameraMode = 'third_person' | 'sims_topdown';

export type InteriorId =
  | 'house'
  | 'police'
  | 'school'
  | 'restaurant'
  | 'hospital'
  | 'market'
  | 'studio'
  | 'civic';

export interface ActiveInteriorContext {
  id: InteriorId;
  label: string;
  returnRegion: RegionId;
  returnX: number;
  returnZ: number;
  returnRotY: number;
}

export type InteractableType =
  | 'market'
  | 'caop_market'
  | 'restaurant'
  | 'workshop'
  | 'school'
  | 'housing'
  | 'farm'
  | 'bus_stop'
  | 'police'
  | 'hospital'
  | 'festival'
  | 'election'
  | 'auction'
  | 'beach'
  | 'stage'
  | 'bench'
  | 'collectible'
  | 'enter_building'
  | 'exit_building'
  | 'interior_bed'
  | 'interior_stove'
  | 'interior_bath'
  | 'interior_desk'
  | 'interior_studio'
  | 'interior_medical_bed'
  | 'npc';

export interface InteractablePoint {
  id: string;
  region: RegionId;
  type: InteractableType;
  title: string;
  subtitle: string;
  x: number;
  z: number;
  radius: number;
  npcId?: string;
  collectibleId?: string;
  interiorId?: InteriorId;
  seatX?: number;
  seatZ?: number;
  seatRotY?: number;
  caopSector?: 'caop_a' | 'caop_b' | 'caop_c';
}

export type NPCRoleKind = 'civilian' | 'police' | 'criminal' | 'zungueira';

export interface NPCDefinition {
  id: string;
  region: RegionId;
  name: string;
  role: string;
  roleKind?: NPCRoleKind;
  heldProp?: CharacterHeldProp;
  lurksAtCorner?: boolean;
  routineLabel: string;
  appearance: CharacterAppearance;
  homeX: number;
  homeZ: number;
  waypoints: Array<{ x: number; z: number }>;
  dialogues: string[];
  romanceEligible?: boolean;
  romanceBio?: string;
}

export interface AABBCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RemotePlayer {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  y: number;
  z: number;
  rotY: number;
  isDriving: boolean;
  level?: number;
  emote?: CharacterEmote;
  appearance: CharacterAppearance;
  lastSeen: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  region: string;
  text: string;
  timestamp: number;
}

export interface NearbyContext {
  interactable?: InteractablePoint;
  vehicleId?: string;
  vehicleLabel?: string;
  securityZone?: {
    name: string;
    level: SecurityLevel;
    riskScore: number;
  };
  stageZone?: {
    title: string;
    distance: number;
    inZone: boolean;
  };
  nearPolicePatrol?: boolean;
  zungueiraId?: string;
  zungueiraConfiscated?: boolean;
  nearSeat?: {
    id: string;
    title: string;
  };
}

export interface CriminalEncounter {
  npcId: string;
  npcName: string;
  zoneName: string;
  demandKz: number;
  canCallPolice: boolean;
}

export type MusicEventStatus = 'ao_vivo' | 'agendado' | 'encerrado';

export interface CityEventSummary {
  id: string;
  title: string;
  category: 'festival' | 'desporto' | 'cultura' | 'empreendedorismo' | 'musica';
  region: RegionId;
  locationName: string;
  scheduleLabel: string;
  dateLabel?: string;
  artist?: string;
  trackTitle?: string;
  status?: MusicEventStatus;
  description: string;
  rewardKz: number;
  rewardXp: number;
  participants: Array<{ id: string; name: string }>;
}

export type StageGrooveStyle = 'boom_bap' | 'kizomba' | 'kuduro' | 'semba' | 'trap_nocturno';

export interface StageTrackDef {
  id: string;
  artist: string;
  title: string;
  bpm: number;
  grooveStyle?: StageGrooveStyle;
  sourceMode: 'authorized_audio' | 'instrumental_preview';
  authorizedAudioUrl?: string;
  officialChannelUrl: string;
  youtubeVideoId?: string;
  videoEmbedUrl?: string;
  thumbnailUrl?: string;
  note: string;
}

export interface RadioFrequencyDef {
  id: string;
  frequencyMhz: string;
  stationName: string;
  culturalTag: string;
  programLabel: string;
  hijackNote: string;
  accentColor: string;
  track: StageTrackDef;
}

export interface P2PTradeOffer {
  id: string;
  sellerId: string;
  sellerName: string;
  region: RegionId;
  itemId: string;
  itemName: string;
  rarity: ItemRarity;
  priceKz: number;
  sellerNearPatrol: boolean;
  createdAtMs: number;
}

export interface P2PTradeSettlement {
  offerId: string;
  role: 'seller' | 'buyer';
  itemId: string;
  itemName: string;
  rarity: ItemRarity;
  priceKz: number;
  caughtByPatrol: boolean;
  fineKz: number;
  counterpartyName: string;
}

export interface ElectionCandidate {
  id: string;
  playerId: string;
  name: string;
  roleTitle: string;
  proposal: string;
  votes: number;
}

export interface ElectionSnapshot {
  cycleNumber: number;
  title: string;
  endsAtMs: number;
  status: 'campanha' | 'apurado';
  winnerName: string | null;
  candidates: ElectionCandidate[];
  votedPlayerIds: string[];
}

export interface AuctionBid {
  bidderId: string;
  bidderName: string;
  amountKz: number;
  timestamp: number;
}

export interface AuctionLot {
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
  bids: AuctionBid[];
}

export interface MultiplayerWorldEventsState {
  events: CityEventSummary[];
  election: ElectionSnapshot;
  auctions: AuctionLot[];
  p2pOffers: P2PTradeOffer[];
  serverTimeMs: number;
}
