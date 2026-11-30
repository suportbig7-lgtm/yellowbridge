import { useEffect, useState } from 'react';
import { CalendarDays, Gavel, MapPin, PartyPopper, Users, Vote, X } from 'lucide-react';
import { REGION_META } from '../game/constants';
import { formatKwanza } from '../game/simulation';
import type { MultiplayerWorldEventsState, RegionId } from '../game/types';

export type EventsTab = 'festival' | 'elections' | 'auctions';

interface EventsModalProps {
  open: boolean;
  initialTab?: EventsTab;
  playerId: string;
  playerBalanceKz: number;
  wsConnected: boolean;
  eventsState: MultiplayerWorldEventsState | null;
  onClose: () => void;
  onJoinEvent: (eventId: string) => void;
  onRegisterCandidate: (roleTitle: string, proposal: string) => void;
  onVoteCandidate: (candidateId: string) => void;
  onPlaceBid: (lotId: string, amountKz: number) => void;
  onTravelRegion: (region: RegionId) => void;
}

function formatCountdown(endsAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((endsAtMs - nowMs) / 1000));
  const m = Math.floor(diffSec / 60);
  const s = diffSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function EventsModal({
  open,
  initialTab = 'festival',
  playerId,
  playerBalanceKz,
  wsConnected,
  eventsState,
  onClose,
  onJoinEvent,
  onRegisterCandidate,
  onVoteCandidate,
  onPlaceBid,
  onTravelRegion,
}: EventsModalProps) {
  const [tab, setTab] = useState<EventsTab>(initialTab);
  const [roleTitle, setRoleTitle] = useState('Representante Comunitário');
  const [proposal, setProposal] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  if (!open) return null;

  const hasVoted = eventsState?.election.votedPlayerIds.includes(playerId) ?? false;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#17191F]/76 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Eventos Multiplayer, Eleições e Leilões"
    >
      <div className="w-full max-w-3xl max-h-[86vh] bg-[#17191F] border border-[#F4C430]/45 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#252B36] border-b border-[#E8E5DC]/12">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#F4C430]">
              Vida Comunitária & Eventos Multiplayer
            </h2>
            <p className="text-xs text-[#E8E5DC]/75">
              {wsConnected
                ? 'Sincronizado em tempo real com o servidor WebSocket'
                : 'A ligar ao servidor de eventos...'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-sm font-bold text-[#F4C430]">
              {formatKwanza(playerBalanceKz)}
            </span>
            <button
              type="button"
              aria-label="Fechar janela de eventos"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#17191F] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tab Strip */}
        <div className="flex flex-wrap gap-2 px-5 py-3 bg-[#1C2029] border-b border-[#E8E5DC]/10">
          <button
            type="button"
            onClick={() => setTab('festival')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'festival'
                ? 'bg-[#F4C430] text-[#17191F]'
                : 'bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430]'
            }`}
          >
            <PartyPopper className="w-4 h-4" />
            Festa & Eventos
          </button>
          <button
            type="button"
            onClick={() => setTab('elections')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'elections'
                ? 'bg-[#F4C430] text-[#17191F]'
                : 'bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430]'
            }`}
          >
            <Vote className="w-4 h-4" />
            Eleições Municipais
          </button>
          <button
            type="button"
            onClick={() => setTab('auctions')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'auctions'
                ? 'bg-[#F4C430] text-[#17191F]'
                : 'bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430]'
            }`}
          >
            <Gavel className="w-4 h-4" />
            Leilões Públicos
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto yb-scroll space-y-4">
          {!eventsState ? (
            <div className="p-6 rounded-xl bg-[#252B36] text-center text-sm text-[#E8E5DC]/75">
              A carregar calendário de eventos, eleições e lotes de leilão do servidor...
            </div>
          ) : (
            <>
              {tab === 'festival' && (
                <div className="space-y-3">
                  {eventsState.events.map((evt) => {
                    const joined = evt.participants.some((p) => p.id === playerId);
                    const isMusic = evt.category === 'musica';
                    return (
                      <div
                        key={evt.id}
                        className={`p-4 rounded-xl bg-[#252B36] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isMusic ? 'border-[#C548E8]/45' : 'border-[#E8E5DC]/12'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-base text-[#E8E5DC]">
                              {evt.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded bg-[#17191F] text-[10px] font-bold uppercase ${
                                isMusic ? 'text-[#C548E8]' : 'text-[#F4C430]'
                              }`}
                            >
                              {evt.category}
                            </span>
                            {evt.status && (
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  evt.status === 'ao_vivo'
                                    ? 'bg-[#39A879]/25 text-[#5CE0A8] border border-[#39A879]/50'
                                    : evt.status === 'agendado'
                                    ? 'bg-[#F4C430]/20 text-[#F4C430]'
                                    : 'bg-[#17191F] text-[#E8E5DC]/50'
                                }`}
                              >
                                {evt.status === 'ao_vivo'
                                  ? 'Ao Vivo'
                                  : evt.status === 'agendado'
                                  ? 'Agendado'
                                  : 'Encerrado'}
                              </span>
                            )}
                          </div>
                          {evt.artist && (
                            <div className="text-xs font-semibold text-[#F4C430]">
                              Artista: {evt.artist}
                              {evt.trackTitle ? ` · Faixa: ${evt.trackTitle}` : ''}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-3 text-xs text-[#F4C430]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5" />
                              {evt.locationName}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#39A879]">
                              <CalendarDays className="w-3.5 h-3.5" />
                              {evt.dateLabel ? `${evt.dateLabel} · ${evt.scheduleLabel}` : evt.scheduleLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#E8E5DC]/80">{evt.description}</p>
                          <div className="text-[11px] text-[#E8E5DC]/65 flex items-center gap-2 pt-0.5">
                            <Users className="w-3.5 h-3.5 text-[#39A879]" />
                            <span>
                              {evt.participants.length} inscrito(s)
                              {evt.participants.length > 0
                                ? `: ${evt.participants.map((p) => p.name).slice(0, 4).join(', ')}`
                                : ''}
                            </span>
                          </div>
                        </div>

                        <div className="flex sm:flex-col gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={joined}
                            onClick={() => onJoinEvent(evt.id)}
                            className={`px-4 py-2 rounded-xl font-bold text-xs whitespace-nowrap cursor-pointer ${
                              joined
                                ? 'bg-[#17191F] text-[#39A879] border border-[#39A879]/40 cursor-default'
                                : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                            }`}
                          >
                            {joined ? 'Inscrito ✓' : `Participar (+${formatKwanza(evt.rewardKz)})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onTravelRegion(evt.region);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#17191F] text-[#E8E5DC] border border-[#E8E5DC]/20 text-[11px] font-semibold hover:border-[#F4C430] cursor-pointer"
                          >
                            Ir para {REGION_META[evt.region].shortLabel}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {tab === 'elections' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#252B36] border border-[#F4C430]/35 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider font-bold text-[#F4C430]">
                        Ciclo #{eventsState.election.cycleNumber} · {eventsState.election.status === 'campanha' ? 'Campanha & Votação Aberta' : 'Resultados Apurados'}
                      </div>
                      <h3 className="font-display font-bold text-base text-[#E8E5DC]">
                        {eventsState.election.title}
                      </h3>
                      {eventsState.election.winnerName && (
                        <p className="text-xs text-[#39A879] font-semibold mt-0.5">
                          Vencedor actual: {eventsState.election.winnerName}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase text-[#E8E5DC]/65">Encerramento</div>
                      <div className="font-mono-num text-base font-bold text-[#F4C430]">
                        {formatCountdown(eventsState.election.endsAtMs, nowMs)}
                      </div>
                    </div>
                  </div>

                  {/* Candidate List */}
                  <div className="space-y-2.5">
                    {eventsState.election.candidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="p-3.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-display font-bold text-sm text-[#E8E5DC]">{cand.name}</span>
                            <span className="text-[11px] text-[#F4C430] font-semibold">· {cand.roleTitle}</span>
                          </div>
                          <p className="text-xs text-[#E8E5DC]/80 mt-0.5">“{cand.proposal}”</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="font-mono-num text-sm font-bold text-[#39A879]">{cand.votes}</div>
                            <div className="text-[10px] text-[#E8E5DC]/65">votos</div>
                          </div>
                          <button
                            type="button"
                            disabled={hasVoted || eventsState.election.status !== 'campanha'}
                            onClick={() => onVoteCandidate(cand.id)}
                            className={`px-4 py-2 rounded-xl font-bold text-xs cursor-pointer ${
                              hasVoted || eventsState.election.status !== 'campanha'
                                ? 'bg-[#17191F] text-[#E8E5DC]/45 border border-[#E8E5DC]/10 cursor-not-allowed'
                                : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                            }`}
                          >
                            {hasVoted ? 'Já Votaste' : 'Votar'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Register own candidacy */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!proposal.trim()) return;
                      onRegisterCandidate(roleTitle, proposal);
                      setProposal('');
                    }}
                    className="p-4 rounded-xl bg-[#1E232D] border border-[#E8E5DC]/15 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-[#F4C430]">
                      Apresentar a Tua Candidatura Comunitária
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <label htmlFor="cand-role" className="sr-only">Cargo fictício</label>
                        <select
                          id="cand-role"
                          value={roleTitle}
                          onChange={(e) => setRoleTitle(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg bg-[#17191F] border border-[#E8E5DC]/20 text-xs text-[#E8E5DC]"
                        >
                          <option value="Representante Comunitário">Representante Comunitário</option>
                          <option value="Gestor Cultural da Praça">Gestor Cultural da Praça</option>
                          <option value="Coordenador de Iluminação & Segurança">Coordenador de Segurança</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2 flex gap-2">
                        <label htmlFor="cand-proposal" className="sr-only">Proposta eleitoral</label>
                        <input
                          id="cand-proposal"
                          type="text"
                          value={proposal}
                          onChange={(e) => setProposal(e.target.value)}
                          placeholder="Ex: Mais iluminação solar nos becos e festas mensais..."
                          className="flex-1 px-3 py-2 rounded-lg bg-[#17191F] border border-[#E8E5DC]/20 text-xs text-[#E8E5DC] focus:outline-none focus:border-[#F4C430]"
                        />
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-[#39A879] text-[#17191F] font-bold text-xs hover:bg-[#44bb89] shrink-0 cursor-pointer"
                        >
                          Candidatar-me
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {tab === 'auctions' && (
                <div className="space-y-3">
                  {eventsState.auctions.map((lot) => {
                    const nextBid = lot.highestBidderId
                      ? lot.currentBidKz + lot.minIncrementKz
                      : lot.startPriceKz;
                    const isLeading = lot.highestBidderId === playerId;
                    const canAfford = playerBalanceKz >= nextBid;
                    return (
                      <div
                        key={lot.id}
                        className="p-4 rounded-xl bg-[#252B36] border border-[#E8E5DC]/14 space-y-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-display font-bold text-base text-[#E8E5DC]">{lot.title}</span>
                              <span className="px-2 py-0.5 rounded bg-[#17191F] text-[10px] font-bold uppercase text-[#39A879]">
                                {lot.category}
                              </span>
                            </div>
                            <p className="text-xs text-[#E8E5DC]/75 mt-0.5">{lot.description}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[10px] uppercase text-[#E8E5DC]/65">
                              {lot.closed ? 'Leilão Encerrado' : 'Termina em'}
                            </div>
                            <div className="font-mono-num text-sm font-bold text-[#E05A47]">
                              {lot.closed ? '00:00' : formatCountdown(lot.endsAtMs, nowMs)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#E8E5DC]/10">
                          <div className="text-xs">
                            <span className="text-[#E8E5DC]/70">Lance actual: </span>
                            <strong className="font-mono-num text-[#F4C430] text-sm">
                              {formatKwanza(lot.currentBidKz)}
                            </strong>
                            <span className="text-[#E8E5DC]/65 ml-2">
                              {lot.highestBidderName
                                ? `por ${lot.highestBidderName}`
                                : '(Sem lances ainda)'}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={lot.closed || isLeading || !canAfford}
                            onClick={() => onPlaceBid(lot.id, nextBid)}
                            className={`px-4 py-2 rounded-xl font-bold text-xs shrink-0 cursor-pointer ${
                              lot.closed || isLeading || !canAfford
                                ? 'bg-[#17191F] text-[#E8E5DC]/45 border border-[#E8E5DC]/10 cursor-not-allowed'
                                : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                            }`}
                          >
                            {lot.closed
                              ? 'Encerrado'
                              : isLeading
                              ? 'És o Maior Licitante'
                              : `Licitar ${formatKwanza(nextBid)}`}
                          </button>
                        </div>

                        {lot.bids.length > 0 && (
                          <div className="text-[11px] text-[#E8E5DC]/70 bg-[#17191F]/70 rounded-lg px-3 py-1.5">
                            Últimos lances:{' '}
                            {lot.bids
                              .slice(0, 3)
                              .map((b) => `${b.bidderName} (${formatKwanza(b.amountKz)})`)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
