import { BookOpen, Cloud, Compass, LogOut, Play, RotateCcw, UserPlus } from 'lucide-react';
import { YellowBridgethLogo } from './YellowBridgethLogo';

interface TitleScreenProps {
  hasSavedGame: boolean;
  savedSummary?: { name: string; regionLabel: string; moneyKz: string } | null;
  cloudUser?: { uid: string; displayName: string | null } | null;
  cloudBusy?: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenCreator: () => void;
  onOpenExplore: () => void;
  onOpenCodex: () => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
}

export function TitleScreen({
  hasSavedGame,
  savedSummary,
  cloudUser,
  cloudBusy = false,
  onNewGame,
  onContinue,
  onOpenCreator,
  onOpenExplore,
  onOpenCodex,
  onGoogleSignIn,
  onGoogleSignOut,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Subtle left-side scrim for crisp typography legibility over 3D world */}
      <div
        aria-hidden="true"
        className="fixed inset-y-0 left-0 w-full md:w-[540px] bg-gradient-to-r from-[#17191F]/88 via-[#17191F]/58 to-transparent pointer-events-none"
      />

      {/* Top Row: Title Emblem & Region Tag */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="pointer-events-auto max-w-md">
          <YellowBridgethLogo />
          <p className="mt-2 font-display text-lg md:text-xl font-bold tracking-tight text-[#E8E5DC] hud-text-stroke">
            A TUA VIDA. AS TUAS ESCOLHAS. A TUA HISTÓRIA.
          </p>
          <p className="mt-2 text-sm text-[#E8E5DC]/90 max-w-sm leading-relaxed hud-text-stroke">
            Simulador de vida em mundo aberto 3D ambientado em Angola. Explora Viana, Cazenga, Ilha de Luanda, Young Fine Street e Huambo, entra em edifícios, alterna para vista de cima estilo Sims e constrói a tua história online.
          </p>
        </div>

        <div className="hidden md:flex flex-col items-end gap-2 pointer-events-auto">
          <div className="bg-[#17191F]/88 border border-[#F4C430]/35 rounded-xl px-4 py-2.5 text-right">
            <div className="text-[11px] uppercase tracking-wider text-[#F4C430] font-semibold">
              Cenário Activo em Tempo Real
            </div>
            <div className="text-sm font-semibold text-[#E8E5DC]">
              Luanda · Bairro de Viana (16:20)
            </div>
          </div>
        </div>
      </div>

      {/* Middle-Left: Focused Primary Menu Actions */}
      <div className="relative z-10 pointer-events-auto max-w-xs flex flex-col gap-2.5 my-auto">
        {hasSavedGame && savedSummary ? (
          <>
            <button
              type="button"
              data-start="true"
              onClick={onContinue}
              className="w-full flex items-center justify-between px-5 py-3.5 rounded-xl bg-[#F4C430] text-[#17191F] font-display font-extrabold text-base hover:bg-[#f7d054] active:scale-[0.99] transition-transform shadow-lg focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Play className="w-5 h-5 fill-current" />
                Continuar Vida
              </span>
              <span className="text-xs font-mono-num font-bold opacity-85">
                {savedSummary.moneyKz}
              </span>
            </button>
            <div className="text-xs text-[#E8E5DC]/85 px-1 -mt-1 mb-1">
              {savedSummary.name} · {savedSummary.regionLabel}
            </div>
            <button
              type="button"
              onClick={onNewGame}
              className="w-full flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#252B36]/92 text-[#E8E5DC] border border-[#E8E5DC]/20 font-semibold text-sm hover:border-[#F4C430]/60 hover:bg-[#2d3543] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#F4C430]" />
              Novo Jogo
            </button>
          </>
        ) : (
          <button
            type="button"
            data-start="true"
            onClick={onNewGame}
            className="w-full flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-[#F4C430] text-[#17191F] font-display font-extrabold text-lg hover:bg-[#f7d054] active:scale-[0.99] transition-transform shadow-lg focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            Entrar em Viana (Novo Jogo)
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCreator}
          className="w-full flex items-center gap-2.5 px-5 py-3 rounded-xl bg-[#17191F]/88 text-[#E8E5DC] border border-[#E8E5DC]/20 font-semibold text-sm hover:border-[#F4C430]/60 hover:bg-[#252B36] transition-colors cursor-pointer"
        >
          <UserPlus className="w-4 h-4 text-[#F4C430]" />
          Criar Personagem 3D
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onOpenExplore}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#17191F]/88 text-[#E8E5DC] border border-[#E8E5DC]/18 font-medium text-xs hover:border-[#39A879]/70 transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-[#39A879]" />
            Explorar Angola
          </button>
          <button
            type="button"
            onClick={onOpenCodex}
            className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#17191F]/88 text-[#E8E5DC] border border-[#E8E5DC]/18 font-medium text-xs hover:border-[#F4C430]/60 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[#F4C430]" />
            GDD & Docs
          </button>
        </div>

        {/* Cloud Save & Google Sign-In */}
        {cloudUser ? (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#17191F]/92 border border-[#39A879]/50 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#5CE0A8] font-semibold truncate">
              <Cloud className="w-4 h-4 shrink-0" />
              <span className="truncate">Nuvem: {cloudUser.displayName ?? 'Conta Ligada'}</span>
            </span>
            <button
              type="button"
              onClick={onGoogleSignOut}
              disabled={cloudBusy}
              aria-label="Terminar sessão Google"
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#252B36] text-[#E8E5DC]/80 hover:text-[#F4C430] cursor-pointer shrink-0"
            >
              <LogOut className="w-3 h-3" />
              Sair
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={cloudBusy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#17191F]/88 text-[#E8E5DC] border border-[#4AAEE8]/45 font-semibold text-xs hover:border-[#4AAEE8] hover:bg-[#252B36] transition-colors cursor-pointer"
          >
            <Cloud className="w-4 h-4 text-[#4AAEE8]" />
            {cloudBusy ? 'A sincronizar...' : 'Entrar com Google (Guardar na Nuvem)'}
          </button>
        )}
      </div>

      {/* Bottom Safe Margin: Flat inline control hints */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#E8E5DC]/85 hud-text-stroke">
        <span>
          WASD ou Clique no Chão · Shift Correr · V Vista de Cima (Sims) · E Interagir/Entrar · F Veículo · Esc Pausa
        </span>
        <span className="text-[#F4C430] font-semibold">
          Prime Enter para começar
        </span>
      </div>
    </div>
  );
}
