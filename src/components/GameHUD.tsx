import { useEffect, useRef } from 'react';
import {
  Backpack,
  BookOpen,
  Briefcase,
  Camera,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  Disc3,
  DoorOpen,
  Eye,
  Film,
  GraduationCap,
  Hammer,
  MessageSquare,
  Music,
  PartyPopper,
  Pause,
  Radio,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SkipForward,
  Smartphone,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MinimapSnapshot } from '../engine/WorldEngine';
import { INTERIOR_META, REGION_META } from '../game/constants';
import {
  formatGameClock,
  formatKwanza,
  getDayPhase,
  xpNeededForNextLevel,
} from '../game/simulation';
import { DailyTasksDiary } from './DailyTasksDiary';
import type {
  CameraMode,
  CharacterEmote,
  GameState,
  InteriorId,
  NearbyContext,
  RadioFrequencyDef,
  StageTrackDef,
} from '../game/types';

export type ActiveModalType =
  | null
  | 'work'
  | 'study'
  | 'build'
  | 'social'
  | 'travel'
  | 'shop'
  | 'caop_market'
  | 'zungueira'
  | 'inventory'
  | 'police'
  | 'hospital'
  | 'chat'
  | 'events'
  | 'phone'
  | 'codex';

interface GameHUDProps {
  gameState: GameState;
  minimapRef: React.MutableRefObject<MinimapSnapshot | null>;
  nearby: NearbyContext;
  drivingLabel: string | null;
  seatedTitle: string | null;
  muted: boolean;
  hudCollapsed: boolean;
  wsConnected: boolean;
  onlineCount: number;
  toast: string | null;
  stagePlaying: boolean;
  stageTrack: StageTrackDef;
  stageVolume: number;
  radioPlaying: boolean;
  radioStation: RadioFrequencyDef;
  radioTrack: StageTrackDef;
  playerEmote: CharacterEmote;
  cameraMode: CameraMode;
  activeInterior: InteriorId | null;
  onToggleMute: () => void;
  onToggleCollapse: () => void;
  onOpenPause: () => void;
  onOpenModal: (modal: ActiveModalType) => void;
  onTriggerNearbyInteract: () => void;
  onToggleVehicle: () => void;
  onToggleSit: () => void;
  onTriggerJump: () => void;
  onToggleCameraMode: () => void;
  onExitInterior: () => void;
  onToggleStageMusic: () => void;
  onOpenStageVideo: () => void;
  onNextStageTrack: () => void;
  onSetStageVolume: (vol: number) => void;
  onToggleRadio: () => void;
  onNextRadioTrack: () => void;
  onSetPlayerEmote: (emote: CharacterEmote) => void;
  onCaptureStagePhoto: () => void;
}

