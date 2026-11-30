import { AlertTriangle, Footprints, HandCoins, ShieldAlert, ShieldCheck, Siren } from 'lucide-react';
import { formatKwanza } from '../game/simulation';
import type { RobberyDecision } from '../game/simulation';
import type { CriminalEncounter } from '../game/types';

interface CrimeEncounterModalProps {
  encounter: CriminalEncounter | null;
  playerEnergy: number;
  playerHealth: number;
  playerMoneyKz: number;
  onDecide: (decision: RobberyDecision) => void;
}

export function CrimeEncounterModal({
  encounter,
  playerEnergy,
  playerHealth,
  playerMoneyKz,
  onDecide,
}: CrimeEncounterModalProps) {
  if (!encounter) return null;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#17191F]/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Abordagem em Zona de Risco"
    >
      <div className="w-full max-w-md bg-[#17191F] border-2 border-[#E05A47]/80 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#2A1D20] border-b border-[#E05A47]/35 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E05A47]/20 border border-[#E05A47] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[#E05A47]" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider font-bold text-[#E05A47]">
              Alerta de Segurança · {encounter.zoneName}
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#E8E5DC]">
              {encounter.npcName} aproximou-se!
            </h2>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs sm:text-sm text-[#E8E5DC]/90 leading-relaxed">
            “Cuida do que é teu… Esta zona tem pouca iluminação! Passa{' '}
            <strong className="text-[#F4C430] font-mono-num">{formatKwanza(encounter.demandKz)}</strong> ou decide o que fazer agora.”
          </p>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-lg bg-[#252B36]">
              <div className="text-[10px] text-[#E8E5DC]/65 uppercase">Saldo</div>
              <div className="font-mono-num text-xs font-bold text-[#F4C430]">{formatKwanza(playerMoneyKz)}</div>
            </div>
            <div className="p-2 rounded-lg bg-[#252B36]">
              <div className="text-[10px] text-[#E8E5DC]/65 uppercase">Energia</div>
              <div className="font-mono-num text-xs font-bold text-[#39A879]">{Math.round(playerEnergy)}%</div>
            </div>
            <div className="p-2 rounded-lg bg-[#252B36]">
              <div className="text-[10px] text-[#E8E5DC]/65 uppercase">Saúde</div>
              <div className="font-mono-num text-xs font-bold text-[#E05A47]">{Math.round(playerHealth)}%</div>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onDecide('flee')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-xs hover:bg-[#f7d054] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Footprints className="w-4 h-4" />
                Fugir para Avenida Iluminada
              </span>
              <span className="text-[11px] font-semibold opacity-80">-16 Energia</span>
            </button>

            <button
              type="button"
              onClick={() => onDecide('call_police')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#252B36] text-[#E8E5DC] border border-[#4AAEE8]/45 font-semibold text-xs hover:border-[#4AAEE8] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Siren className="w-4 h-4 text-[#4AAEE8]" />
                {encounter.canCallPolice ? 'Chamar Polícia Comunitária' : 'Pedir Ajuda aos Vizinhos'}
              </span>
              <span className="text-[11px] text-[#4AAEE8]">+Reputação</span>
            </button>

            <button
              type="button"
              onClick={() => onDecide('defend')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#252B36] text-[#E8E5DC] border border-[#39A879]/40 font-semibold text-xs hover:border-[#39A879] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#39A879]" />
                Enfrentar & Defender Bens
              </span>
              <span className="text-[11px] text-[#E8E5DC]/70">Requer 45% Saúde</span>
            </button>

            <button
              type="button"
              onClick={() => onDecide('comply')}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#2A1D20] text-[#E8E5DC] border border-[#E05A47]/40 font-semibold text-xs hover:border-[#E05A47] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <HandCoins className="w-4 h-4 text-[#E05A47]" />
                Entregar bens (Denunciar depois na Esquadra)
              </span>
              <span className="text-[11px] text-[#E05A47]">Seguro</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#E8E5DC]/65 pt-1">
            <AlertTriangle className="w-3.5 h-3.5 text-[#F4C430] shrink-0" />
            <span>Protecção anti-abuso activa: após este evento ficas imune a novos assaltos por 90s.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
