import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Footprints,
  MapPin,
  PersonStanding,
  RotateCcw,
  Sparkles,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ACCESSORIES,
  FACIAL_EXPRESSIONS,
  HAIR_COLORS,
  HAIR_STYLES,
  OUTFIT_PANTS,
  OUTFIT_SHIRTS,
  OUTFIT_STYLES,
  SKIN_TONES,
} from '../game/constants';
import type { CharacterAppearance, RegionId } from '../game/types';

export type CreatorPreviewAnim = 'idle' | 'walk' | 'run';

interface CharacterCreatorProps {
  initialName: string;
  initialAppearance: CharacterAppearance;
  initialRegion: RegionId;
  onAppearancePreview: (appearance: CharacterAppearance) => void;
  onConfirm: (name: string, appearance: CharacterAppearance, region: RegionId) => void;
  onBack: () => void;
  onPreviewAnimChange?: (mode: CreatorPreviewAnim) => void;
  onZoomDelta?: (delta: number) => void;
  onResetCamera?: () => void;
}

export function CharacterCreator({
  initialName,
  initialAppearance,
  initialRegion,
  onAppearancePreview,
  onConfirm,
  onBack,
  onPreviewAnimChange,
  onZoomDelta,
  onResetCamera,
}: CharacterCreatorProps) {
  const [name, setName] = useState(initialName);
  const [appearance, setAppearance] = useState<CharacterAppearance>(initialAppearance);
  const [region, setRegion] = useState<RegionId>(initialRegion);
  const [previewAnim, setPreviewAnim] = useState<CreatorPreviewAnim>('idle');
  const [error, setError] = useState('');

  const updateField = <K extends keyof CharacterAppearance>(key: K, value: CharacterAppearance[K]) => {
    const next = { ...appearance, [key]: value };
    setAppearance(next);
    onAppearancePreview(next);
  };

  const handleAnimMode = (mode: CreatorPreviewAnim) => {
    setPreviewAnim(mode);
    onPreviewAnimChange?.(mode);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Escreve um nome com pelo menos 2 caracteres.');
      return;
    }
    setError('');
    onConfirm(trimmed, appearance, region);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex items-stretch justify-between p-3 sm:p-4 md:p-6 gap-4">
      {/* Left Studio Customizer Panel */}
      <form
        onSubmit={handleSubmit}
        className="pointer-events-auto w-full max-w-[420px] max-h-full bg-[#14171D]/95 border border-[#F4C430]/35 rounded-2xl p-4 sm:p-5 flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="space-y-3 overflow-y-auto yb-scroll flex-1 min-h-0 pr-1 pb-2">
          <div className="flex items-center justify-between gap-3 border-b border-[#E8E5DC]/10 pb-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-[#F4C430]/90">
                Estúdio 3D · Yellow Bridgeth
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#E8E5DC] tracking-tight">
                Criar Personagem
              </h1>
              <p className="text-xs text-[#E8E5DC]/70">
                Identidade urbana angolana antes de entrares no mundo.
              </p>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#222731] border border-[#E8E5DC]/12 text-[#E8E5DC] text-xs font-semibold hover:bg-[#2d3442] shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar
            </button>
          </div>

          {/* Name */}
          <div>
            <label htmlFor="char-name-input" className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">
              Nome da Personagem
            </label>
            <input
              id="char-name-input"
              type="text"
              maxLength={24}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ex.: Kiala Mendes"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#1F242E] border border-[#E8E5DC]/20 text-sm text-[#E8E5DC] focus:outline-none focus:border-[#F4C430]"
            />
            {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
          </div>

          {/* Starting Region */}
          <div>
            <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">
              Ponto de Partida em Angola
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'viana' as RegionId, label: 'Luanda · Viana', sub: 'Urbano, mercado & oficina', accent: '#F4C430' },
                  { id: 'cazenga' as RegionId, label: 'Luanda · Cazenga', sub: 'Becos, bar & riscos nocturnos', accent: '#E05A47' },
                  { id: 'ilha' as RegionId, label: 'Ilha & Praça', sub: 'Praia, festa & eleições', accent: '#4AAEE8' },
                  { id: 'huambo' as RegionId, label: 'Huambo · Planalto', sub: 'Vila rural, rio & colheita', accent: '#39A879' },
                  { id: 'young_fine' as RegionId, label: 'Young Fine Street', sub: 'Hip-Hop, grafite & palco ao vivo', accent: '#C548E8', spanFull: true },
                ]
              ).map((opt) => {
                const selected = region === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRegion(opt.id)}
                    style={{ borderColor: selected ? opt.accent : undefined }}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      'spanFull' in opt && opt.spanFull ? 'col-span-2' : ''
                    } ${
                      selected
                        ? 'bg-[#252B36] text-[#E8E5DC]'
                        : 'bg-[#1B1F27] border-[#E8E5DC]/12 text-[#E8E5DC]/75 hover:border-[#E8E5DC]/35'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: opt.accent }}>
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </div>
                    <div className="text-[11px] mt-0.5 opacity-80 truncate">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skin Tone */}
          <div>
            <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Tom de Pele</span>
            <div className="flex items-center gap-2.5">
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  aria-label={`Tom de pele ${tone.label}`}
                  onClick={() => updateField('skinTone', tone.hex)}
                  style={{ backgroundColor: tone.hex }}
                  className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
                    appearance.skinTone === tone.hex
                      ? 'border-[#F4C430] scale-110'
                      : 'border-white/25 hover:scale-105'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Hair Style & Color */}
          <div className="grid grid-cols-1 gap-3">
            <div>
              <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Penteado</span>
              <div className="flex flex-wrap gap-1.5">
                {HAIR_STYLES.map((hs) => (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => updateField('hairStyle', hs.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      appearance.hairStyle === hs.id
                        ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430] font-bold'
                        : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#E8E5DC]/40'
                    }`}
                  >
                    {hs.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Cor do Cabelo</span>
              <div className="flex items-center gap-2.5">
                {HAIR_COLORS.map((hc) => (
                  <button
                    key={hc.id}
                    type="button"
                    aria-label={`Cor do cabelo ${hc.label}`}
                    onClick={() => updateField('hairColor', hc.hex)}
                    style={{ backgroundColor: hc.hex }}
                    className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                      appearance.hairColor === hc.hex ? 'border-[#F4C430] scale-110' : 'border-white/25'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 3D Outfit Style */}
          <div>
            <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Estilo de Roupa 3D</span>
            <div className="flex flex-wrap gap-1.5">
              {OUTFIT_STYLES.map((style) => {
                const active = (appearance.outfitStyle ?? 'urban_jacket') === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      const next: CharacterAppearance = {
                        ...appearance,
                        outfitStyle: style.id,
                        shirtColor: style.shirtColor,
                        pantsColor: style.pantsColor,
                      };
                      setAppearance(next);
                      onAppearancePreview(next);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430] font-bold'
                        : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#E8E5DC]/40'
                    }`}
                  >
                    {style.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Facial Expression */}
          <div>
            <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Expressão Facial</span>
            <div className="flex flex-wrap gap-1.5">
              {FACIAL_EXPRESSIONS.map((expr) => {
                const active = (appearance.expression ?? 'neutral') === expr.id;
                return (
                  <button
                    key={expr.id}
                    type="button"
                    onClick={() => updateField('expression', expr.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#4AAEE8] text-[#17191F] border-[#4AAEE8] font-bold'
                        : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#E8E5DC]/40'
                    }`}
                  >
                    {expr.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shirt & Pants */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Camisola / Casaco</span>
              <div className="flex flex-wrap gap-2">
                {OUTFIT_SHIRTS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Camisola ${s.label}`}
                    onClick={() => updateField('shirtColor', s.hex)}
                    style={{ backgroundColor: s.hex }}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                      appearance.shirtColor === s.hex ? 'border-white scale-110' : 'border-black/40'
                    }`}
                  />
                ))}
              </div>
            </div>
            <div>
              <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Calças</span>
              <div className="flex flex-wrap gap-2">
                {OUTFIT_PANTS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={`Calças ${p.label}`}
                    onClick={() => updateField('pantsColor', p.hex)}
                    style={{ backgroundColor: p.hex }}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                      appearance.pantsColor === p.hex ? 'border-[#F4C430] scale-110' : 'border-black/40'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Accessory */}
          <div>
            <span className="block text-xs font-semibold text-[#E8E5DC] mb-1.5">Acessório</span>
            <div className="flex flex-wrap gap-1.5">
              {ACCESSORIES.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => updateField('accessory', acc.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    appearance.accessory === acc.id
                      ? 'bg-[#39A879] text-[#17191F] border-[#39A879] font-bold'
                      : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 mt-1 border-t border-[#E8E5DC]/10 shrink-0">
          <button
            type="submit"
            data-start="true"
            className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F4C430] text-[#17191F] font-display font-extrabold text-base hover:bg-[#f7d054] transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Começar Vida em Angola
            <Check className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* Bottom-Right Floating 3D Studio Preview Toolbar */}
      <div className="hidden md:flex flex-col items-end justify-end flex-1 pb-1">
        <div className="pointer-events-auto bg-[#14171D]/92 border border-[#F4C430]/35 rounded-2xl px-3.5 py-2.5 shadow-2xl flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAnimMode('idle')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                previewAnim === 'idle'
                  ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430]'
                  : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#F4C430]/60'
              }`}
            >
              <PersonStanding className="w-3.5 h-3.5" />
              Parado
            </button>
            <button
              type="button"
              onClick={() => handleAnimMode('walk')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                previewAnim === 'walk'
                  ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430]'
                  : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#F4C430]/60'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              Caminhar
            </button>
            <button
              type="button"
              onClick={() => handleAnimMode('run')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                previewAnim === 'run'
                  ? 'bg-[#F4C430] text-[#17191F] border-[#F4C430]'
                  : 'bg-[#222731] text-[#E8E5DC] border-[#E8E5DC]/15 hover:border-[#F4C430]/60'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Correr
            </button>

            <div className="w-px h-5 bg-[#E8E5DC]/15 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              aria-label="Aproximar câmara 3D"
              onClick={() => onZoomDelta?.(-0.35)}
              className="p-1.5 rounded-xl bg-[#222731] text-[#E8E5DC] border border-[#E8E5DC]/15 hover:border-[#F4C430] cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Afastar câmara 3D"
              onClick={() => onZoomDelta?.(0.35)}
              className="p-1.5 rounded-xl bg-[#222731] text-[#E8E5DC] border border-[#E8E5DC]/15 hover:border-[#F4C430] cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Centrar rotação 360°"
              onClick={() => onResetCamera?.()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#222731] text-[#F4C430] border border-[#F4C430]/35 text-xs font-semibold hover:bg-[#2c3340] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Centrar 360°
            </button>
          </div>
          <div className="text-[11px] text-[#E8E5DC]/70 text-right">
            Arrasta para rodar 360° · Scroll Zoom · WASD para testar no estúdio
          </div>
        </div>
      </div>
    </div>
  );
}
