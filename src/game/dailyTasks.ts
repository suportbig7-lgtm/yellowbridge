import type { DailyTaskItem, DailyTaskKind, GameState } from './types';

export interface DailyTaskTemplate {
  kind: DailyTaskKind;
  title: string;
  hint: string;
  xpReward: number;
}

export const DAILY_TASK_POOL: ReadonlyArray<DailyTaskTemplate> = [
  {
    kind: 'visit_market',
    title: 'Visitar o mercado',
    hint: 'Entra ou compra algo no Mercado ou Restaurante',
    xpReward: 25,
  },
  {
    kind: 'socialize',
    title: 'Socializar com um vizinho',
    hint: 'Conversa com um morador ou via Socializar',
    xpReward: 25,
  },
  {
    kind: 'listen_young_fine',
    title: 'Ouvir Young Fine em directo',
    hint: 'Ouve no Palco, na Rádio Luanda ou a conduzir',
    xpReward: 20,
  },
  {
    kind: 'work_shift',
    title: 'Completar um turno de trabalho',
    hint: 'Trabalha na Oficina, Mercado ou Cooperativa',
    xpReward: 35,
  },
  {
    kind: 'study_course',
    title: 'Estudar no Centro de Formação',
    hint: 'Inscreve-te num curso para subir habilidades',
    xpReward: 30,
  },
  {
    kind: 'caop_or_zungueira',
    title: 'Apoiar o comércio de rua',
    hint: 'Compra a uma Zungueira ou negocia na CAOP',
    xpReward: 30,
  },
  {
    kind: 'rest_seat',
    title: 'Descansar num banco ou em casa',
    hint: 'Senta-te num banco [C] ou descansa em casa',
    xpReward: 20,
  },
];

export function xpNeededForNextLevel(level: number): number {
  return Math.max(100, level * 120);
}

export function applyXpGain(
  level: number,
  xp: number,
  gainXp: number
): { level: number; xp: number; leveledUp: boolean } {
  let curLevel = Math.max(1, level);
  let curXp = Math.max(0, xp) + Math.max(0, Math.round(gainXp));
  let leveledUp = false;
  while (curXp >= xpNeededForNextLevel(curLevel)) {
    curXp -= xpNeededForNextLevel(curLevel);
    curLevel += 1;
    leveledUp = true;
  }
  return { level: curLevel, xp: curXp, leveledUp };
}

export function generateDailyTasksForDay(dayCount: number): DailyTaskItem[] {
  const safeDay = Math.max(1, Math.trunc(dayCount));
  const len = DAILY_TASK_POOL.length;

  // Day 1 guarantees "Visitar o mercado" & "Socializar com um vizinho" + "Ouvir Young Fine"
  const indices =
    safeDay === 1
      ? [0, 1, 2]
      : [
          ((safeDay - 1) * 2) % len,
          ((safeDay - 1) * 2 + 1) % len,
          ((safeDay - 1) * 2 + 3) % len,
        ];

  return indices.map((poolIdx) => {
    const tpl = DAILY_TASK_POOL[poolIdx];
    return {
      id: `daily_${safeDay}_${tpl.kind}`,
      day: safeDay,
      kind: tpl.kind,
      title: tpl.title,
      hint: tpl.hint,
      xpReward: tpl.xpReward,
      completed: false,
    };
  });
}

export function ensureDailyTasksForDay(state: GameState): GameState {
  const current = Array.isArray(state.dailyTasks) ? state.dailyTasks : [];
  if (current.length > 0 && current[0].day === state.dayCount) {
    return state;
  }
  return {
    ...state,
    dailyTasks: generateDailyTasksForDay(state.dayCount),
  };
}

export function completeDailyTask(
  state: GameState,
  kind: DailyTaskKind
): {
  state: GameState;
  completedTask: DailyTaskItem | null;
  leveledUp: boolean;
} {
  const synced = ensureDailyTasksForDay(state);
  const target = synced.dailyTasks.find((t) => t.kind === kind && !t.completed);
  if (!target) {
    return { state: synced, completedTask: null, leveledUp: false };
  }

  const nextTasks = synced.dailyTasks.map((t) =>
    t.id === target.id ? { ...t, completed: true } : t
  );
  const prog = applyXpGain(synced.level, synced.xp, target.xpReward);

  return {
    state: {
      ...synced,
      dailyTasks: nextTasks,
      level: prog.level,
      xp: prog.xp,
    },
    completedTask: { ...target, completed: true },
    leveledUp: prog.leveledUp,
  };
}
