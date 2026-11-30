import { useState } from 'react';
import {
  BatteryCharging,
  ChevronLeft,
  ChevronRight,
  Disc3,
  ExternalLink,
  Film,
  Pause,
  Play,
  Radio,
  Signal,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { REGION_META } from '../game/constants';
import {
  buildSequentialPlaylistIds,
  isYoungFineExclusiveTrack,
  RADIO_FREQUENCIES,
  STAGE_TRACKS,
  YOUNG_FINE_VIDEOS_URL,
} from '../game/musicCatalog';
import { formatGameClock, formatKwanza } from '../game/simulation';
import type { GameState, StageTrackDef } from '../game/types';

interface PhoneRadioModalProps {
  open: boolean;
  gameState: GameState;
  radioPlaying: boolean;
  radioFreqIdx: number;
  radioVolume: number;
  muted: boolean;
  activeTrack?: StageTrackDef;
  onTogglePlay: () => void;
  onSelectFrequency: (idx: number) => void;
  onNextTrack?: () => void;
  onSetRadioVolume: (vol: number) => void;
  onToggleMute: () => void;
  onClose: () => void;
}

export function PhoneRadioModal({
  open,
  gameState,
  radioPlaying,
  radioFreqIdx,
  radioVolume,
  muted,
  activeTrack,
  onTogglePlay,
  onSelectFrequency,
  onNextTrack,
  onSetRadioVolume,
  onToggleMute,
  onClose,
}: PhoneRadioModalProps) {
  const [showVideoEmbed, setShowVideoEmbed] = useState(false);

  if (!open) return null;

  const activeStation = RADIO_FREQUENCIES[radioFreqIdx] ?? RADIO_FREQUENCIES[0];
  const displayTrack = activeTrack ?? activeStation.track;
  const regionName = REGION_META[gameState.region]?.name ?? 'Luanda';
  const exclusiveOk = isYoungFineExclusiveTrack(displayTrack);
  const seqPlaylistIds = buildSequentialPlaylistIds(displayTrack.youtubeVideoId ?? 'TbaP7d0sZ98').join(',');
  const seqClipUrl = displayTrack.youtubeVideoId
    ? `https://www.youtube.com/embed/${displayTrack.youtubeVideoId}?autoplay=1&loop=1&playlist=${seqPlaylistIds}&rel=0&playsinline=1`
    : displayTrack.videoEmbedUrl;
  const prevIdx = (radioFreqIdx - 1 + RADIO_FREQUENCIES.length) % RADIO_FREQUENCIES.length;
  const nextIdx = (radioFreqIdx + 1) % RADIO_FREQUENCIES.length;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#0D1017]/84 flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Telemóvel · Rádio Luanda"
    >
      {/* Smartphone Chassis */}
      <div className="w-full max-w-[405px] max-h-[92vh] rounded-[28px] bg-[#13161E] border-2 border-[#F4C430]/55 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Phone Status Bar & Speaker Notch */}
        <div className="px-4 pt-2.5 pb-2 bg-[#0F1218] border-b border-[#E8E5DC]/10 flex items-center justify-between gap-2 text-[11px] text-[#E8E5DC]/90">
          <div className="flex items-center gap-1.5 font-mono-num font-bold">
            <span>{formatGameClock(gameState.timeOfDayMinutes)}</span>
            <span className="text-[#E8E5DC]/45">·</span>
            <span className="text-[#F4C430] truncate max-w-[130px]">{regionName}</span>
          </div>

          <div
            aria-hidden="true"
            className="w-12 h-1.5 rounded-full bg-[#252B36] border border-[#E8E5DC]/10 shrink-0"
          />

          <div className="flex items-center gap-1.5 text-[#5CE0A8] shrink-0">
            <Signal className="w-3.5 h-3.5" />
            <span className="text-[10px] font-bold">5G</span>
            <BatteryCharging className="w-3.5 h-3.5 text-[#F4C430]" />
          </div>
        </div>

        {/* App Header Bar */}
        <div className="px-4 py-2.5 bg-[#1B1E29] border-b border-[#E8E5DC]/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#C548E8]/20 border border-[#F4C430]/55 flex items-center justify-center text-[#F4C430] shrink-0">
              <Radio className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-[#E8E5DC] leading-tight truncate">
                Rádio Luanda FM
              </h2>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#F4C430] truncate">
                {exclusiveOk ? 'Emissão Exclusiva · Só toca YOUNG FINE' : 'YOUNG FINE'}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Fechar telemóvel"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Phone Screen Body */}
        <div className="flex-1 overflow-y-auto yb-scroll p-3.5 space-y-3">
          {/* Active FM Tuner Display */}
          <section
            aria-label="Sintonizador FM activo"
            className="rounded-2xl bg-[#1A1D28] border p-3.5 space-y-2.5 shadow-inner"
            style={{ borderColor: `${activeStation.accentColor}88` }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="font-mono-num text-2xl font-extrabold tracking-tight leading-none"
                    style={{ color: activeStation.accentColor }}
                  >
                    {activeStation.frequencyMhz}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#252B36] border border-[#E8E5DC]/15 text-[10px] font-bold text-[#E8E5DC]">
                    {radioPlaying && !muted ? 'NO AR' : muted ? 'SILÊNCIO' : 'EM PAUSA'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#39A879]/20 border border-[#5CE0A8]/50 text-[10px] font-bold text-[#5CE0A8]">
                    Áudio Real @YOUNGFINE
                  </span>
                </div>
                <div className="text-sm font-display font-bold text-[#E8E5DC] mt-1 truncate">
                  {activeStation.stationName}
                </div>
                <div className="text-[11px] text-[#E8E5DC]/70 truncate">
                  Estilo cultural: {activeStation.culturalTag}
                </div>
              </div>

              {/* Animated Equalizer Indicator */}
              <div
                aria-hidden="true"
                className="flex items-end gap-1 h-7 px-2 py-1 rounded-lg bg-[#11131B] border border-[#E8E5DC]/10 shrink-0"
              >
                {[12, 20, 15, 22].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 rounded-full transition-all duration-200 ${
                      radioPlaying && !muted ? 'animate-pulse' : 'opacity-40'
                    }`}
                    style={{
                      height: radioPlaying && !muted ? `${h}px` : '6px',
                      backgroundColor: activeStation.accentColor,
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Now Playing Track Box (Strictly Young Fine · Sequential Channel Loop) */}
            <div className="rounded-xl bg-[#12141D] border border-[#E8E5DC]/12 p-2.5 flex items-center gap-2.5">
              {displayTrack.thumbnailUrl ? (
                <img
                  src={displayTrack.thumbnailUrl}
                  alt={displayTrack.title}
                  className="w-12 h-12 rounded-lg object-cover border border-[#F4C430]/35 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-[#252B36] flex items-center justify-center shrink-0">
                  <Disc3 className="w-6 h-6 text-[#F4C430]" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#F4C430] truncate">
                  {displayTrack.artist} · {displayTrack.bpm} BPM
                </div>
                <div className="text-xs font-semibold text-[#E8E5DC] line-clamp-2 leading-snug">
                  {displayTrack.title}
                </div>
                <div className="text-[10px] text-[#5CE0A8]/90 truncate mt-0.5">
                  Sequência automática · {STAGE_TRACKS.length} faixas @YOUNGFINE
                </div>
              </div>
            </div>

            <p className="text-[11px] text-[#5CE0A8] leading-snug">
              {activeStation.hijackNote}
            </p>

            {/* Primary Playback & Frequency Steppers */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                aria-label="Frequência anterior"
                onClick={() => onSelectFrequency(prevIdx)}
                className="w-10 h-10 rounded-xl bg-[#252B36] border border-[#E8E5DC]/15 flex items-center justify-center text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                className={`flex-1 h-10 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  radioPlaying
                    ? 'bg-[#39A879] text-[#17191F] hover:bg-[#44bb89]'
                    : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                }`}
              >
                {radioPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {radioPlaying ? 'Pausar Rádio' : 'Tocar Young Fine'}
              </button>

              {onNextTrack && (
                <button
                  type="button"
                  aria-label="Avançar para próxima faixa Young Fine"
                  onClick={onNextTrack}
                  className="h-10 px-2.5 rounded-xl bg-[#252B36] border border-[#E8E5DC]/15 flex items-center justify-center gap-1 text-[11px] font-bold text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5 text-[#F4C430]" />
                  Faixa
                </button>
              )}

              <button
                type="button"
                aria-label="Próxima frequência"
                onClick={() => onSelectFrequency(nextIdx)}
                className="w-10 h-10 rounded-xl bg-[#252B36] border border-[#E8E5DC]/15 flex items-center justify-center text-[#E8E5DC] hover:border-[#F4C430] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Analog FM Dial Slider */}
            <div className="pt-1 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono-num text-[#E8E5DC]/65">
                <label htmlFor="radio-dial-slider">Dial FM</label>
                <span>88.9 · 92.3 · 96.5 · 101.7 · 104.2 MHz</span>
              </div>
              <input
                id="radio-dial-slider"
                type="range"
                min={0}
                max={RADIO_FREQUENCIES.length - 1}
                step={1}
                value={radioFreqIdx}
                onChange={(e) => onSelectFrequency(Number(e.target.value))}
                aria-label="Sintonizar frequência da Rádio Luanda"
                className="w-full accent-[#F4C430] cursor-pointer"
              />
            </div>

            {/* Volume + Mute Row */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                aria-label={muted ? 'Activar som do telemóvel' : 'Silenciar telemóvel'}
                onClick={onToggleMute}
                className="p-1.5 rounded-lg bg-[#252B36] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#F4C430]" />}
              </button>
              <label htmlFor="radio-volume-slider" className="text-[11px] text-[#E8E5DC]/80 shrink-0">
                Volume
              </label>
              <input
                id="radio-volume-slider"
                type="range"
                min={0}
                max={100}
                value={Math.round(radioVolume * 100)}
                onChange={(e) => onSetRadioVolume(Number(e.target.value) / 100)}
                aria-label="Volume da Rádio Luanda"
                className="flex-1 accent-[#C548E8] cursor-pointer"
              />
              <span className="font-mono-num text-[11px] text-[#E8E5DC]/75 w-8 text-right">
                {Math.round(radioVolume * 100)}%
              </span>
            </div>
          </section>

          {/* Optional Video Clip Player inside the Phone */}
          <div className="rounded-xl bg-[#191D28] border border-[#E8E5DC]/12 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowVideoEmbed((v) => !v)}
                aria-expanded={showVideoEmbed}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4C430] hover:underline cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                {showVideoEmbed ? 'Ocultar Clipe @YOUNGFINE' : 'Ver Clipe @YOUNGFINE no Ecrã'}
              </button>

              <a
                href={YOUNG_FINE_VIDEOS_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#C548E8] hover:underline"
              >
                Canal Oficial
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {showVideoEmbed && seqClipUrl && (
              <div className="w-full aspect-video rounded-lg overflow-hidden bg-[#0B0D13] border border-[#C548E8]/40">
                <iframe
                  key={seqClipUrl}
                  src={seqClipUrl}
                  title={displayTrack.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            )}
          </div>

          {/* All Angolan Cultural Presets (100% Young Fine) */}
          <section aria-label="Estações da Rádio Luanda">
            <div className="flex items-center justify-between mb-1.5 px-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F4C430]">
                Estações de Luanda (100% Young Fine)
              </span>
              <span className="text-[10px] text-[#E8E5DC]/60">
                {RADIO_FREQUENCIES.length} frequências
              </span>
            </div>

            <div className="space-y-1.5">
              {RADIO_FREQUENCIES.map((freq, idx) => {
                const selected = idx === radioFreqIdx;
                return (
                  <button
                    key={freq.id}
                    type="button"
                    aria-label={`Sintonizar ${freq.frequencyMhz} ${freq.stationName}`}
                    onClick={() => onSelectFrequency(idx)}
                    className={`w-full text-left rounded-xl border px-3 py-2 transition-colors cursor-pointer flex items-center justify-between gap-2.5 ${
                      selected
                        ? 'bg-[#251E35] border-[#F4C430]'
                        : 'bg-[#191D28] border-[#E8E5DC]/12 hover:border-[#C548E8]/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono-num text-xs font-extrabold shrink-0"
                          style={{ color: freq.accentColor }}
                        >
                          {freq.frequencyMhz}
                        </span>
                        <span className="text-xs font-bold text-[#E8E5DC] truncate">
                          {freq.stationName}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#E8E5DC]/65 truncate mt-0.5">
                        {freq.culturalTag} · <span className="text-[#F4C430] font-semibold">{freq.track.artist}</span>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                        selected
                          ? 'bg-[#F4C430] text-[#17191F]'
                          : 'bg-[#252B36] text-[#E8E5DC]/80'
                      }`}
                    >
                      {selected && radioPlaying ? 'A tocar' : selected ? 'Activa' : 'Ouvir'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Bottom Phone Navigation Bar */}
        <div className="px-4 py-2.5 bg-[#0F1218] border-t border-[#E8E5DC]/10 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-[#E8E5DC]/80 min-w-0">
            <Smartphone className="w-3.5 h-3.5 text-[#F4C430] shrink-0" />
            <span className="font-mono-num font-bold text-[#F4C430] truncate">
              {formatKwanza(gameState.moneyKz)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-[#252B36] text-[#E8E5DC] font-semibold text-xs hover:text-[#F4C430] cursor-pointer"
          >
            Guardar Telemóvel [Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
