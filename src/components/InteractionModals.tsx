import { useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Cloud,
  Compass,
  Gift,
  GraduationCap,
  Hammer,
  Heart,
  HeartPulse,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { PublicResidentSummary } from '../db/cloudSave';
import {
  ANGOLA_PROVINCES_ROADMAP,
  CAOP_GOODS,
  COURSES,
  HOSPITAL_SERVICES,
  HOUSING_LEVELS,
  JOBS,
  MARKET_CATALOG,
  NPCS,
  REGION_META,
  ZUNGUEIRA_CATALOG,
} from '../game/constants';
import {
  formatKwanza,
  getCityCrimeMultiplier,
  getRomanceTierLabel,
  getTimeCrimeMultiplier,
} from '../game/simulation';
import type {
  CatalogItem,
  ChatMessage,
  GameState,
  ItemRarity,
  P2PTradeOffer,
  RegionId,
  RemotePlayer,
} from '../game/types';
import type { ActiveModalType } from './GameHUD';

interface InteractionModalsProps {
  modal: ActiveModalType;
  gameState: GameState;
  playerId: string;
  focusedNpcId: string | null;
  wsConnected: boolean;
  peers: RemotePlayer[];
  chatMessages: ChatMessage[];
  p2pOffers: P2PTradeOffer[];
  nearPolicePatrol: boolean;
  caopSector: 'caop_a' | 'caop_b' | 'caop_c';
  zungueiraState?: { npcId: string; confiscated: boolean } | null;
  cloudUser?: { uid: string; displayName: string | null } | null;
  publicResidents: PublicResidentSummary[];
  onClose: () => void;
  onWork: (jobId: string) => void;
  onStudy: (courseId: string) => void;
  onBuy: (item: CatalogItem, consumeNow: boolean) => void;
  onBuyCaopGood: (good: CatalogItem) => void;
  onSellCaopGood: (itemId: string, sector: 'caop_a' | 'caop_b' | 'caop_c') => void;
  onBuyZungueira: (item: CatalogItem, zungueiraName: string, confiscated: boolean, consumeNow: boolean) => void;
  onUseItem: (itemId: string) => void;
  onSellCollectible: (itemId: string) => void;
  onOfferP2P: (itemId: string, itemName: string, rarity: ItemRarity, priceKz: number) => void;
  onCancelP2P: (offerId: string) => void;
  onBuyP2P: (offerId: string) => void;
  onReportPolice: () => void;
  onVisitHospital: (serviceId: string) => void;
  onRest: () => void;
  onUpgradeHouse: () => void;
  onTalkNpc: (npcId: string, npcName: string) => void;
  onRomanceAction: (npcId: string, npcName: string, kind: 'flirt' | 'date' | 'gift') => void;
  onTravel: (region: RegionId) => void;
  onSendChat: (text: string) => void;
}

export function InteractionModals({
  modal,
  gameState,
  playerId,
  focusedNpcId,
  wsConnected,
  peers,
  chatMessages,
  p2pOffers,
  nearPolicePatrol,
  caopSector,
  zungueiraState,
  cloudUser,
  publicResidents,
  onClose,
  onWork,
  onStudy,
  onBuy,
  onBuyCaopGood,
  onSellCaopGood,
  onBuyZungueira,
  onUseItem,
  onSellCollectible,
  onOfferP2P,
  onCancelP2P,
  onBuyP2P,
  onReportPolice,
  onVisitHospital,
  onRest,
  onUpgradeHouse,
  onTalkNpc,
  onRomanceAction,
  onTravel,
  onSendChat,
}: InteractionModalsProps) {
  const [chatInput, setChatInput] = useState('');
  const [npcDialogueIndex, setNpcDialogueIndex] = useState<Record<string, number>>({});
  const [p2pPrices, setP2pPrices] = useState<Record<string, string>>({});

  if (!modal || modal === 'codex' || modal === 'events' || modal === 'phone') return null;

  const regionJobs = JOBS.filter((j) => j.region === gameState.region);
  const regionNpcs = NPCS.filter((n) => n.region === gameState.region && n.roleKind !== 'criminal');
  const currentHouse = HOUSING_LEVELS.find((h) => h.level === gameState.housingLevel) ?? HOUSING_LEVELS[0];
  const nextHouse = HOUSING_LEVELS.find((h) => h.level === gameState.housingLevel + 1);
  const regionLabel = REGION_META[gameState.region].name;

  return (
    <div
      className="fixed inset-0 z-30 bg-[#101218]/86 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[84vh] bg-[#17191F] border border-[#F4C430]/40 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E8E5DC]/12 bg-[#252B36]">
          <div className="flex items-center gap-2.5 min-w-0">
            {modal === 'work' && <Briefcase className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'study' && <GraduationCap className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'build' && <Hammer className="w-5 h-5 text-[#39A879] shrink-0" />}
            {modal === 'social' && <Users className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'travel' && <Compass className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'shop' && <ShoppingBag className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'caop_market' && <ShoppingBag className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'zungueira' && <ShoppingBag className="w-5 h-5 text-[#F4C430] shrink-0" />}
            {modal === 'inventory' && <ShoppingBag className="w-5 h-5 text-[#39A879] shrink-0" />}
            {modal === 'police' && <ShieldCheck className="w-5 h-5 text-[#4AAEE8] shrink-0" />}
            {modal === 'hospital' && <HeartPulse className="w-5 h-5 text-[#E05A47] shrink-0" />}
            {modal === 'chat' && <MessageCircle className="w-5 h-5 text-[#F4C430] shrink-0" />}
            <h2 className="font-display text-base sm:text-lg font-bold text-[#E8E5DC] leading-snug">
              {modal === 'work' && `Carreiras & Trabalho · ${REGION_META[gameState.region].shortLabel}`}
              {modal === 'study' && 'Centro de Formação & Competências'}
              {modal === 'build' && 'Habitação & Construção'}
              {modal === 'social' && `Comunidade, Amizade & Namoro · ${regionLabel}`}
              {modal === 'travel' && 'Explorar Angola · Viagem Regional'}
              {modal === 'shop' && 'Mercado & Sabores de Angola'}
              {modal === 'caop_market' &&
                `Comércio da CAOP · ${
                  caopSector === 'caop_c'
                    ? 'CAOP C (Mercado Paralelo +32%)'
                    : caopSector === 'caop_b'
                    ? 'CAOP B (Esplanada +14%)'
                    : 'CAOP A (Bancas Comerciais)'
                }`}
              {modal === 'zungueira' && 'Zungueira na Rua · Comida & Bebidas'}
              {modal === 'inventory' && 'A Tua Mochila & Coleccionáveis'}
              {modal === 'police' && 'Esquadra Comunitária & Segurança'}
              {modal === 'hospital' && 'Hospital Municipal & Cuidados Clínicos'}
              {modal === 'chat' && 'Multiplayer Online · Presença & Chat'}
            </h2>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-num text-sm font-bold text-[#F4C430] whitespace-nowrap shrink-0">
              {formatKwanza(gameState.moneyKz)}
            </span>
            <button
              type="button"
              aria-label="Fechar janela"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#17191F] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto yb-scroll space-y-3">
          {modal === 'work' && (
            <>
              <p className="text-xs text-[#E8E5DC]/75">
                Realiza turnos de trabalho para ganhar Kwanzas (Kz). Formação técnica aumenta o teu salário por turno.
              </p>
              {regionJobs.map((job) => {
                const skillLv = gameState.skills[job.skillKey];
                const locked = skillLv < job.requiredSkillLevel;
                return (
                  <div
                    key={job.id}
                    className="p-4 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-display font-bold text-base text-[#E8E5DC]">{job.title}</div>
                      <div className="text-xs text-[#F4C430] font-medium">{job.locationName}</div>
                      <p className="text-xs text-[#E8E5DC]/75 mt-1">{job.description}</p>
                      <div className="text-[11px] text-[#E8E5DC]/65 mt-1.5">
                        Custo: -{job.energyCost} Energia · -{job.hungerCost} Fome · -{job.thirstCost} Sede
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => onWork(job.id)}
                      className={`px-4 py-2.5 rounded-xl font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                        locked
                          ? 'bg-[#17191F] text-[#E8E5DC]/40 border border-[#E8E5DC]/10 cursor-not-allowed'
                          : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                      }`}
                    >
                      {locked ? `Requer ${job.skillKey} Nv.${job.requiredSkillLevel}` : `Trabalhar (+${formatKwanza(job.payKz)})`}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {modal === 'study' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                {Object.entries(gameState.skills).map(([k, v]) => (
                  <div key={k} className="p-2.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/10 text-center">
                    <div className="text-[11px] uppercase text-[#E8E5DC]/70">{k}</div>
                    <div className="font-mono-num text-base font-bold text-[#F4C430]">Nv. {v}</div>
                  </div>
                ))}
              </div>
              {COURSES.map((course) => (
                <div
                  key={course.id}
                  className="p-4 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-display font-bold text-sm text-[#E8E5DC]">{course.title}</div>
                    <p className="text-xs text-[#E8E5DC]/75 mt-1">{course.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStudy(course.id)}
                    className="px-4 py-2.5 rounded-xl bg-[#39A879] text-[#17191F] font-bold text-xs whitespace-nowrap shrink-0 hover:bg-[#44bb89] cursor-pointer"
                  >
                    Estudar ({formatKwanza(course.feeKz)})
                  </button>
                </div>
              ))}
            </>
          )}

          {modal === 'shop' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MARKET_CATALOG.map((item) => (
                <div key={item.id} className="p-3.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#E8E5DC]">{item.name}</span>
                      <span className="font-mono-num text-xs font-bold text-[#F4C430] shrink-0">
                        {formatKwanza(item.priceKz)}
                      </span>
                    </div>
                    <p className="text-xs text-[#E8E5DC]/75 mt-1">{item.description}</p>
                    <div className="text-[11px] text-[#39A879] mt-1.5">
                      {[
                        item.hungerRestore ? `+${item.hungerRestore} Fome` : '',
                        item.thirstRestore ? `+${item.thirstRestore} Sede` : '',
                        item.energyRestore ? `+${item.energyRestore} Energia` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onBuy(item, true)}
                      className="px-3 py-2 rounded-lg bg-[#F4C430] text-[#17191F] font-bold text-xs hover:bg-[#f7d054] cursor-pointer"
                    >
                      Consumir Já
                    </button>
                    <button
                      type="button"
                      onClick={() => onBuy(item, false)}
                      className="px-3 py-2 rounded-lg bg-[#17191F] text-[#E8E5DC] border border-[#E8E5DC]/20 font-semibold text-xs hover:border-[#F4C430] cursor-pointer"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {modal === 'caop_market' && (() => {
            const sectorMult = caopSector === 'caop_c' ? 1.32 : caopSector === 'caop_b' ? 1.14 : 1.0;
            const sellables = gameState.inventory.filter(
              (it) => (it.category === 'merchandise' || it.category === 'collectible') && it.quantity > 0
            );
            const sectorLabel =
              caopSector === 'caop_c' ? 'CAOP C' : caopSector === 'caop_b' ? 'CAOP B' : 'CAOP A';

            return (
              <div className="space-y-4">
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    nearPolicePatrol
                      ? 'bg-[#2A181B] border-[#E05A47]/65 text-[#F6B8AE]'
                      : 'bg-[#252B36] border-[#F4C430]/40 text-[#E8E5DC]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      {nearPolicePatrol ? (
                        <>
                          <AlertTriangle className="w-4 h-4 text-[#E05A47]" />
                          Patrulha policial por perto na {sectorLabel} — vender artigos sem selo arrisca SER PEGO!
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4 text-[#F4C430]" />
                          Banca de Negócios da {sectorLabel} (Multiplicador de Revenda {sectorMult.toFixed(2)}×)
                        </>
                      )}
                    </div>
                    <p className="text-[11px] text-[#E8E5DC]/75">
                      Compra artigos aqui ou na CAOP A e revende na CAOP B (+14%) ou CAOP C (+32%). Artigos sem selo dão maior lucro, mas se a polícia apanhar confisca o artigo e aplica multa!
                    </p>
                  </div>
                </div>

                {/* Vender Artigos da Mochila */}
                <div className="space-y-2">
                  <h3 className="font-display font-bold text-sm text-[#5CE0A8]">
                    Vender Artigos da Tua Mochila ({sellables.length})
                  </h3>
                  {sellables.length === 0 ? (
                    <div className="p-3 rounded-xl bg-[#252B36]/75 text-xs text-[#E8E5DC]/65">
                      Ainda não tens mercadorias ou achados na mochila. Compra abaixo para começar a lucrar na CAOP!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {sellables.map((it) => {
                        const commerceBonus = 1 + (gameState.skills.comercio - 1) * 0.1;
                        const estKz = Math.round(
                          (it.resaleKz ?? Math.round(it.priceKz * 1.25)) * sectorMult * commerceBonus
                        );
                        return (
                          <div
                            key={it.id}
                            className="p-3 rounded-xl bg-[#252B36] border border-[#E8E5DC]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-display font-bold text-sm text-[#E8E5DC]">
                                  {it.name} <span className="text-[#F4C430] font-mono-num">×{it.quantity}</span>
                                </span>
                                {it.isRisky && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#E05A47]/20 border border-[#E05A47]/50 text-[10px] font-bold text-[#F6B8AE]">
                                    Sem Selo · Risco de ser pego
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#5CE0A8] mt-0.5">
                                Estimativa de venda na {sectorLabel}: {formatKwanza(estKz)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSellCaopGood(it.id, caopSector)}
                              className="px-3.5 py-2 rounded-xl bg-[#39A879] text-[#17191F] font-bold text-xs shrink-0 hover:bg-[#44bb89] cursor-pointer"
                            >
                              Vender ({formatKwanza(estKz)})
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Comprar Artigos CAOP */}
                <div className="space-y-2">
                  <h3 className="font-display font-bold text-sm text-[#F4C430]">
                    Comprar Artigos & Stock da CAOP
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {CAOP_GOODS.map((good) => (
                      <div
                        key={good.id}
                        className={`p-3.5 rounded-xl bg-[#252B36] border flex flex-col justify-between gap-2.5 ${
                          good.isRisky ? 'border-[#E05A47]/45' : 'border-[#E8E5DC]/12'
                        }`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-display font-bold text-sm text-[#E8E5DC]">{good.name}</span>
                            <span className="font-mono-num text-xs font-bold text-[#F4C430] shrink-0">
                              {formatKwanza(good.priceKz)}
                            </span>
                          </div>
                          <p className="text-xs text-[#E8E5DC]/75 mt-1">{good.description}</p>
                          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                            <span className="text-[#5CE0A8] font-semibold">
                              Revenda base: {formatKwanza(good.resaleKz ?? good.priceKz)}
                            </span>
                            {good.isRisky && (
                              <span className="text-[#F6B8AE] font-bold">· Risco Policial</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onBuyCaopGood(good)}
                          className="w-full px-3 py-2 rounded-lg bg-[#F4C430] text-[#17191F] font-bold text-xs hover:bg-[#f7d054] cursor-pointer"
                        >
                          Comprar Artigo ({formatKwanza(good.priceKz)})
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {modal === 'zungueira' && (() => {
            const vendorNpc =
              NPCS.find((n) => n.id === (zungueiraState?.npcId ?? focusedNpcId)) ??
              NPCS.find((n) => n.region === gameState.region && n.roleKind === 'zungueira') ??
              NPCS.find((n) => n.roleKind === 'zungueira')!;
            const isConfiscated = Boolean(zungueiraState?.confiscated);
            const dIdx = npcDialogueIndex[vendorNpc.id] ?? 0;

            return (
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-[#252B36] border border-[#F4C430]/35 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display font-bold text-base text-[#E8E5DC]">{vendorNpc.name}</div>
                      <div className="text-xs text-[#F4C430]">{vendorNpc.role}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        isConfiscated
                          ? 'bg-[#2A181B] border-[#E05A47]/65 text-[#F6B8AE]'
                          : 'bg-[#182620] border-[#39A879]/55 text-[#5CE0A8]'
                      }`}
                    >
                      {isConfiscated ? 'Mercadoria Confiscada pela Polícia' : 'Bacia Fresca · Em Venda'}
                    </span>
                  </div>
                  <blockquote className="p-2.5 rounded-lg bg-[#17191F] text-xs text-[#E8E5DC]/90 italic">
                    “{vendorNpc.dialogues[dIdx]}”
                  </blockquote>
                  <div className="text-[11px] text-[#E8E5DC]/70">
                    Atenção: zungueiras que vendem junto a mercados, restaurantes, escolas, hospitais, esquadras ou praças levam corrida da polícia!
                  </div>
                </div>

                {isConfiscated && (
                  <div className="p-3.5 rounded-xl bg-[#2A181B] border border-[#E05A47]/60 text-xs text-[#F6B8AE]">
                    A fiscalização policial alcançou {vendorNpc.name} numa zona proibida e confiscou a bacia temporariamente. Aguarda alguns segundos para ela reabastecer!
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ZUNGUEIRA_CATALOG.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3.5 rounded-xl bg-[#252B36] border flex flex-col justify-between gap-3 ${
                        isConfiscated ? 'border-[#E05A47]/25 opacity-75' : 'border-[#E8E5DC]/12'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display font-bold text-sm text-[#E8E5DC]">{item.name}</span>
                          <span className="font-mono-num text-xs font-bold text-[#F4C430] shrink-0">
                            {formatKwanza(item.priceKz)}
                          </span>
                        </div>
                        <p className="text-xs text-[#E8E5DC]/75 mt-1">{item.description}</p>
                        <div className="text-[11px] text-[#39A879] mt-1.5">
                          {[
                            item.hungerRestore ? `+${item.hungerRestore} Fome` : '',
                            item.thirstRestore ? `+${item.thirstRestore} Sede` : '',
                            item.energyRestore ? `+${item.energyRestore} Energia` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onBuyZungueira(item, vendorNpc.name, isConfiscated, true)}
                          className={`px-3 py-2 rounded-lg font-bold text-xs cursor-pointer ${
                            isConfiscated
                              ? 'bg-[#2A1D20] text-[#F6B8AE] border border-[#E05A47]/40'
                              : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                          }`}
                        >
                          Consumir Já
                        </button>
                        <button
                          type="button"
                          onClick={() => onBuyZungueira(item, vendorNpc.name, isConfiscated, false)}
                          className="px-3 py-2 rounded-lg bg-[#17191F] text-[#E8E5DC] border border-[#E8E5DC]/20 font-semibold text-xs hover:border-[#F4C430] cursor-pointer"
                        >
                          Guardar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {modal === 'inventory' && (
            <div className="space-y-4">
              {gameState.inventory.length === 0 ? (
                <div className="p-5 text-center text-sm text-[#E8E5DC]/70 bg-[#252B36] rounded-xl">
                  A tua mochila está vazia. Visita o Mercado ou explora becos, obras e ruas para encontrar objectos.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {gameState.inventory.map((item) => {
                    const priceValue = p2pPrices[item.id] ?? String(item.priceKz);
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-sm text-[#E8E5DC]">
                              {item.name} <span className="font-mono-num text-[#F4C430]">×{item.quantity}</span>
                            </span>
                            {item.rarity && (
                              <span className="px-1.5 py-0.5 rounded bg-[#17191F] text-[10px] font-bold uppercase text-[#4AAEE8]">
                                {item.rarity}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#39A879]">
                            {item.category === 'collectible'
                              ? `Valor base: ${formatKwanza(item.priceKz)}`
                              : item.category === 'merchandise'
                              ? `Revenda base: ${formatKwanza(item.resaleKz ?? item.priceKz)} · Vende nas bancas da CAOP A/B/C`
                              : [
                                  item.hungerRestore ? `+${item.hungerRestore} Fome` : '',
                                  item.thirstRestore ? `+${item.thirstRestore} Sede` : '',
                                  item.energyRestore ? `+${item.energyRestore} Energia` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                          </div>
                        </div>
                        {item.category === 'collectible' ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSellCollectible(item.id)}
                              className="px-3 py-2 rounded-lg bg-[#F4C430] text-[#17191F] font-bold text-xs hover:bg-[#f7d054] cursor-pointer"
                            >
                              Vender ({formatKwanza(item.priceKz)})
                            </button>
                            <div className="flex items-center gap-1 bg-[#17191F] p-1 rounded-lg border border-[#E8E5DC]/15">
                              <label htmlFor={`p2p-price-${item.id}`} className="sr-only">
                                Preço P2P em Kwanzas para {item.name}
                              </label>
                              <input
                                id={`p2p-price-${item.id}`}
                                type="number"
                                min={500}
                                max={500000}
                                step={500}
                                value={priceValue}
                                onChange={(e) =>
                                  setP2pPrices((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                className="w-20 px-2 py-1 rounded bg-[#252B36] text-xs font-mono-num text-[#E8E5DC] focus:outline-none"
                              />
                              <button
                                type="button"
                                disabled={!wsConnected}
                                onClick={() => {
                                  const parsed = Math.round(Number(priceValue) || item.priceKz);
                                  onOfferP2P(item.id, item.name, item.rarity ?? 'comum', parsed);
                                }}
                                className={`px-2.5 py-1.5 rounded font-bold text-[11px] cursor-pointer ${
                                  wsConnected
                                    ? 'bg-[#39A879] text-[#17191F] hover:bg-[#44bb89]'
                                    : 'bg-[#252B36] text-[#E8E5DC]/40 cursor-not-allowed'
                                }`}
                              >
                                Oferecer P2P
                              </button>
                            </div>
                          </div>
                        ) : item.category === 'merchandise' ? (
                          <span className="px-3 py-1.5 rounded-lg bg-[#17191F] border border-[#F4C430]/35 text-[11px] font-bold text-[#F4C430] shrink-0">
                            Revenda na CAOP
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onUseItem(item.id)}
                            className="px-4 py-2 rounded-lg bg-[#39A879] text-[#17191F] font-bold text-xs hover:bg-[#44bb89] cursor-pointer"
                          >
                            Usar
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* P2P Found-Item Market */}
              <div className="p-4 rounded-xl bg-[#1D222C] border border-[#F4C430]/30 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#F4C430]">
                    Comércio P2P · Itens Achados (Multiplayer)
                  </h3>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                      nearPolicePatrol
                        ? 'bg-[#E05A47]/20 text-[#F6B8AE] border border-[#E05A47]/50'
                        : 'bg-[#39A879]/20 text-[#5CE0A8]'
                    }`}
                  >
                    {nearPolicePatrol
                      ? 'Alerta: Patrulha perto (risco de multa e confisco!)'
                      : 'Área sem patrulha policial próxima'}
                  </span>
                </div>
                <p className="text-[11px] text-[#E8E5DC]/75">
                  Negociar objectos encontrados perto de uma patrulha policial faz com que vendedor e comprador paguem multa e percam o item e reputação comunitária.
                </p>

                {p2pOffers.length === 0 ? (
                  <div className="p-3 rounded-lg bg-[#17191F]/70 text-xs text-[#E8E5DC]/60 text-center">
                    Nenhuma oferta P2P activa no momento. Oferece um item encontrado acima para outros jogadores comprarem!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {p2pOffers.map((offer) => {
                      const isMine = offer.sellerId === playerId;
                      const canAfford = gameState.moneyKz >= offer.priceKz;
                      return (
                        <div
                          key={offer.id}
                          className="p-3 rounded-lg bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-[#E8E5DC]">
                              {offer.itemName}{' '}
                              <span className="text-[#F4C430] font-mono-num">
                                · {formatKwanza(offer.priceKz)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#E8E5DC]/70">
                              Vendedor: {offer.sellerName} ({REGION_META[offer.region]?.shortLabel ?? offer.region})
                              {offer.sellerNearPatrol ? ' · ⚠ Vendedor junto à patrulha' : ''}
                            </div>
                          </div>
                          {isMine ? (
                            <button
                              type="button"
                              onClick={() => onCancelP2P(offer.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#17191F] text-[#E05A47] border border-[#E05A47]/45 text-xs font-bold cursor-pointer"
                            >
                              Retirar Oferta
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!wsConnected || !canAfford}
                              onClick={() => onBuyP2P(offer.id)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                wsConnected && canAfford
                                  ? 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                                  : 'bg-[#17191F] text-[#E8E5DC]/40 cursor-not-allowed'
                              }`}
                            >
                              {canAfford ? `Comprar (${formatKwanza(offer.priceKz)})` : 'Saldo Insuficiente'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {modal === 'hospital' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#252B36] border border-[#E05A47]/45 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#E05A47]">
                    Estado Clínico Actual
                  </div>
                  <div className="text-xs text-[#E8E5DC]/80 mt-1">
                    Saúde <strong className="text-[#E05A47]">{Math.round(gameState.needs.health)}%</strong> · Energia{' '}
                    <strong className="text-[#39A879]">{Math.round(gameState.needs.energy)}%</strong> · Higiene{' '}
                    <strong className="text-[#4AAEE8]">{Math.round(gameState.needs.hygiene)}%</strong>
                  </div>
                </div>
              </div>

              {HOSPITAL_SERVICES.map((srv) => {
                const canAfford = gameState.moneyKz >= srv.costKz;
                return (
                  <div
                    key={srv.id}
                    className="p-4 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-display font-bold text-base text-[#E8E5DC]">{srv.title}</div>
                      <p className="text-xs text-[#E8E5DC]/75 mt-1">{srv.description}</p>
                      <div className="text-[11px] text-[#5CE0A8] mt-1">
                        +{srv.healthRestore} Saúde · +{srv.energyRestore} Energia · +{srv.hygieneRestore} Higiene
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onVisitHospital(srv.id)}
                      className={`px-4 py-2.5 rounded-xl font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer ${
                        canAfford
                          ? 'bg-[#E05A47] text-white hover:bg-[#eb6b59]'
                          : 'bg-[#17191F] text-[#E8E5DC]/40 border border-[#E8E5DC]/10 cursor-not-allowed'
                      }`}
                    >
                      {canAfford ? `Realizar (${formatKwanza(srv.costKz)})` : `Falta Kz (${formatKwanza(srv.costKz)})`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {modal === 'police' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#252B36] border border-[#4AAEE8]/45">
                <div className="text-xs font-bold uppercase tracking-wider text-[#4AAEE8]">
                  Segurança Comunitária & Recuperação de Bens
                </div>
                <div className="font-display font-bold text-base text-[#E8E5DC] mt-1">
                  Reputação Comunitária: {gameState.communityRep} pts
                </div>
                <p className="text-xs text-[#E8E5DC]/75 mt-1">
                  As patrulhas protegem praças iluminadas. Denuncia aqui qualquer assalto sofrido nos becos do Cazenga para recuperar os teus Kwanzas!
                </p>
              </div>

              {gameState.pendingRecoveryIncident ? (
                <div className="p-4 rounded-xl bg-[#2A1D20] border border-[#E05A47]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#E05A47]">
                      Ocorrência Activa · {gameState.pendingRecoveryIncident.attackerName}
                    </div>
                    <div className="text-sm font-semibold text-[#E8E5DC] mt-0.5">
                      Valor subtraído: {formatKwanza(gameState.pendingRecoveryIncident.stolenKz)}
                      {gameState.pendingRecoveryIncident.stolenItemName
                        ? ` + ${gameState.pendingRecoveryIncident.stolenItemName}`
                        : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onReportPolice}
                    className="px-4 py-2.5 rounded-xl bg-[#4AAEE8] text-[#17191F] font-bold text-xs shrink-0 hover:bg-[#6ec2f2] cursor-pointer"
                  >
                    Registar Denúncia & Recuperar
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#252B36] border border-[#39A879]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-[#E8E5DC]/85">
                    Não tens assaltos pendentes de denúncia. Mantém-te atento às zonas de risco nocturno.
                  </div>
                  <button
                    type="button"
                    onClick={onReportPolice}
                    className="px-4 py-2 rounded-xl bg-[#39A879] text-[#17191F] font-bold text-xs shrink-0 cursor-pointer"
                  >
                    Colaborar com Patrulha
                  </button>
                </div>
              )}
            </div>
          )}

          {modal === 'build' && (
            <div className="space-y-3">
              <div className="p-4 rounded-xl bg-[#252B36] border border-[#39A879]/40">
                <div className="text-xs uppercase tracking-wider text-[#39A879] font-bold">
                  Propriedade Actual (Nível {currentHouse.level})
                </div>
                <div className="font-display text-lg font-bold text-[#E8E5DC] mt-0.5">{currentHouse.name}</div>
                <p className="text-xs text-[#E8E5DC]/75 mt-1">
                  Descansar em casa recupera +{currentHouse.energyBonus} Energia, +35 Higiene e avança 6 horas.
                </p>
                <button
                  type="button"
                  onClick={onRest}
                  className="mt-3 px-4 py-2.5 rounded-xl bg-[#39A879] text-[#17191F] font-bold text-xs hover:bg-[#44bb89] cursor-pointer"
                >
                  Descansar em Casa (+{currentHouse.energyBonus} Energia)
                </button>
              </div>

              {nextHouse ? (
                <div className="p-4 rounded-xl bg-[#252B36] border border-[#F4C430]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[#F4C430]">Próxima Ampliação 3D</div>
                    <div className="font-display font-bold text-base text-[#E8E5DC]">{nextHouse.name}</div>
                    <p className="text-xs text-[#E8E5DC]/75 mt-0.5">
                      Actualiza imediatamente o modelo 3D da tua casa no bairro!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onUpgradeHouse}
                    className="px-4 py-2.5 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-xs whitespace-nowrap shrink-0 hover:bg-[#f7d054] cursor-pointer"
                  >
                    Construir ({formatKwanza(nextHouse.costKz)})
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#252B36] border border-[#39A879]/40 text-xs text-[#39A879] font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  A tua vivenda contemporânea com painéis solares está concluída!
                </div>
              )}
            </div>
          )}

          {modal === 'social' && (
            <div className="space-y-3">
              {[...regionNpcs]
                .sort((a, b) => (a.id === focusedNpcId ? -1 : b.id === focusedNpcId ? 1 : 0))
                .map((npc) => {
                const isFocused = focusedNpcId === npc.id;
                const dIdx = npcDialogueIndex[npc.id] ?? 0;
                const friendship = gameState.friendships[npc.id] ?? 0;
                const romanceScore = gameState.romance[npc.id] ?? 0;
                const isPartner = gameState.datingPartnerIds.includes(npc.id);
                return (
                  <div
                    key={npc.id}
                    className={`p-4 rounded-xl bg-[#252B36] border ${
                      isFocused ? 'border-[#F4C430]' : isPartner ? 'border-[#E05A47]/65' : 'border-[#E8E5DC]/12'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-bold text-base text-[#E8E5DC]">{npc.name}</span>
                          {npc.romanceEligible && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E05A47]/20 border border-[#E05A47]/50 text-[10px] font-bold text-[#F6B8AE]">
                              <Heart className="w-3 h-3" />
                              {getRomanceTierLabel(romanceScore)} ({romanceScore}/100)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#F4C430]">
                          {npc.role} · Amizade {friendship}/100
                        </div>
                        <div className="text-[11px] text-[#E8E5DC]/65 mt-0.5">{npc.routineLabel}</div>
                        {npc.romanceEligible && npc.romanceBio && (
                          <div className="text-[11px] text-[#F6B8AE]/90 mt-1">{npc.romanceBio}</div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNpcDialogueIndex((prev) => ({
                            ...prev,
                            [npc.id]: ((prev[npc.id] ?? 0) + 1) % npc.dialogues.length,
                          }));
                          onTalkNpc(npc.id, npc.name);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-xs shrink-0 hover:bg-[#f7d054] cursor-pointer"
                      >
                        Conversar (+Social)
                      </button>
                    </div>
                    {npc.romanceEligible && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onRomanceAction(npc.id, npc.name, 'flirt')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#17191F] border border-[#E05A47]/55 text-[#F6B8AE] text-xs font-bold hover:border-[#F4C430] cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Paquerar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRomanceAction(npc.id, npc.name, 'date')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E05A47] text-white text-xs font-bold hover:bg-[#eb6b59] cursor-pointer"
                        >
                          <Heart className="w-3.5 h-3.5" />
                          Namorar / Encontro
                        </button>
                        <button
                          type="button"
                          onClick={() => onRomanceAction(npc.id, npc.name, 'gift')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#17191F] border border-[#F4C430]/55 text-[#F4C430] text-xs font-bold hover:bg-[#313846] cursor-pointer"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          Oferecer Flores
                        </button>
                      </div>
                    )}
                    <blockquote className="mt-2.5 p-2.5 rounded-lg bg-[#17191F] text-xs text-[#E8E5DC]/90 italic">
                      “{npc.dialogues[dIdx]}”
                    </blockquote>
                  </div>
                );
              })}

              <div className="p-4 rounded-xl bg-[#1D222C] border border-[#4AAEE8]/35 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#8CD3FA]">
                  <Cloud className="w-4 h-4" />
                  Comunidade na Nuvem · Residentes de Angola
                </div>
                {!cloudUser ? (
                  <p className="text-xs text-[#E8E5DC]/70">
                    Liga a tua conta Google no menu principal ou na pausa para guardar na nuvem e consultar o directório público de residentes.
                  </p>
                ) : publicResidents.length === 0 ? (
                  <p className="text-xs text-[#E8E5DC]/70">
                    Ainda não há perfis sincronizados na nuvem. Guarda o teu progresso no menu de Pausa para aparecer aqui!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {publicResidents.map((res) => (
                      <div
                        key={res.uid}
                        className="p-2.5 rounded-lg bg-[#252B36] border border-[#E8E5DC]/12 text-xs"
                      >
                        <div className="font-bold text-[#E8E5DC] truncate">{res.characterName}</div>
                        <div className="text-[11px] text-[#F4C430]">
                          {REGION_META[res.region]?.shortLabel ?? res.region} · Nv.{res.level}
                        </div>
                        <div className="text-[10px] text-[#E8E5DC]/65">
                          Casa Nv.{res.housingLevel} · Rep {res.communityRep}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {modal === 'travel' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['viana', 'cazenga', 'ilha', 'young_fine', 'huambo'] as RegionId[]).map((rid) => {
                  const meta = REGION_META[rid];
                  const isCurrent = gameState.region === rid;
                  const cityCrime = getCityCrimeMultiplier(rid);
                  const timeCrime = getTimeCrimeMultiplier(gameState.timeOfDayMinutes);
                  return (
                    <div
                      key={rid}
                      className={`p-4 rounded-xl bg-[#252B36] border flex flex-col justify-between gap-3 ${
                        rid === 'cazenga'
                          ? 'border-[#E05A47]/45'
                          : rid === 'ilha'
                          ? 'border-[#4AAEE8]/45'
                          : rid === 'young_fine'
                          ? 'border-[#C548E8]/55'
                          : rid === 'huambo'
                          ? 'border-[#39A879]/45'
                          : 'border-[#F4C430]/45'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#F4C430]">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-4 h-4" />
                            {meta.name}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#17191F] text-[#E8E5DC]/80">
                            {meta.kind}
                          </span>
                        </div>
                        <p className="text-xs text-[#E8E5DC]/80 mt-1.5">{meta.description}</p>
                        <div className="text-[10px] text-[#E8E5DC]/60 mt-1">
                          Índice de risco de assalto: {cityCrime}× · {timeCrime.label}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent}
                        onClick={() => onTravel(rid)}
                        className={`w-full py-2.5 rounded-xl font-bold text-xs cursor-pointer ${
                          isCurrent
                            ? 'bg-[#17191F] text-[#39A879] border border-[#39A879]/40 cursor-default'
                            : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                        }`}
                      >
                        {isCurrent ? 'Localização Actual' : `Viajar para ${meta.shortLabel}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#E8E5DC]/70 mb-2">
                  Plano de Expansão Progressiva — 21 Províncias de Angola
                </div>
                <div className="space-y-1.5">
                  {ANGOLA_PROVINCES_ROADMAP.map((prov) => (
                    <div
                      key={prov.name}
                      className="px-3 py-2 rounded-lg bg-[#252B36]/60 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#E8E5DC]">{prov.name}</span>
                        <span className="text-[#E8E5DC]/65"> — {prov.focus}</span>
                      </div>
                      <span
                        className={`shrink-0 font-semibold ${
                          prov.status === 'Jogável Agora' ? 'text-[#39A879]' : 'text-[#F4C430]/80'
                        }`}
                      >
                        {prov.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {modal === 'chat' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#252B36] text-xs">
                <span>
                  Estado do Servidor WebSocket:{' '}
                  <strong className={wsConnected ? 'text-[#39A879]' : 'text-[#F4C430]'}>
                    {wsConnected ? 'Ligado em Tempo Real' : 'A tentar reconectar...'}
                  </strong>
                </span>
                <span className="font-mono-num text-[#E8E5DC]/80">
                  {peers.length} jogador(es) ligado(s)
                </span>
              </div>

              {peers.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {peers.map((p) => (
                    <span
                      key={p.id}
                      className="px-2.5 py-1 rounded-lg bg-[#252B36] border border-[#E8E5DC]/15 text-xs text-[#E8E5DC]"
                    >
                      {p.name} ({REGION_META[p.region]?.shortLabel ?? p.region})
                    </span>
                  ))}
                </div>
              )}

              <div className="h-48 overflow-y-auto yb-scroll bg-[#121419] border border-[#E8E5DC]/12 rounded-xl p-3 space-y-2">
                {chatMessages.length === 0 ? (
                  <p className="text-xs text-[#E8E5DC]/55">
                    Nenhuma mensagem ainda. Abre outra aba no browser para testar sincronização e chat em tempo real!
                  </p>
                ) : (
                  chatMessages.map((msg) => (
                    <div key={msg.id} className="text-xs">
                      <span className="font-bold text-[#F4C430]">{msg.senderName}</span>{' '}
                      <span className="text-[#E8E5DC]/50">[{msg.region}]</span>:{' '}
                      <span className="text-[#E8E5DC]">{msg.text}</span>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  onSendChat(chatInput);
                  setChatInput('');
                }}
                className="flex gap-2"
              >
                <label htmlFor="mp-chat-input" className="sr-only">
                  Mensagem para jogadores online
                </label>
                <input
                  id="mp-chat-input"
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Escreve uma mensagem para a comunidade..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/20 text-xs text-[#E8E5DC] focus:outline-none focus:border-[#F4C430]"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-xs inline-flex items-center gap-1.5 hover:bg-[#f7d054] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Enviar
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