export function GameHUD({
  gameState,
  minimapRef,
  nearby,
  drivingLabel,
  seatedTitle,
  muted,
  hudCollapsed,
  wsConnected,
  onlineCount,
  toast,
  stagePlaying,
  stageTrack,
  stageVolume,
  radioPlaying,
  radioStation,
  radioTrack,
  playerEmote,
  cameraMode,
  activeInterior,
  onToggleMute,
  onToggleCollapse,
  onOpenPause,
  onOpenModal,
  onTriggerNearbyInteract,
  onToggleVehicle,
  onToggleSit,
  onTriggerJump,
  onToggleCameraMode,
  onExitInterior,
  onToggleStageMusic,
  onOpenStageVideo,
  onNextStageTrack,
  onSetStageVolume,
  onToggleRadio,
  onNextRadioTrack,
  onSetPlayerEmote,
  onCaptureStagePhoto,
}: GameHUDProps) {
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const draw = () => {
      const canvas = mapCanvasRef.current;
      const snap = minimapRef.current;
      if (!canvas || !snap) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const scale = 1.15;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle =
        snap.region === 'viana'
          ? '#252B36'
          : snap.region === 'cazenga'
          ? '#352A26'
          : snap.region === 'ilha'
          ? '#293B48'
          : snap.region === 'young_fine'
          ? '#231E2D'
          : '#26392A';
      ctx.fillRect(0, 0, w, h);

      const toMapX = (wx: number) => cx + (wx - snap.playerX) * scale;
      const toMapY = (wz: number) => cy + (wz - snap.playerZ) * scale;

      // Coastal beach & ocean strip on Ilha minimap
      if (snap.region === 'ilha') {
        ctx.fillStyle = '#D7BA7D';
        ctx.fillRect(toMapX(14), 0, 36 * scale, h);
        ctx.fillStyle = '#19799E';
        ctx.fillRect(toMapX(50), 0, w, h);
      }

      ctx.fillStyle =
        snap.region === 'huambo'
          ? '#7D442F'
          : snap.region === 'young_fine'
          ? '#363042'
          : '#3B4250';
      const roadCenterX = toMapX(0);
      const roadCenterY = toMapY(0);
      if (snap.region !== 'ilha') {
        ctx.fillRect(0, roadCenterY - 5, w, 10);
      }
      ctx.fillRect(roadCenterX - 5, 0, 10, h);

      for (const item of snap.interactables) {
        const mx = toMapX(item.x);
        const my = toMapY(item.z);
        ctx.fillStyle =
          item.type === 'housing' || item.type === 'enter_building' || item.type === 'exit_building'
            ? '#39A879'
            : item.type === 'police'
            ? '#4AAEE8'
            : item.type === 'hospital'
            ? '#E05A47'
            : item.type === 'collectible'
            ? '#E07BF4'
            : item.type === 'stage'
            ? '#C548E8'
            : item.type === 'bench'
            ? '#5CE0A8'
            : '#F4C430';
        ctx.beginPath();
        ctx.arc(mx, my, item.type === 'stage' ? 5.5 : item.type === 'collectible' ? 3 : 4, 0, Math.PI * 2);
        ctx.fill();
        if (item.type === 'stage') {
          ctx.strokeStyle = '#F4C430';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      for (const npc of snap.npcs) {
        const mx = toMapX(npc.x);
        const my = toMapY(npc.z);
        ctx.fillStyle = '#E8E5DC';
        ctx.beginPath();
        ctx.arc(mx, my, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const peer of snap.peers) {
        const mx = toMapX(peer.x);
        const my = toMapY(peer.z);
        ctx.fillStyle = '#53C5F0';
        ctx.beginPath();
        ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.translate(cx, cy);
      ctx.rotate(-snap.playerRotY + Math.PI);
      ctx.fillStyle = '#F4C430';
      ctx.strokeStyle = '#17191F';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5.5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-5.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    const timer = window.setInterval(draw, 130);
    draw();
    return () => clearInterval(timer);
  }, [minimapRef]);

  const regionMeta = REGION_META[gameState.region];
  const dayPhase = getDayPhase(gameState.timeOfDayMinutes);
  const xpTarget = xpNeededForNextLevel(gameState.level);
  const xpPct = Math.min(100, Math.round((gameState.xp / xpTarget) * 100));
  const secZone = nearby.securityZone;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3 md:p-4">
      {/* Top Perimeter Clusters */}
      {!hudCollapsed && (
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          {/* Top-Left: Identity, Level/XP, Kwanza Wallet, Needs, Security & Objectives */}
          <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 min-w-0 flex-1 max-w-[245px] sm:max-w-[300px]">
            <div className="bg-[#17191F]/95 border border-[#F4C430]/40 rounded-xl px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
              <div className="flex items-center justify-between gap-2 sm:gap-3">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div
                    className="hidden sm:flex w-8 h-8 rounded-lg border border-[#F4C430]/70 shrink-0 items-center justify-center font-display font-extrabold text-sm text-[#17191F]"
                    style={{ backgroundColor: gameState.appearance.shirtColor }}
                    aria-hidden="true"
                  >
                    {gameState.characterName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-display font-bold text-[#E8E5DC] truncate">
                        {gameState.characterName}
                      </span>
                      <span className="px-1.5 py-0.2 rounded bg-[#F4C430]/18 border border-[#F4C430]/45 text-[10px] font-bold text-[#F4C430] shrink-0">
                        Nv.{gameState.level}
                      </span>
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-[#E8E5DC]/75 truncate">
                      Dia {gameState.dayCount} · {regionMeta.name}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-num text-xs sm:text-sm font-bold text-[#F4C430]">
                    {formatKwanza(gameState.moneyKz)}
                  </div>
                  <div className="text-[10px] text-[#5CE0A8] font-semibold">
                    Casa Nv.{gameState.housingLevel}
                  </div>
                </div>
              </div>

              {/* XP Progress Bar */}
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1 flex-1 bg-[#252B36] rounded-full overflow-hidden">
                  <div className="h-full bg-[#F4C430] rounded-full" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="font-mono-num text-[9px] text-[#E8E5DC]/65 shrink-0">
                  {gameState.xp}/{xpTarget} XP · Rep {gameState.communityRep}
                </span>
              </div>

              {/* Compact 4-bar Vital Gauges */}
              <div className="mt-2 grid grid-cols-2 gap-x-2.5 sm:gap-x-3 gap-y-1.5">
                <NeedBar label="Fome" value={gameState.needs.hunger} color="#F4C430" />
                <NeedBar label="Energia" value={gameState.needs.energy} color="#39A879" />
                <NeedBar label="Sede" value={gameState.needs.thirst} color="#4AAEE8" />
                <NeedBar label="Saúde" value={gameState.needs.health} color="#E06354" />
              </div>
            </div>

            {/* Live Security Zone Status */}
            {secZone && (
              <div
                className={`px-3 py-1.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 shadow-md ${
                  secZone.level === 'risco'
                    ? 'bg-[#2A181B]/95 border-[#E05A47]/65 text-[#F6B8AE]'
                    : secZone.level === 'moderada'
                    ? 'bg-[#282319]/95 border-[#F4C430]/45 text-[#F4C430]'
                    : 'bg-[#17191F]/94 border-[#39A879]/45 text-[#5CE0A8]'
                }`}
              >
                <span className="flex items-center gap-1.5 font-semibold truncate">
                  {secZone.level === 'risco' ? (
                    <ShieldAlert className="w-3.5 h-3.5 text-[#E05A47] shrink-0" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{secZone.name}</span>
                </span>
                <span className="uppercase font-bold text-[10px] shrink-0">
                  {secZone.level === 'risco'
                    ? 'Risco'
                    : secZone.level === 'moderada'
                    ? 'Atenção'
                    : 'Segura'}
                </span>
              </div>
            )}

            {/* Police Patrol Proximity Notice */}
            {nearby.nearPolicePatrol && (
              <div className="px-3 py-1 rounded-xl bg-[#162330]/94 border border-[#4AAEE8]/55 text-[10px] text-[#8CD3FA] flex items-center gap-1.5 shadow-md">
                <ShieldCheck className="w-3.5 h-3.5 text-[#4AAEE8] shrink-0" />
                <span className="truncate">Patrulha próxima · Trocas P2P sob vigilância</span>
              </div>
            )}

            {/* Active Building Interior Breadcrumb + Quick Exit */}
            {activeInterior && (
              <div className="px-3 py-2 rounded-xl bg-[#182620]/96 border border-[#39A879]/65 text-xs flex items-center justify-between gap-2 shadow-lg">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-[#5CE0A8]">
                    Interior do Edifício
                  </div>
                  <div className="text-xs font-semibold text-[#E8E5DC] truncate">
                    {INTERIOR_META[activeInterior].title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onExitInterior}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#39A879] text-[#17191F] font-bold text-[11px] shrink-0 hover:bg-[#44bb89] cursor-pointer"
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  Sair
                </button>
              </div>
            )}

            {/* Diário de Tarefas (Sugestões Diárias + XP e Objectivos) */}
            <DailyTasksDiary gameState={gameState} />
          </div>

          {/* Top-Right: Clock/Location + Circular Minimap + Utility Icons */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 shrink-0">
            <div className="flex flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-2">
              <div className="bg-[#17191F]/92 border border-[#E8E5DC]/18 rounded-xl px-2.5 py-1 sm:px-3 sm:py-1.5 text-right">
                <div className="font-mono-num text-xs sm:text-sm font-bold text-[#E8E5DC] leading-tight">
                  {formatGameClock(gameState.timeOfDayMinutes)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#F4C430] font-medium whitespace-nowrap">
                  {dayPhase} · {regionMeta.tempC}°C
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Alternar câmara Vista de Cima / 3ª Pessoa [V]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleCameraMode();
                  }}
                  className={`h-8 sm:h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-[11px] font-bold cursor-pointer ${
                    cameraMode === 'sims_topdown'
                      ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430]'
                      : 'bg-[#17191F]/92 text-[#E8E5DC] border-[#E8E5DC]/20 hover:border-[#F4C430]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">
                    {cameraMode === 'sims_topdown' ? 'Modo Sims [V]' : 'Vista Cima [V]'}
                  </span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={muted ? 'Activar som [M]' : 'Silenciar som [M]'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#17191F]/92 border border-[#E8E5DC]/20 flex items-center justify-center text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#F4C430]" />}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Documentação e GDD"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenModal('codex');
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#17191F]/92 border border-[#E8E5DC]/20 flex items-center justify-center text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Pausa [Esc]"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onOpenPause();
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#17191F]/92 border border-[#E8E5DC]/20 flex items-center justify-center text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
                >
                  <Pause className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Circular Minimap */}
            <div className="hidden sm:flex flex-col items-center gap-1.5">
              <div className="relative rounded-full p-1 bg-[#17191F]/90 border-2 border-[#F4C430]/60 shadow-xl">
                <canvas
                  ref={mapCanvasRef}
                  width={116}
                  height={116}
                  aria-label="Mini-mapa da região"
                  className="block rounded-full"
                />
              </div>
              {nearby.stageZone && (
                <div className="px-2.5 py-0.5 rounded-lg bg-[#231E2D]/95 border border-[#C548E8]/55 text-[10px] font-bold text-[#F4C430] shadow">
                  Palco a {Math.round(nearby.stageZone.distance)}m
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Middle-Bottom: Toast + Stage Contextual Bar + Proximity Interaction Prompts */}
      <div className="flex flex-col items-center gap-2 mt-auto mb-1.5 sm:mb-2">
        {toast && (
          <div
            role="status"
            className="pointer-events-auto px-4 py-2 rounded-xl bg-[#17191F]/95 border border-[#39A879] text-xs md:text-sm font-medium text-[#E8E5DC] shadow-lg max-w-md text-center"
          >
            {toast}
          </div>
        )}

        {/* Young Fine Street Stage Contextual Bar */}
        {nearby.stageZone?.inZone && !hudCollapsed && (
          <section
            aria-label="Controlo do Palco Young Fine"
            className="pointer-events-auto w-full max-w-2xl bg-[#191522]/95 border border-[#C548E8]/60 rounded-2xl px-3 py-2 shadow-2xl flex flex-col gap-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#C548E8]/25 border border-[#F4C430]/60 text-[10px] font-display font-extrabold tracking-wide text-[#F4C430] shrink-0">
                  <Disc3 className={`w-3.5 h-3.5 ${stagePlaying ? 'animate-spin' : ''}`} />
                  PALCO YOUNG FINE
                </span>
                <span className="text-xs font-semibold text-[#E8E5DC] truncate">
                  {stageTrack.artist} — {stageTrack.title}
                </span>
              </div>
              <span className="text-[10px] text-[#5CE0A8] font-semibold">
                {stageTrack.sourceMode === 'instrumental_preview'
                  ? 'Pré-visualização instrumental'
                  : 'Emissão @YOUNGFINE em tempo real · Som espacial'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenStageVideo}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#C548E8] text-white border border-[#F4C430]/70 hover:bg-[#d35ff4] cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5" />
                  Ver Vídeo @YOUNGFINE
                </button>

                <button
                  type="button"
                  onClick={onToggleStageMusic}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    stagePlaying
                      ? 'bg-[#39A879] text-[#17191F] hover:bg-[#44bb89]'
                      : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  {stagePlaying ? '[ E — Parar música ]' : '[ E — Ouvir concerto ]'}
                </button>

                <button
                  type="button"
                  onClick={() => onSetPlayerEmote(playerEmote === 'dance' ? 'none' : 'dance')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    playerEmote === 'dance'
                      ? 'bg-[#C548E8] text-white border-[#F4C430]'
                      : 'bg-[#252B36] text-[#E8E5DC] border-[#E8E5DC]/20 hover:border-[#F4C430]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {playerEmote === 'dance' ? '[ G — Parar dança ]' : '[ G — Dançar ]'}
                </button>

                <button
                  type="button"
                  onClick={() => onSetPlayerEmote(playerEmote === 'clap' ? 'none' : 'clap')}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                    playerEmote === 'clap'
                      ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430]'
                      : 'bg-[#252B36] text-[#E8E5DC] border-[#E8E5DC]/20 hover:border-[#F4C430]'
                  }`}
                >
                  Palma
                </button>

                <button
                  type="button"
                  aria-label="Mudar faixa do palco"
                  onClick={onNextStageTrack}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#252B36] text-[#E8E5DC] border border-[#E8E5DC]/20 text-xs font-semibold hover:border-[#F4C430] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Faixa
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="stage-volume-range" className="text-[10px] text-[#E8E5DC]/75">
                  Vol.
                </label>
                <input
                  id="stage-volume-range"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(stageVolume * 100)}
                  onChange={(e) => onSetStageVolume(Number(e.target.value) / 100)}
                  aria-label="Volume do palco"
                  className="w-20 accent-[#F4C430] cursor-pointer"
                />
                <button
                  type="button"
                  aria-label="Capturar fotografia da cena"
                  onClick={onCaptureStagePhoto}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#252B36] text-[#F4C430] border border-[#F4C430]/40 text-xs font-bold hover:bg-[#313846] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Foto
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Compact Portable Rádio Luanda / Car Stereo Live Strip */}
        {(radioPlaying || drivingLabel) && !hudCollapsed && (
          <div
            role="region"
            aria-label={drivingLabel ? 'Rádio do Veículo' : 'Rádio Luanda activa no telemóvel'}
            data-testid="radio-live-strip"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-[#191522]/95 border border-[#F4C430]/55 text-xs shadow-xl max-w-full"
          >
            {drivingLabel ? (
              <Car className="w-3.5 h-3.5 text-[#5CE0A8] shrink-0" />
            ) : (
              <Radio className="w-3.5 h-3.5 text-[#F4C430] shrink-0" />
            )}
            <span className="font-mono-num font-bold text-[#F4C430] shrink-0">
              {drivingLabel
                ? `Rádio do Veículo · ${radioStation.frequencyMhz}`
                : `Rádio Luanda · ${radioStation.frequencyMhz}`}
            </span>
            <span className="text-[#E8E5DC] font-semibold truncate max-w-[210px]">
              {radioPlaying ? radioTrack.title : 'Rádio desligada'}
            </span>
            <button
              type="button"
              aria-label="Próxima música @YOUNGFINE"
              onClick={onNextRadioTrack}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430] text-[11px] font-bold cursor-pointer"
            >
              <SkipForward className="w-3 h-3" />
              Próx.
            </button>
            <button
              type="button"
              onClick={onToggleRadio}
              className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                radioPlaying
                  ? 'bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430]'
                  : 'bg-[#39A879] text-[#17191F] hover:bg-[#44bb89]'
              }`}
            >
              {radioPlaying ? 'Pausar' : 'Tocar'}
            </button>
            <button
              type="button"
              onClick={() => onOpenModal('phone')}
              className="px-2 py-0.5 rounded bg-[#C548E8] text-white text-[11px] font-bold hover:bg-[#d35ff4] cursor-pointer"
            >
              Telemóvel
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2">
          {nearby.interactable && !(nearby.interactable.type === 'stage' && nearby.stageZone?.inZone) && (
            <button
              type="button"
              onClick={onTriggerNearbyInteract}
              className="pointer-events-auto px-4 py-2 rounded-xl bg-[#F4C430] text-[#17191F] font-display font-bold text-xs md:text-sm shadow-lg hover:bg-[#f7d054] cursor-pointer"
            >
              [E] {nearby.interactable.title} — {nearby.interactable.subtitle}
            </button>
          )}
          {drivingLabel ? (
            <button
              type="button"
              onClick={onToggleVehicle}
              className="pointer-events-auto px-4 py-2 rounded-xl bg-[#252B36]/95 text-[#F4C430] border border-[#F4C430]/60 font-semibold text-xs md:text-sm shadow-lg cursor-pointer"
            >
              A conduzir {drivingLabel} · [F] Sair do veículo
            </button>
          ) : (
            <>
              {nearby.vehicleLabel && (
                <button
                  type="button"
                  onClick={onToggleVehicle}
                  className="pointer-events-auto px-4 py-2 rounded-xl bg-[#252B36]/95 text-[#E8E5DC] border border-[#F4C430]/50 font-semibold text-xs md:text-sm shadow-lg hover:border-[#F4C430] cursor-pointer"
                >
                  [F] Conduzir {nearby.vehicleLabel}
                </button>
              )}
              {!hudCollapsed && (
                <>
                  {(seatedTitle || nearby.nearSeat) && (
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onToggleSit();
                      }}
                      className={`pointer-events-auto px-3 py-1.5 rounded-xl border text-xs font-bold shadow cursor-pointer ${
                        seatedTitle
                          ? 'bg-[#39A879] text-[#17191F] border-[#5CE0A8]'
                          : 'bg-[#17191F]/92 text-[#E8E5DC] border-[#E8E5DC]/25 hover:border-[#F4C430]'
                      }`}
                    >
                      {seatedTitle
                        ? `[C] Levantar (${seatedTitle})`
                        : `[C] Sentar (${nearby.nearSeat!.title})`}
                    </button>
                  )}
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTriggerJump();
                    }}
                    className="pointer-events-auto px-3 py-1.5 rounded-xl bg-[#17191F]/92 text-[#E8E5DC] border border-[#E8E5DC]/25 hover:border-[#F4C430] text-xs font-bold shadow cursor-pointer"
                  >
                    [Espaço] Saltar
                  </button>
                </>
              )}
            </>
          )}
          {cameraMode === 'sims_topdown' && !hudCollapsed && (
            <div className="px-3 py-1 rounded-lg bg-[#17191F]/90 border border-[#F4C430]/35 text-[11px] text-[#E8E5DC]/90">
              Vista de Cima (Sims) · Clica no chão para andar ou em portas/objectos para interagir · [V] 3ª Pessoa
            </div>
          )}
        </div>
      </div>

      {/* Bottom Center: Collapsible Action Dock */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleCollapse();
          }}
          className="pointer-events-auto inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-[#17191F]/88 border border-b-0 border-[#E8E5DC]/20 text-[11px] font-semibold text-[#E8E5DC]/85 hover:text-[#F4C430] cursor-pointer"
        >
          {hudCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Mostrar HUD [H]
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Modo Cinema [H]
            </>
          )}
        </button>

        {!hudCollapsed && (
          <nav
            aria-label="Acções de vida"
            className="pointer-events-auto max-w-full overflow-x-auto flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 bg-[#17191F]/92 border border-[#E8E5DC]/20 rounded-2xl px-2 py-1.5 sm:px-2.5 sm:py-2 shadow-2xl"
          >
            <DockBtn icon={<Briefcase className="w-4 h-4" />} label="Trabalhar" onClick={() => onOpenModal('work')} />
            <DockBtn icon={<GraduationCap className="w-4 h-4" />} label="Estudar" onClick={() => onOpenModal('study')} />
            <DockBtn icon={<Hammer className="w-4 h-4" />} label="Construir" onClick={() => onOpenModal('build')} />
            <DockBtn icon={<Users className="w-4 h-4" />} label="Socializar" onClick={() => onOpenModal('social')} />
            <DockBtn icon={<PartyPopper className="w-4 h-4" />} label="Eventos" onClick={() => onOpenModal('events')} />
            <DockBtn icon={<Compass className="w-4 h-4" />} label="Viajar" onClick={() => onOpenModal('travel')} accent />
            <DockBtn icon={<ShoppingBag className="w-4 h-4" />} label="Comprar" onClick={() => onOpenModal('shop')} />
            <DockBtn
              icon={<Backpack className="w-4 h-4" />}
              label={`Mochila (${gameState.inventory.reduce((s, i) => s + i.quantity, 0)})`}
              onClick={() => onOpenModal('inventory')}
            />
            <DockBtn
              icon={<Smartphone className="w-4 h-4" />}
              label={radioPlaying ? `Rádio ${radioStation.frequencyMhz}` : 'Telemóvel'}
              onClick={() => onOpenModal('phone')}
              accent={radioPlaying}
            />
            <DockBtn
              icon={<MessageSquare className="w-4 h-4" />}
              label={wsConnected ? `Online (${onlineCount})` : 'Chat'}
              onClick={() => onOpenModal('chat')}
            />
          </nav>
        )}
      </div>
    </div>
  );
}

function NeedBar({ label, value, color }: { label: string; value: number; color: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div>
      <div className="flex items-center justify-between text-[10px] text-[#E8E5DC]/85 mb-0.5">
        <span>{label}</span>
        <span className="font-mono-num font-bold">{pct}%</span>
      </div>
      <div className="h-1.5 w-full bg-[#252B36] rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-150" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function DockBtn({
  icon,
  label,
  onClick,
  accent = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
        accent
          ? 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054] font-bold'
          : 'bg-[#252B36] text-[#E8E5DC] hover:bg-[#313846] hover:text-[#F4C430]'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
