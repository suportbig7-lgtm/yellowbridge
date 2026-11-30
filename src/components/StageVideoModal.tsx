import { Disc3, ExternalLink, Film, Music, Play, Sparkles, X } from 'lucide-react';
import {
  buildSequentialPlaylistIds,
  STAGE_TRACKS,
  YOUNG_FINE_GROUP_PHOTOS,
  YOUNG_FINE_VIDEOS_URL,
} from '../game/musicCatalog';
import type { CharacterEmote, StageTrackDef } from '../game/types';

interface StageVideoModalProps {
  open: boolean;
  activeTrack: StageTrackDef;
  activeTrackIdx: number;
  stagePlaying: boolean;
  playerEmote: CharacterEmote;
  onSelectTrack: (idx: number) => void;
  onToggleStageMusic: () => void;
  onSetPlayerEmote: (emote: CharacterEmote) => void;
  onClose: () => void;
}

export function StageVideoModal({
  open,
  activeTrack,
  activeTrackIdx,
  stagePlaying,
  playerEmote,
  onSelectTrack,
  onToggleStageMusic,
  onSetPlayerEmote,
  onClose,
}: StageVideoModalProps) {
  if (!open) return null;

  const vid = activeTrack.youtubeVideoId ?? 'TbaP7d0sZ98';
  const playlistIds = buildSequentialPlaylistIds(vid).join(',');
  const embedUrl = `https://www.youtube.com/embed/${vid}?autoplay=1&loop=1&playlist=${playlistIds}&rel=0&playsinline=1`;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#0D1017]/88 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Videoclipe Oficial no Palco Young Fine"
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-[#161923] border border-[#C548E8]/60 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 bg-[#1F1A2C] border-b border-[#E8E5DC]/12">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#C548E8]/25 border border-[#F4C430]/55 text-[#F4C430] shrink-0">
              <Film className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#F4C430]">
                Palco Young Fine · Canal Oficial @YOUNGFINE
              </div>
              <h2 className="font-display font-bold text-sm sm:text-base text-[#E8E5DC] truncate">
                {activeTrack.artist} — {activeTrack.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={YOUNG_FINE_VIDEOS_URL}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#252B36] border border-[#F4C430]/40 text-xs font-bold text-[#F4C430] hover:bg-[#313846]"
            >
              Canal @YOUNGFINE
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              aria-label="Fechar vídeo do palco"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#17191F] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto yb-scroll space-y-4">
          {/* Embedded YouTube Player */}
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0B0D13] border border-[#C548E8]/45">
            <iframe
              key={embedUrl}
              src={embedUrl}
              title={activeTrack.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>

          {/* Interactive Stage Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#202431] border border-[#E8E5DC]/12">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onToggleStageMusic}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  stagePlaying
                    ? 'bg-[#39A879] text-[#17191F] hover:bg-[#44bb89]'
                    : 'bg-[#F4C430] text-[#17191F] hover:bg-[#f7d054]'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
                {stagePlaying ? 'Pausar Beat do Palco' : 'Activar Beat & Luzes do Palco'}
              </button>

              <button
                type="button"
                onClick={() => onSetPlayerEmote(playerEmote === 'dance' ? 'none' : 'dance')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  playerEmote === 'dance'
                    ? 'bg-[#C548E8] text-white border-[#F4C430]'
                    : 'bg-[#17191F] text-[#E8E5DC] border-[#E8E5DC]/20 hover:border-[#F4C430]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {playerEmote === 'dance' ? 'Parar Dança' : 'Dançar no Concerto'}
              </button>
            </div>

            <a
              href={YOUNG_FINE_VIDEOS_URL}
              target="_blank"
              rel="noreferrer"
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#17191F] border border-[#F4C430]/40 text-xs font-bold text-[#F4C430]"
            >
              Mais Vídeos @YOUNGFINE
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* Playlist / Other clips from @YOUNGFINE */}
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#F4C430] mb-2">
              Outros Vídeos & Faixas do Canal @YOUNGFINE
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {STAGE_TRACKS.map((track, idx) => {
                const isSelected = idx === activeTrackIdx;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onSelectTrack(idx)}
                    className={`text-left rounded-xl overflow-hidden border transition-colors cursor-pointer flex flex-col ${
                      isSelected
                        ? 'bg-[#281E38] border-[#F4C430]'
                        : 'bg-[#202431] border-[#E8E5DC]/12 hover:border-[#C548E8]'
                    }`}
                  >
                    <div className="relative w-full h-24 bg-[#101219]">
                      {track.thumbnailUrl && (
                        <img
                          src={track.thumbnailUrl}
                          alt={track.title}
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#17191F]/90 text-[10px] font-bold text-[#F4C430]">
                        {isSelected ? <Disc3 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                        {isSelected ? 'No Telão' : 'Ver Clipe'}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-bold text-[#E8E5DC] line-clamp-1">{track.artist}</div>
                      <div className="text-[11px] text-[#E8E5DC]/75 line-clamp-2 mt-0.5">{track.title}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Galeria do Colectivo */}
          <div className="p-3 rounded-xl bg-[#1D212D] border border-[#E8E5DC]/10">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5CE0A8] mb-2">
              Galeria Oficial Young Fine (Também em Molduras no Estúdio!)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {YOUNG_FINE_GROUP_PHOTOS.map((photo) => (
                <div key={photo.id} className="rounded-lg overflow-hidden bg-[#12151E] border border-[#F4C430]/25">
                  <img src={photo.url} alt={photo.title} className="w-full h-20 object-cover" />
                  <div className="px-2 py-1 text-[10px] text-[#E8E5DC]/85 truncate">{photo.title}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
