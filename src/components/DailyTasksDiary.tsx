import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, ClipboardList, Sparkles, Target } from 'lucide-react';
import { ensureDailyTasksForDay } from '../game/dailyTasks';
import type { GameState } from '../game/types';

interface DailyTasksDiaryProps {
  gameState: GameState;
}

export function DailyTasksDiary({ gameState }: DailyTasksDiaryProps) {
  const [activeTab, setActiveTab] = useState<'daily' | 'objectives'>('daily');
  const [collapsedDesktop, setCollapsedDesktop] = useState(false);
  const [expandedMobile, setExpandedMobile] = useState(false);

  const synced = ensureDailyTasksForDay(gameState);
  const dailyTasks = synced.dailyTasks;
  const dailyDone = dailyTasks.filter((t) => t.completed).length;
  const objDone = gameState.objectives.filter((o) => o.completed).length;

  return (
    <section
      aria-label="Diário de Tarefas"
      data-testid="daily-tasks-diary"
      className="bg-[#17191F]/95 border border-[#F4C430]/35 rounded-xl px-3 py-2 shadow-lg"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <ClipboardList className="w-3.5 h-3.5 text-[#F4C430] shrink-0" />
          <h2 className="text-[11px] font-display font-bold uppercase tracking-wider text-[#F4C430] truncate">
            Diário de Tarefas
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#252B36] text-[#E8E5DC]/90">
            {activeTab === 'daily'
              ? `Dia ${gameState.dayCount} · ${dailyDone}/${dailyTasks.length}`
              : `${objDone}/${gameState.objectives.length}`}
          </span>
          <button
            type="button"
            aria-label={collapsedDesktop ? 'Expandir Diário de Tarefas' : 'Minimizar Diário de Tarefas'}
            onClick={() => setCollapsedDesktop((c) => !c)}
            className="hidden sm:inline-flex p-0.5 rounded text-[#E8E5DC]/70 hover:text-[#F4C430] cursor-pointer"
          >
            {collapsedDesktop ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            aria-label={expandedMobile ? 'Fechar Diário de Tarefas' : 'Abrir Diário de Tarefas'}
            onClick={() => setExpandedMobile((e) => !e)}
            className="sm:hidden inline-flex p-0.5 rounded text-[#E8E5DC]/70 hover:text-[#F4C430] cursor-pointer"
          >
            {expandedMobile ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Body: visible by default on >=sm unless minimized, toggled on <sm */}
      <div className={`${expandedMobile ? 'block' : 'hidden'} ${collapsedDesktop ? 'sm:hidden' : 'sm:block'} mt-2 space-y-1.5`}>
        {/* Mode Tabs */}
        <div role="tablist" aria-label="Separadores do Diário" className="grid grid-cols-2 gap-1 bg-[#111319] p-0.5 rounded-lg border border-[#E8E5DC]/10">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'daily'}
            onClick={() => setActiveTab('daily')}
            className={`inline-flex items-center justify-center gap-1 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
              activeTab === 'daily'
                ? 'bg-[#F4C430] text-[#17191F]'
                : 'text-[#E8E5DC]/75 hover:text-[#F4C430]'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Diárias ({dailyDone}/{dailyTasks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'objectives'}
            onClick={() => setActiveTab('objectives')}
            className={`inline-flex items-center justify-center gap-1 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
              activeTab === 'objectives'
                ? 'bg-[#39A879] text-[#17191F]'
                : 'text-[#E8E5DC]/75 hover:text-[#5CE0A8]'
            }`}
          >
            <Target className="w-3 h-3" />
            Objectivos ({objDone}/{gameState.objectives.length})
          </button>
        </div>

        {activeTab === 'daily' ? (
          <ul className="space-y-1.5" aria-label="Lista de tarefas diárias">
            {dailyTasks.map((task) => (
              <li
                key={task.id}
                data-completed={task.completed ? 'true' : 'false'}
                className={`rounded-lg border px-2 py-1.5 transition-colors ${
                  task.completed
                    ? 'bg-[#172821]/85 border-[#39A879]/45'
                    : 'bg-[#1F232D]/90 border-[#E8E5DC]/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    {task.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#5CE0A8] shrink-0 mt-0.5" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="w-3.5 h-3.5 rounded-full border border-[#F4C430]/75 flex items-center justify-center text-[9px] font-bold text-[#F4C430] shrink-0 mt-0.5"
                      >
                        !
                      </span>
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-[11px] font-semibold leading-tight ${
                          task.completed ? 'text-[#5CE0A8] line-through' : 'text-[#E8E5DC]'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="text-[10px] text-[#E8E5DC]/65 leading-snug mt-0.5">
                        {task.hint}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                      task.completed
                        ? 'bg-[#39A879]/25 text-[#5CE0A8]'
                        : 'bg-[#F4C430]/18 text-[#F4C430]'
                    }`}
                  >
                    +{task.xpReward} XP
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-1 max-h-36 overflow-y-auto yb-scroll pr-0.5" aria-label="Objectivos de carreira">
            {gameState.objectives.map((obj) => (
              <li
                key={obj.id}
                className={`text-[11px] flex items-center justify-between gap-1.5 leading-tight py-0.5 ${
                  obj.completed ? 'text-[#5CE0A8] line-through' : 'text-[#E8E5DC]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-[#F4C430] shrink-0">
                    {obj.completed ? '✓' : '•'}
                  </span>
                  <span className="truncate">{obj.title}</span>
                </span>
                <span className="font-mono-num text-[9px] text-[#E8E5DC]/60 shrink-0">
                  +{obj.rewardKz} Kz
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
