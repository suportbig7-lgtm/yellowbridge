import { Cloud, Home, Play, Save, Sun } from 'lucide-react';
import { REGION_META } from '../game/constants';
import { formatGameClock, formatKwanza, getDayPhase } from '../game/simulation';
import type { GameState } from '../game/types';

interface PauseModalProps {
  gameState: GameState;
  cloudUser?: { uid: string; displayName: string | null } | null;
  cloudBusy?: boolean;
  onResume: () => void;
  onSave: () => void;
  onGoogleSignIn?: () => void;
  onSetTimeOfDay: (minutes: number) => void;
  onReturnTitle: () => void;
}

const TIME_PRESETS = [
  { label: 'Manhã (07:30)', minutes: 7 * 60 + 30 },
  { label: 'Meio-dia (12:30)', minutes: 12 * 60 + 30 },
  { label: 'Fim de tarde (16:20)', minutes: 16 * 60 + 20 },
  { label: 'Noite (21:15)', minutes: 21 * 60 + 15 },
  { label: 'Madrugada (00:30)', minutes: 30 },
];

export function PauseModal({
  gameState,
  cloudUser,
  cloudBusy = false,
  onResume,
  onSave,
  onGoogleSignIn,
  onSetTimeOfDay,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 bg-[#17191F]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Menu de Pausa"
    >
      <div className="w-full max-w-md bg-[#17191F] border border-[#F4C430]/45 rounded-2xl p-6 shadow-2xl space-y-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-[#F4C430]">Jogo em Pausa</h2>
          <p className="text-xs text-[#E8E5DC]/75 mt-0.5">
            {gameState.characterName} · {REGION_META[gameState.region]?.name ?? 'Luanda · Viana'} · Nv. {gameState.level}
          </p>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-xl bg-[#252B36] text-center">
            <div className="text-[10px] uppercase text-[#E8E5DC]/65">Saldo</div>
            <div className="font-mono-num text-xs font-bold text-[#F4C430] mt-0.5">
              {formatKwanza(gameState.moneyKz)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#252B36] text-center">
            <div className="text-[10px] uppercase text-[#E8E5DC]/65">Hora</div>
            <div className="font-mono-num text-xs font-bold text-[#E8E5DC] mt-0.5">
              {formatGameClock(gameState.timeOfDayMinutes)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#252B36] text-center">
            <div className="text-[10px] uppercase text-[#E8E5DC]/65">Fase</div>
            <div className="text-xs font-bold text-[#39A879] mt-0.5">
              {getDayPhase(gameState.timeOfDayMinutes)}
            </div>
          </div>
        </div>

        {/* Atmosphere / Time-of-Day Cycle Preview */}
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8E5DC] mb-2">
            <Sun className="w-3.5 h-3.5 text-[#F4C430]" />
            Ciclo Dia / Noite
          </div>
          <div className="grid grid-cols-2 gap-2">
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onSetTimeOfDay(preset.minutes)}
                className="px-3 py-2 rounded-lg bg-[#252B36] text-xs text-[#E8E5DC] border border-[#E8E5DC]/12 hover:border-[#F4C430] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={onResume}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F4C430] text-[#17191F] font-display font-extrabold text-sm hover:bg-[#f7d054] cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Continuar
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={cloudBusy}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#39A879] text-[#17191F] font-bold text-sm hover:bg-[#44bb89] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {cloudUser ? 'Guardar Local + Nuvem' : 'Guardar Progresso Local'}
          </button>
          {!cloudUser && onGoogleSignIn && (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={cloudBusy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#252B36] text-[#8CD3FA] border border-[#4AAEE8]/45 font-semibold text-xs hover:border-[#4AAEE8] cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              Ligar Conta Google (Nuvem)
            </button>
          )}
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#252B36] text-[#E8E5DC] border border-[#E8E5DC]/18 font-semibold text-sm hover:border-[#F4C430] cursor-pointer"
          >
            <Home className="w-4 h-4" />
            Voltar ao Menu Principal
          </button>
        </div>
      </div>
    </div>
  );
}
