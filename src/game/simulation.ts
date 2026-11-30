import {
  COLLECTIBLE_POINTS,
  COURSES,
  HOSPITAL_SERVICES,
  HOUSING_LEVELS,
  JOBS,
  REGION_META,
  RESTRICTED_VEND_ZONES,
  SECURITY_ZONES,
} from './constants';
import {
  applyXpGain,
  completeDailyTask,
  ensureDailyTasksForDay,
  generateDailyTasksForDay,
  xpNeededForNextLevel,
} from './dailyTasks';
import type {
  AABBCollider,
  CatalogItem,
  CollectiblePoint,
  CrimeIncident,
  CriminalEncounter,
  DailyTaskKind,
  GameState,
  InteractablePoint,
  ObjectiveItem,
  P2PTradeSettlement,
  PlayerNeeds,
  RegionId,
  RestrictedVendZone,
  SecurityLevel,
} from './types';

export {
  applyXpGain,
  completeDailyTask,
  ensureDailyTasksForDay,
  generateDailyTasksForDay,
  xpNeededForNextLevel,
};

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function formatKwanza(amount: number): string {
  const rounded = Math.round(amount);
  return `${rounded.toLocaleString('pt-PT')} Kz`;
}

export function formatGameClock(totalMinutes: number): string {
  const mins = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type DayPhase = 'Manhã' | 'Meio-dia' | 'Fim de tarde' | 'Noite';

export function getDayPhase(totalMinutes: number): DayPhase {
  const mins = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  if (mins >= 360 && mins < 660) return 'Manhã';
  if (mins >= 660 && mins < 930) return 'Meio-dia';
  if (mins >= 930 && mins < 1140) return 'Fim de tarde';
  return 'Noite';
}

export function isNightHours(totalMinutes: number): boolean {
  const mins = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  return mins >= 18 * 60 + 30 || mins < 6 * 60;
}

export function withDailyTask(outcome: ActionOutcome, kind: DailyTaskKind): ActionOutcome {
  if (!outcome.ok) return outcome;
  const daily = completeDailyTask(outcome.state, kind);
  if (!daily.completedTask) {
    return {
      ...outcome,
      state: daily.state,
    };
  }
  const extra = ` · Tarefa diária "${daily.completedTask.title}" (+${daily.completedTask.xpReward} XP${
    daily.leveledUp ? ` · Subiste para Nível ${daily.state.level}!` : ''
  })`;
  return {
    ...outcome,
    message: `${outcome.message}${extra}`,
    state: daily.state,
  };
}

export function triggerDailyTask(state: GameState, kind: DailyTaskKind): ActionOutcome {
  const daily = completeDailyTask(state, kind);
  if (!daily.completedTask) {
    return { ok: false, message: '', state: daily.state };
  }
  return {
    ok: true,
    message: `Tarefa diária concluída: ${daily.completedTask.title} (+${daily.completedTask.xpReward} XP${
      daily.leveledUp ? ` · Nível ${daily.state.level}!` : ''
    })`,
    state: daily.state,
  };
}

export function stepNeeds(
  needs: PlayerNeeds,
  dtMinutes: number,
  isSprinting: boolean,
  isDriving: boolean
): PlayerNeeds {
  const activityMult = isSprinting ? 1.8 : isDriving ? 0.85 : 1.0;
  const hunger = clamp(needs.hunger - dtMinutes * 0.085 * activityMult, 0, 100);
  const thirst = clamp(needs.thirst - dtMinutes * 0.115 * activityMult, 0, 100);
  const energy = clamp(needs.energy - dtMinutes * 0.075 * activityMult, 0, 100);
  const hygiene = clamp(needs.hygiene - dtMinutes * 0.04, 0, 100);
  const social = clamp(needs.social - dtMinutes * 0.035, 0, 100);

  let health = needs.health;
  if (hunger <= 5 || thirst <= 5) {
    health = clamp(health - dtMinutes * 0.25, 10, 100);
  } else if (hunger > 50 && thirst > 50 && energy > 30) {
    health = clamp(health + dtMinutes * 0.08, 0, 100);
  }

  return { hunger, thirst, energy, hygiene, social, health };
}

function completeObjective(
  objectives: ObjectiveItem[],
  id: string
): { objectives: ObjectiveItem[]; bonusKz: number } {
  let bonusKz = 0;
  const next = objectives.map((obj) => {
    if (obj.id === id && !obj.completed) {
      bonusKz += obj.rewardKz;
      return { ...obj, completed: true };
    }
    return obj;
  });
  return { objectives: next, bonusKz };
}

export interface ActionOutcome {
  ok: boolean;
  message: string;
  state: GameState;
}

export function performWorkShift(state: GameState, jobId: string): ActionOutcome {
  const job = JOBS.find((j) => j.id === jobId);
  if (!job) {
    return { ok: false, message: 'Emprego não encontrado.', state };
  }
  const skillLevel = state.skills[job.skillKey];
  if (skillLevel < job.requiredSkillLevel) {
    return {
      ok: false,
      message: `Requer nível ${job.requiredSkillLevel} em ${job.skillKey}. Estuda primeiro no Centro de Formação.`,
      state,
    };
  }
  if (state.needs.energy < job.energyCost) {
    return {
      ok: false,
      message: 'Energia insuficiente. Descansa em casa ou compra uma refeição.',
      state,
    };
  }
  if (state.needs.hunger < job.hungerCost || state.needs.thirst < job.thirstCost) {
    return {
      ok: false,
      message: 'Fome ou sede excessiva para trabalhar. Alimenta-te primeiro!',
      state,
    };
  }

  const skillBonus = Math.round((skillLevel - 1) * 0.18 * job.payKz);
  const totalPay = job.payKz + skillBonus;
  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_job');
  const prog = applyXpGain(state.level, state.xp, 35);

  const nextTime = (state.timeOfDayMinutes + 120) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 120 >= 1440 ? 1 : 0;

  return withDailyTask(
    {
      ok: true,
      message: `Turno concluído em ${job.locationName}! Recebeste ${formatKwanza(totalPay)}${
        bonusKz > 0 ? ` (+${formatKwanza(bonusKz)} bónus de objectivo!)` : ''
      }${prog.leveledUp ? ` · Subiste para Nível ${prog.level}!` : '.'}`,
      state: ensureDailyTasksForDay({
        ...state,
        moneyKz: state.moneyKz + totalPay + bonusKz,
        level: prog.level,
        xp: prog.xp,
        communityRep: state.communityRep + 2,
        needs: {
          ...state.needs,
          energy: clamp(state.needs.energy - job.energyCost, 0, 100),
          hunger: clamp(state.needs.hunger - job.hungerCost, 0, 100),
          thirst: clamp(state.needs.thirst - job.thirstCost, 0, 100),
          hygiene: clamp(state.needs.hygiene - 10, 0, 100),
        },
        objectives,
        timeOfDayMinutes: nextTime,
        dayCount: state.dayCount + wrappedDay,
      }),
    },
    'work_shift'
  );
}

export function buyItem(state: GameState, item: CatalogItem, consumeNow = false): ActionOutcome {
  if (state.moneyKz < item.priceKz) {
    return {
      ok: false,
      message: `Saldo insuficiente. Precisas de ${formatKwanza(item.priceKz)}.`,
      state,
    };
  }

  if (consumeNow) {
    const nextNeeds: PlayerNeeds = {
      hunger: clamp(state.needs.hunger + (item.hungerRestore ?? 0), 0, 100),
      thirst: clamp(state.needs.thirst + (item.thirstRestore ?? 0), 0, 100),
      energy: clamp(state.needs.energy + (item.energyRestore ?? 0), 0, 100),
      health: clamp(state.needs.health + (item.healthRestore ?? 0), 0, 100),
      hygiene: state.needs.hygiene,
      social: state.needs.social,
    };
    return withDailyTask(
      {
        ok: true,
        message: `Consumiste ${item.name} por ${formatKwanza(item.priceKz)}.`,
        state: {
          ...state,
          moneyKz: state.moneyKz - item.priceKz,
          needs: nextNeeds,
        },
      },
      'visit_market'
    );
  }

  const existing = state.inventory.find((i) => i.id === item.id);
  const inventory = existing
    ? state.inventory.map((i) => (i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i))
    : [
        ...state.inventory,
        {
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: 1,
          priceKz: item.priceKz,
          resaleKz: item.resaleKz,
          isRisky: item.isRisky,
          rarity: item.rarity,
          hungerRestore: item.hungerRestore,
          thirstRestore: item.thirstRestore,
          energyRestore: item.energyRestore,
          healthRestore: item.healthRestore,
        },
      ];

  return withDailyTask(
    {
      ok: true,
      message: `Compraste ${item.name} (${formatKwanza(item.priceKz)}). Guardado na mochila.`,
      state: {
        ...state,
        moneyKz: state.moneyKz - item.priceKz,
        inventory,
      },
    },
    'visit_market'
  );
}

export function useInventoryItem(state: GameState, itemId: string): ActionOutcome {
  const item = state.inventory.find((i) => i.id === itemId);
  if (!item || item.quantity <= 0) {
    return { ok: false, message: 'Item não disponível na mochila.', state };
  }
  if (item.category === 'collectible') {
    return {
      ok: false,
      message: `${item.name} é um item coleccionável/raro. Podes vendê-lo ou entregá-lo na Esquadra.`,
      state,
    };
  }

  const nextInventory = state.inventory
    .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
    .filter((i) => i.quantity > 0);

  return {
    ok: true,
    message: `Usaste ${item.name}.`,
    state: {
      ...state,
      inventory: nextInventory,
      needs: {
        ...state.needs,
        hunger: clamp(state.needs.hunger + (item.hungerRestore ?? 0), 0, 100),
        thirst: clamp(state.needs.thirst + (item.thirstRestore ?? 0), 0, 100),
        energy: clamp(state.needs.energy + (item.energyRestore ?? 0), 0, 100),
        health: clamp(state.needs.health + (item.healthRestore ?? 0), 0, 100),
      },
    },
  };
}

export function sellCollectibleItem(state: GameState, itemId: string): ActionOutcome {
  const item = state.inventory.find((i) => i.id === itemId);
  if (!item || item.quantity <= 0 || item.category !== 'collectible') {
    return { ok: false, message: 'Objecto coleccionável não encontrado na mochila.', state };
  }
  const nextInventory = state.inventory
    .map((i) => (i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i))
    .filter((i) => i.quantity > 0);
  const prog = applyXpGain(state.level, state.xp, 18);

  return {
    ok: true,
    message: `Vendeste ${item.name} por ${formatKwanza(item.priceKz)}!`,
    state: {
      ...state,
      moneyKz: state.moneyKz + item.priceKz,
      level: prog.level,
      xp: prog.xp,
      inventory: nextInventory,
    },
  };
}

export function studyCourse(state: GameState, courseId: string): ActionOutcome {
  const course = COURSES.find((c) => c.id === courseId);
  if (!course) {
    return { ok: false, message: 'Curso não encontrado.', state };
  }
  if (state.moneyKz < course.feeKz) {
    return {
      ok: false,
      message: `Propina de ${formatKwanza(course.feeKz)} excede o teu saldo actual.`,
      state,
    };
  }
  if (state.needs.energy < course.energyCost) {
    return {
      ok: false,
      message: 'Precisas de mais energia para assistir à aula.',
      state,
    };
  }

  const nextSkill = Math.min(5, state.skills[course.skillKey] + course.gainLevels);
  if (nextSkill === state.skills[course.skillKey]) {
    return { ok: false, message: 'Já atingiste o nível máximo nesta área!', state };
  }

  const prog = applyXpGain(state.level, state.xp, 30);

  return withDailyTask(
    {
      ok: true,
      message: `Formação concluída: ${course.title}! Nível de ${course.skillKey} subiu para ${nextSkill}.`,
      state: {
        ...state,
        moneyKz: state.moneyKz - course.feeKz,
        level: prog.level,
        xp: prog.xp,
        needs: {
          ...state.needs,
          energy: clamp(state.needs.energy - course.energyCost, 0, 100),
        },
        skills: {
          ...state.skills,
          [course.skillKey]: nextSkill,
        },
        timeOfDayMinutes: (state.timeOfDayMinutes + 90) % 1440,
      },
    },
    'study_course'
  );
}

export function restAtHome(state: GameState): ActionOutcome {
  const levelInfo = HOUSING_LEVELS.find((h) => h.level === state.housingLevel) ?? HOUSING_LEVELS[0];
  const nextTime = (state.timeOfDayMinutes + 360) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 360 >= 1440 ? 1 : 0;

  return withDailyTask(
    {
      ok: true,
      message: `Descansaste em ${levelInfo.name}. Energia e conforto renovados!`,
      state: ensureDailyTasksForDay({
        ...state,
        needs: {
          ...state.needs,
          energy: clamp(state.needs.energy + levelInfo.energyBonus, 0, 100),
          hygiene: clamp(state.needs.hygiene + 35, 0, 100),
          health: clamp(state.needs.health + 15, 0, 100),
        },
        timeOfDayMinutes: nextTime,
        dayCount: state.dayCount + wrappedDay,
      }),
    },
    'rest_seat'
  );
}

export function cookAtHome(state: GameState): ActionOutcome {
  if (state.needs.energy < 8) {
    return {
      ok: false,
      message: 'Estás demasiado cansado para cozinhar. Descansa primeiro na cama!',
      state,
    };
  }
  const prog = applyXpGain(state.level, state.xp, 12);
  const nextTime = (state.timeOfDayMinutes + 30) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 30 >= 1440 ? 1 : 0;

  return {
    ok: true,
    message: 'Preparaste um prato caseiro quentinho (+38 Fome · +12 Energia · +12 XP)!',
    state: {
      ...state,
      level: prog.level,
      xp: prog.xp,
      needs: {
        ...state.needs,
        hunger: clamp(state.needs.hunger + 38, 0, 100),
        energy: clamp(state.needs.energy + 12, 0, 100),
        hygiene: clamp(state.needs.hygiene - 4, 0, 100),
      },
      timeOfDayMinutes: nextTime,
      dayCount: state.dayCount + wrappedDay,
    },
  };
}

export function showerAtHome(state: GameState): ActionOutcome {
  const nextTime = (state.timeOfDayMinutes + 15) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 15 >= 1440 ? 1 : 0;

  return {
    ok: true,
    message: 'Tomaste um duche refrescante em casa (+55 Higiene · +10 Energia · +5 Saúde)!',
    state: {
      ...state,
      needs: {
        ...state.needs,
        hygiene: clamp(state.needs.hygiene + 55, 0, 100),
        energy: clamp(state.needs.energy + 10, 0, 100),
        health: clamp(state.needs.health + 5, 0, 100),
      },
      timeOfDayMinutes: nextTime,
      dayCount: state.dayCount + wrappedDay,
    },
  };
}

export function visitHospital(state: GameState, serviceId: string): ActionOutcome {
  const service = HOSPITAL_SERVICES.find((s) => s.id === serviceId);
  if (!service) {
    return { ok: false, message: 'Serviço clínico não encontrado.', state };
  }
  if (state.moneyKz < service.costKz) {
    return {
      ok: false,
      message: `Saldo insuficiente. Esta consulta custa ${formatKwanza(service.costKz)}.`,
      state,
    };
  }
  const nextTime = (state.timeOfDayMinutes + 45) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 45 >= 1440 ? 1 : 0;
  const prog = applyXpGain(state.level, state.xp, 15);

  return {
    ok: true,
    message: `${service.title} concluída! Saúde restaurada (+${service.healthRestore} Saúde · +${service.energyRestore} Energia).`,
    state: {
      ...state,
      moneyKz: state.moneyKz - service.costKz,
      level: prog.level,
      xp: prog.xp,
      needs: {
        ...state.needs,
        health: clamp(state.needs.health + service.healthRestore, 0, 100),
        energy: clamp(state.needs.energy + service.energyRestore, 0, 100),
        hygiene: clamp(state.needs.hygiene + service.hygieneRestore, 0, 100),
      },
      timeOfDayMinutes: nextTime,
      dayCount: state.dayCount + wrappedDay,
    },
  };
}

export function recordStudioTrack(state: GameState): ActionOutcome {
  if (state.needs.energy < 18 || state.needs.thirst < 10) {
    return {
      ok: false,
      message: 'Precisas de pelo menos 18 Energia e 10 Sede para gravar uma faixa no estúdio!',
      state,
    };
  }
  const royaltyKz = 4500 + (state.skills.cultura - 1) * 1200;
  const prog = applyXpGain(state.level, state.xp, 35);
  const nextTime = (state.timeOfDayMinutes + 90) % 1440;
  const wrappedDay = state.timeOfDayMinutes + 90 >= 1440 ? 1 : 0;

  return {
    ok: true,
    message: `Faixa gravada no Estúdio Young Fine! +${formatKwanza(royaltyKz)} · +35 XP · +5 Reputação`,
    state: {
      ...state,
      moneyKz: state.moneyKz + royaltyKz,
      level: prog.level,
      xp: prog.xp,
      communityRep: state.communityRep + 5,
      needs: {
        ...state.needs,
        energy: clamp(state.needs.energy - 18, 0, 100),
        thirst: clamp(state.needs.thirst - 8, 0, 100),
        social: clamp(state.needs.social + 15, 0, 100),
      },
      timeOfDayMinutes: nextTime,
      dayCount: state.dayCount + wrappedDay,
    },
  };
}

export function upgradeHousing(state: GameState): ActionOutcome {
  const nextLevel = HOUSING_LEVELS.find((h) => h.level === state.housingLevel + 1);
  if (!nextLevel) {
    return { ok: false, message: 'A tua habitação já está no nível máximo contemporâneo!', state };
  }
  if (state.moneyKz < nextLevel.costKz) {
    return {
      ok: false,
      message: `Precisas de ${formatKwanza(nextLevel.costKz)} para construir: ${nextLevel.name}.`,
      state,
    };
  }

  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_house');
  const prog = applyXpGain(state.level, state.xp, 55);

  return {
    ok: true,
    message: `Obra concluída! A tua casa evoluiu para ${nextLevel.name}${
      bonusKz > 0 ? ` (+${formatKwanza(bonusKz)} bónus!)` : ''
    }.`,
    state: {
      ...state,
      moneyKz: state.moneyKz - nextLevel.costKz + bonusKz,
      level: prog.level,
      xp: prog.xp,
      housingLevel: nextLevel.level,
      objectives,
    },
  };
}

export function socializeWithNPC(state: GameState, npcId: string, npcName: string): ActionOutcome {
  const current = state.friendships[npcId] ?? 0;
  const nextFriendship = Math.min(100, current + 20);
  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_social');
  const prog = applyXpGain(state.level, state.xp, 15);

  return withDailyTask(
    {
      ok: true,
      message: `Conversaste com ${npcName} (Amizade ${nextFriendship}/100)${
        bonusKz > 0 ? ` · +${formatKwanza(bonusKz)}!` : '.'
      }`,
      state: {
        ...state,
        moneyKz: state.moneyKz + bonusKz,
        level: prog.level,
        xp: prog.xp,
        friendships: {
          ...state.friendships,
          [npcId]: nextFriendship,
        },
        needs: {
          ...state.needs,
          social: clamp(state.needs.social + 22, 0, 100),
        },
        objectives,
      },
    },
    'socialize'
  );
}

export function travelToRegion(state: GameState, targetRegion: RegionId): ActionOutcome {
  if (state.region === targetRegion) {
    return { ok: false, message: 'Já te encontras nesta região.', state };
  }
  const visited = state.visitedRegions.includes(targetRegion)
    ? state.visitedRegions
    : [...state.visitedRegions, targetRegion];

  let objectives = state.objectives;
  let bonusKz = 0;
  if (visited.includes('viana') && visited.includes('huambo')) {
    const res = completeObjective(state.objectives, 'obj_travel');
    objectives = res.objectives;
    bonusKz = res.bonusKz;
  }

  const spawnByRegion: Record<RegionId, { x: number; z: number; rotY: number }> = {
    viana: { x: 0, z: 4, rotY: Math.PI },
    cazenga: { x: 0, z: 4, rotY: Math.PI },
    ilha: { x: 0, z: 8, rotY: Math.PI },
    young_fine: { x: 0, z: 26, rotY: Math.PI },
    huambo: { x: 0, z: 6, rotY: Math.PI },
  };

  const prog = applyXpGain(state.level, state.xp, 20);
  const label = REGION_META[targetRegion].name;

  return {
    ok: true,
    message: `Viajaste para ${label}${bonusKz > 0 ? ` (+${formatKwanza(bonusKz)} bónus de exploração!)` : '.'}`,
    state: {
      ...state,
      region: targetRegion,
      visitedRegions: visited,
      moneyKz: state.moneyKz + bonusKz,
      level: prog.level,
      xp: prog.xp,
      objectives,
      playerPos: spawnByRegion[targetRegion],
    },
  };
}

// ============================================================
// Security, Crime, Nocturnal Exploration & Collectibles
// ============================================================

export function evaluateSecurityAtPosition(
  region: RegionId,
  x: number,
  z: number,
  timeOfDayMinutes: number
): { name: string; level: SecurityLevel; riskScore: number } {
  const zones = SECURITY_ZONES.filter((zone) => zone.region === region);
  let matched = zones[0];
  let bestDist = Infinity;

  for (const zone of zones) {
    const d = Math.hypot(zone.x - x, zone.z - z);
    if (d <= zone.radius && d < bestDist) {
      bestDist = d;
      matched = zone;
    }
  }

  if (!matched) {
    return { name: REGION_META[region].name, level: 'segura', riskScore: 0.1 };
  }

  const night = isNightHours(timeOfDayMinutes);
  let riskScore = matched.level === 'risco' ? 0.52 : matched.level === 'moderada' ? 0.28 : 0.08;
  if (night) riskScore += 0.34 * (1 - matched.streetLightCoverage);
  if (matched.hasPolicePatrol) riskScore = Math.max(0.04, riskScore - 0.18);
  riskScore = clamp(riskScore, 0, 1);

  const effectiveLevel: SecurityLevel =
    riskScore >= 0.55 ? 'risco' : riskScore >= 0.25 ? 'moderada' : 'segura';

  return {
    name: matched.name,
    level: effectiveLevel,
    riskScore,
  };
}

export const ROBBERY_COOLDOWN_MS = 90_000;

export function canTriggerRobbery(
  state: GameState,
  nowMs: number,
  riskScore: number
): boolean {
  if (riskScore < 0.48) return false;
  if (nowMs - state.lastRobberyTimeMs < ROBBERY_COOLDOWN_MS) return false;
  return true;
}

export type RobberyDecision = 'flee' | 'call_police' | 'defend' | 'comply';

export function resolveRobberyEncounter(
  state: GameState,
  encounter: CriminalEncounter,
  decision: RobberyDecision,
  nowMs: number
): ActionOutcome {
  if (decision === 'flee') {
    if (state.needs.energy < 16) {
      // Too tired to outrun -> falls back to partial loss
      const lost = Math.min(state.moneyKz, Math.round(encounter.demandKz * 0.6));
      const incident: CrimeIncident = {
        id: `inc_${nowMs}`,
        region: state.region,
        attackerName: encounter.npcName,
        stolenKz: lost,
        timestamp: nowMs,
        recovered: false,
      };
      return {
        ok: false,
        message: `Tentaste fugir sem energia suficiente! Perdeste ${formatKwanza(lost)}. Denuncia na Esquadra para recuperar.`,
        state: {
          ...state,
          moneyKz: state.moneyKz - lost,
          lastRobberyTimeMs: nowMs,
          pendingRecoveryIncident: incident,
          needs: { ...state.needs, energy: 0 },
        },
      };
    }

    const prog = applyXpGain(state.level, state.xp, 20);
    return {
      ok: true,
      message: `Fugiste a correr de ${encounter.npcName} em direcção à avenida iluminada! (+20 XP)`,
      state: {
        ...state,
        level: prog.level,
        xp: prog.xp,
        lastRobberyTimeMs: nowMs,
        needs: {
          ...state.needs,
          energy: clamp(state.needs.energy - 16, 0, 100),
        },
      },
    };
  }

  if (decision === 'call_police') {
    const prog = applyXpGain(state.level, state.xp, 25);
    return {
      ok: true,
      message: encounter.canCallPolice
        ? `Pediste ajuda e a Polícia Comunitária afugentou ${encounter.npcName}! (+10 Reputação)`
        : `Alertaste os vizinhos de ${encounter.zoneName} e ${encounter.npcName} recuou! (+10 Reputação)`,
      state: {
        ...state,
        level: prog.level,
        xp: prog.xp,
        communityRep: state.communityRep + 10,
        lastRobberyTimeMs: nowMs,
      },
    };
  }

  if (decision === 'defend') {
    if (state.needs.health < 45 || state.needs.energy < 20) {
      const lost = Math.min(state.moneyKz, encounter.demandKz);
      const incident: CrimeIncident = {
        id: `inc_${nowMs}`,
        region: state.region,
        attackerName: encounter.npcName,
        stolenKz: lost,
        timestamp: nowMs,
        recovered: false,
      };
      return {
        ok: false,
        message: `Estavas debilitado ao defender-te! ${encounter.npcName} levou ${formatKwanza(lost)}. Vai à Esquadra denunciar.`,
        state: {
          ...state,
          moneyKz: state.moneyKz - lost,
          lastRobberyTimeMs: nowMs,
          pendingRecoveryIncident: incident,
          needs: {
            ...state.needs,
            health: clamp(state.needs.health - 18, 10, 100),
            energy: clamp(state.needs.energy - 15, 0, 100),
          },
        },
      };
    }
    const prog = applyXpGain(state.level, state.xp, 35);
    return {
      ok: true,
      message: `Defendeste-te com firmeza contra ${encounter.npcName} e protegeste os teus bens! (+35 XP)`,
      state: {
        ...state,
        level: prog.level,
        xp: prog.xp,
        communityRep: state.communityRep + 5,
        lastRobberyTimeMs: nowMs,
        needs: {
          ...state.needs,
          health: clamp(state.needs.health - 10, 10, 100),
          energy: clamp(state.needs.energy - 18, 0, 100),
        },
      },
    };
  }

  // Comply: lose up to demandKz + optionally 1 non-food collectible
  const stolenKz = Math.min(state.moneyKz, encounter.demandKz);
  let stolenItemName: string | undefined;
  let nextInventory = state.inventory;
  const stealableIdx = state.inventory.findIndex((item) => item.quantity > 0);
  if (stealableIdx >= 0) {
    const targetItem = state.inventory[stealableIdx];
    stolenItemName = targetItem.name;
    nextInventory = state.inventory
      .map((it, idx) => (idx === stealableIdx ? { ...it, quantity: it.quantity - 1 } : it))
      .filter((it) => it.quantity > 0);
  }

  const incident: CrimeIncident = {
    id: `inc_${nowMs}`,
    region: state.region,
    attackerName: encounter.npcName,
    stolenKz,
    stolenItemName,
    timestamp: nowMs,
    recovered: false,
  };

  return {
    ok: true,
    message: `Entregaste ${formatKwanza(stolenKz)}${
      stolenItemName ? ` e ${stolenItemName}` : ''
    } para evitar confronto. Podes denunciar na Esquadra!`,
    state: {
      ...state,
      moneyKz: state.moneyKz - stolenKz,
      inventory: nextInventory,
      lastRobberyTimeMs: nowMs,
      pendingRecoveryIncident: incident,
    },
  };
}

export function collectWorldItem(state: GameState, collectibleId: string): ActionOutcome {
  const itemDef: CollectiblePoint | undefined = COLLECTIBLE_POINTS.find((c) => c.id === collectibleId);
  if (!itemDef) {
    return { ok: false, message: 'Objecto não encontrado.', state };
  }
  if (state.collectedIds.includes(collectibleId)) {
    return { ok: false, message: 'Já recolheste este objecto.', state };
  }

  const existing = state.inventory.find((i) => i.id === itemDef.itemId);
  const inventory = existing
    ? state.inventory.map((i) => (i.id === itemDef.itemId ? { ...i, quantity: i.quantity + 1 } : i))
    : [
        ...state.inventory,
        {
          id: itemDef.itemId,
          name: itemDef.name,
          category: 'collectible' as const,
          quantity: 1,
          priceKz: itemDef.valueKz,
          rarity: itemDef.rarity,
        },
      ];

  let objectives = state.objectives;
  let bonusKz = 0;
  if (itemDef.region === 'cazenga') {
    const res = completeObjective(objectives, 'obj_explore_cazenga');
    objectives = res.objectives;
    bonusKz = res.bonusKz;
  }

  const xpGain = itemDef.rarity === 'epico' ? 50 : itemDef.rarity === 'raro' ? 30 : 18;
  const prog = applyXpGain(state.level, state.xp, xpGain);

  return {
    ok: true,
    message: `Descobriste [${itemDef.rarity.toUpperCase()}]: ${itemDef.name} (valor ${formatKwanza(
      itemDef.valueKz
    )})${bonusKz > 0 ? ` · +${formatKwanza(bonusKz)} bónus!` : '.'}`,
    state: {
      ...state,
      moneyKz: state.moneyKz + bonusKz,
      level: prog.level,
      xp: prog.xp,
      inventory,
      collectedIds: [...state.collectedIds, collectibleId],
      objectives,
    },
  };
}

export function reportCrimeAndRecover(state: GameState): ActionOutcome {
  const inc = state.pendingRecoveryIncident;
  if (!inc || inc.recovered) {
    return {
      ok: false,
      message: 'Não tens ocorrências pendentes. As patrulhas agradecem a tua colaboração comunitária!',
      state: {
        ...state,
        communityRep: state.communityRep + 2,
      },
    };
  }

  const recoveredKz = inc.stolenKz + 1500;
  const prog = applyXpGain(state.level, state.xp, 40);

  return {
    ok: true,
    message: `Denúncia registada! A Polícia Comunitária recuperou ${formatKwanza(
      inc.stolenKz
    )} (+1 500 Kz apoio cívico) e aumentou a tua reputação!`,
    state: {
      ...state,
      moneyKz: state.moneyKz + recoveredKz,
      level: prog.level,
      xp: prog.xp,
      communityRep: state.communityRep + 15,
      pendingRecoveryIncident: null,
    },
  };
}

export function getCityCrimeMultiplier(region: RegionId): number {
  switch (region) {
    case 'cazenga':
      return 1.5;
    case 'viana':
      return 1.15;
    case 'young_fine':
      return 1.1;
    case 'ilha':
      return 1.0;
    case 'huambo':
      return 0.85;
  }
}

export function getTimeCrimeMultiplier(timeOfDayMinutes: number): {
  multiplier: number;
  isPostMidnight: boolean;
  label: string;
} {
  const mins = ((Math.floor(timeOfDayMinutes) % 1440) + 1440) % 1440;
  // From 00:00 onwards (00:00 - 05:59), robbery loss/cost is significantly higher
  if (mins >= 0 && mins < 6 * 60) {
    return {
      multiplier: 2.0,
      isPostMidnight: true,
      label: 'Madrugada (00h–06h · Risco Máximo 2.0×)',
    };
  }
  if (mins >= 18 * 60 + 30) {
    return {
      multiplier: 1.35,
      isPostMidnight: false,
      label: 'Noite (18h30–23h59 · 1.35×)',
    };
  }
  return {
    multiplier: 1.0,
    isPostMidnight: false,
    label: 'Dia (1.0×)',
  };
}

export function calculateScaledRobberyAmount(
  baseKz: number,
  region: RegionId,
  timeOfDayMinutes: number
): number {
  const cityMult = getCityCrimeMultiplier(region);
  const timeInfo = getTimeCrimeMultiplier(timeOfDayMinutes);
  return Math.round(baseKz * cityMult * timeInfo.multiplier);
}

/**
 * Executed automatically when a corner-lurking robber chases and physically reaches the player.
 */
export function executeAutomaticRobbery(
  state: GameState,
  attackerName: string,
  zoneName: string,
  nowMs: number,
  baseDemandKz = 2800
): ActionOutcome {
  const scaledDemand = calculateScaledRobberyAmount(baseDemandKz, state.region, state.timeOfDayMinutes);
  const timeInfo = getTimeCrimeMultiplier(state.timeOfDayMinutes);
  const stolenKz = Math.min(state.moneyKz, scaledDemand);

  // Prefer stealing collectibles first, otherwise any available item when caught
  let stolenItemName: string | undefined;
  let nextInventory = state.inventory;
  const collectibleIdx = state.inventory.findIndex(
    (item) => item.category === 'collectible' && item.quantity > 0
  );
  const fallbackIdx = state.inventory.findIndex((item) => item.quantity > 0);
  const targetIdx = collectibleIdx >= 0 ? collectibleIdx : fallbackIdx;

  if (targetIdx >= 0) {
    const targetItem = state.inventory[targetIdx];
    stolenItemName = targetItem.name;
    nextInventory = state.inventory
      .map((it, idx) => (idx === targetIdx ? { ...it, quantity: it.quantity - 1 } : it))
      .filter((it) => it.quantity > 0);
  }

  const incident: CrimeIncident = {
    id: `inc_${nowMs}`,
    region: state.region,
    attackerName,
    stolenKz,
    stolenItemName,
    timestamp: nowMs,
    recovered: false,
  };

  const cityLabel = REGION_META[state.region].shortLabel;
  const periodNote = timeInfo.isPostMidnight
    ? ' (período pós-00h: prejuízo agravado!)'
    : '';

  return {
    ok: false,
    message: `${attackerName} alcançou-te em ${zoneName} (${cityLabel})${periodNote} e furtou ${formatKwanza(
      stolenKz
    )}${stolenItemName ? ` + ${stolenItemName}` : ''}! Denuncia na Esquadra.`,
    state: {
      ...state,
      moneyKz: state.moneyKz - stolenKz,
      inventory: nextInventory,
      lastRobberyTimeMs: nowMs,
      pendingRecoveryIncident: incident,
      needs: {
        ...state.needs,
        energy: clamp(state.needs.energy - 8, 0, 100),
      },
    },
  };
}

export function applyP2PSaleOutcome(
  state: GameState,
  settlement: P2PTradeSettlement
): ActionOutcome {
  if (settlement.caughtByPatrol) {
    const actualFine = Math.min(state.moneyKz, settlement.fineKz);
    let nextInventory = state.inventory;
    if (settlement.role === 'seller') {
      nextInventory = state.inventory
        .map((it) => (it.id === settlement.itemId ? { ...it, quantity: it.quantity - 1 } : it))
        .filter((it) => it.quantity > 0);
    }

    return {
      ok: false,
      message: `Patrulha policial interceptou a troca P2P de ${settlement.itemName} com ${settlement.counterpartyName}! Multa de ${formatKwanza(
        actualFine
      )}, item confiscado e -15 Reputação.`,
      state: {
        ...state,
        moneyKz: Math.max(0, state.moneyKz - actualFine),
        inventory: nextInventory,
        communityRep: Math.max(0, state.communityRep - 15),
        criminalRep: state.criminalRep + 10,
      },
    };
  }

  if (settlement.role === 'seller') {
    const nextInventory = state.inventory
      .map((it) => (it.id === settlement.itemId ? { ...it, quantity: it.quantity - 1 } : it))
      .filter((it) => it.quantity > 0);
    const prog = applyXpGain(state.level, state.xp, 18);
    return {
      ok: true,
      message: `Vendeste ${settlement.itemName} a ${settlement.counterpartyName} por ${formatKwanza(
        settlement.priceKz
      )} (+18 XP)!`,
      state: {
        ...state,
        moneyKz: state.moneyKz + settlement.priceKz,
        level: prog.level,
        xp: prog.xp,
        inventory: nextInventory,
      },
    };
  }

  // Buyer receives the collectible item
  const existing = state.inventory.find((i) => i.id === settlement.itemId);
  const nextInventory = existing
    ? state.inventory.map((i) => (i.id === settlement.itemId ? { ...i, quantity: i.quantity + 1 } : i))
    : [
        ...state.inventory,
        {
          id: settlement.itemId,
          name: settlement.itemName,
          category: 'collectible' as const,
          quantity: 1,
          priceKz: settlement.priceKz,
          rarity: settlement.rarity,
        },
      ];
  const prog = applyXpGain(state.level, state.xp, 12);

  return {
    ok: true,
    message: `Compraste ${settlement.itemName} de ${settlement.counterpartyName} por ${formatKwanza(
      settlement.priceKz
    )}!`,
    state: {
      ...state,
      moneyKz: Math.max(0, state.moneyKz - settlement.priceKz),
      level: prog.level,
      xp: prog.xp,
      inventory: nextInventory,
    },
  };
}

export function visitYoungFineConcert(state: GameState): ActionOutcome {
  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_young_fine');
  const prog = applyXpGain(state.level, state.xp, 25);

  return withDailyTask(
    {
      ok: true,
      message: `Curtiu o Palco Young Fine! +15 Social · +25 XP${
        bonusKz > 0 ? ` · +${formatKwanza(bonusKz)} bónus de exploração!` : '.'
      }`,
      state: {
        ...state,
        moneyKz: state.moneyKz + bonusKz,
        level: prog.level,
        xp: prog.xp,
        communityRep: state.communityRep + 2,
        needs: {
          ...state.needs,
          social: clamp(state.needs.social + 15, 0, 100),
        },
        objectives,
      },
    },
    'listen_young_fine'
  );
}

export function awardCommunityEventParticipation(
  state: GameState,
  title: string,
  rewardKz: number,
  rewardXp: number
): ActionOutcome {
  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_events');
  const prog = applyXpGain(state.level, state.xp, rewardXp);

  return {
    ok: true,
    message: `Participaste em ${title}! +${formatKwanza(rewardKz + bonusKz)} · +${rewardXp} XP`,
    state: {
      ...state,
      moneyKz: state.moneyKz + rewardKz + bonusKz,
      level: prog.level,
      xp: prog.xp,
      communityRep: state.communityRep + 8,
      needs: {
        ...state.needs,
        social: clamp(state.needs.social + 25, 0, 100),
      },
      objectives,
    },
  };
}

export function resolveCircleAABBCollision(
  x: number,
  z: number,
  radius: number,
  colliders: AABBCollider[],
  worldBoundsRadius = 110
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    const closestX = clamp(nx, box.minX, box.maxX);
    const closestZ = clamp(nz, box.minZ, box.maxZ);
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        nx += (dx / dist) * overlap;
        nz += (dz / dist) * overlap;
      } else {
        const dLeft = Math.abs(nx - box.minX);
        const dRight = Math.abs(box.maxX - nx);
        const dTop = Math.abs(nz - box.minZ);
        const dBottom = Math.abs(box.maxZ - nz);
        const minEdge = Math.min(dLeft, dRight, dTop, dBottom);
        if (minEdge === dLeft) nx = box.minX - radius;
        else if (minEdge === dRight) nx = box.maxX + radius;
        else if (minEdge === dTop) nz = box.minZ - radius;
        else nz = box.maxZ + radius;
      }
    }
  }

  const distFromCenter = Math.hypot(nx, nz);
  if (distFromCenter > worldBoundsRadius) {
    const scale = worldBoundsRadius / distFromCenter;
    nx *= scale;
    nz *= scale;
  }

  return { x: nx, z: nz };
}

// ============================================================
// Zungueira Street Vending & Police Enforcement ("Corrida")
// ============================================================

export const ZUNGUEIRA_CONFISCATE_COOLDOWN_MS = 18_000;

export function findRestrictedVendZone(
  region: RegionId,
  x: number,
  z: number
): RestrictedVendZone | null {
  let closest: RestrictedVendZone | null = null;
  let bestDist = Infinity;
  for (const zone of RESTRICTED_VEND_ZONES) {
    if (zone.region !== region) continue;
    const d = Math.hypot(zone.x - x, zone.z - z);
    if (d <= zone.radius && d < bestDist) {
      bestDist = d;
      closest = zone;
    }
  }
  return closest;
}

export interface ZungueiraEnforcementResult {
  status: 'clear' | 'chasing' | 'seized' | 'confiscated';
  zone: RestrictedVendZone | null;
  confiscatedUntilMs: number;
}

export function evaluateZungueiraEnforcement(params: {
  region: RegionId;
  zungueiraX: number;
  zungueiraZ: number;
  policeX: number;
  policeZ: number;
  wasChasing: boolean;
  confiscatedUntilMs: number;
  nowMs: number;
}): ZungueiraEnforcementResult {
  const {
    region,
    zungueiraX,
    zungueiraZ,
    policeX,
    policeZ,
    wasChasing,
    confiscatedUntilMs,
    nowMs,
  } = params;

  if (nowMs < confiscatedUntilMs) {
    return { status: 'confiscated', zone: null, confiscatedUntilMs };
  }

  const zone = findRestrictedVendZone(region, zungueiraX, zungueiraZ);
  const policeDist = Math.hypot(policeX - zungueiraX, policeZ - zungueiraZ);

  if (wasChasing && policeDist <= 1.75) {
    return {
      status: 'seized',
      zone,
      confiscatedUntilMs: nowMs + ZUNGUEIRA_CONFISCATE_COOLDOWN_MS,
    };
  }

  if (zone && policeDist <= 28) {
    return { status: 'chasing', zone, confiscatedUntilMs };
  }

  if (wasChasing && policeDist < 22) {
    return { status: 'chasing', zone, confiscatedUntilMs };
  }

  return { status: 'clear', zone: null, confiscatedUntilMs };
}

export function buyFromZungueira(
  state: GameState,
  item: CatalogItem,
  zungueiraName: string,
  isConfiscated: boolean,
  consumeNow = true
): ActionOutcome {
  if (isConfiscated) {
    return {
      ok: false,
      message: `${zungueiraName} teve a mercadoria confiscada pela fiscalização policial agora mesmo! Aguarda que ela reabasteça.`,
      state,
    };
  }
  const purchase = buyItem(state, item, consumeNow);
  if (!purchase.ok) return purchase;
  return withDailyTask(
    {
      ...purchase,
      message: `Compraste ${item.name} a ${zungueiraName} na rua (${formatKwanza(item.priceKz)})!`,
      state: {
        ...purchase.state,
        needs: {
          ...purchase.state.needs,
          social: clamp(purchase.state.needs.social + 6, 0, 100),
        },
      },
    },
    'caop_or_zungueira'
  );
}

// ============================================================
// CAOP Suburban Commerce ("Comprar/Vender/Ser Pego"), Romance & Sitting
// ============================================================

export function getRomanceTierLabel(score: number): string {
  if (score >= 80) return 'Namorado(a) ❤️';
  if (score >= 55) return 'Em Namoro 💛';
  if (score >= 25) return 'Paquera ✨';
  return 'Conhecido';
}

export function flirtOrDateNPC(
  state: GameState,
  npcId: string,
  npcName: string,
  kind: 'flirt' | 'date' | 'gift'
): ActionOutcome {
  let nextMoney = state.moneyKz;
  let nextInventory = state.inventory;
  let gain = 18;
  let socialGain = 18;
  let xpGain = 16;

  if (kind === 'date') {
    if (state.needs.energy < 10) {
      return {
        ok: false,
        message: 'Estás sem energia para um encontro. Senta-te num banco ou descansa primeiro!',
        state,
      };
    }
    gain = 28;
    socialGain = 30;
    xpGain = 25;
  } else if (kind === 'gift') {
    const flowerIdx = state.inventory.findIndex((i) => i.id === 'caop_rosa_encontro' && i.quantity > 0);
    if (flowerIdx >= 0) {
      nextInventory = state.inventory
        .map((it, idx) => (idx === flowerIdx ? { ...it, quantity: it.quantity - 1 } : it))
        .filter((it) => it.quantity > 0);
    } else if (state.moneyKz >= 1800) {
      nextMoney -= 1800;
    } else {
      return {
        ok: false,
        message: 'Precisas de Ramo de Flores na mochila ou 1 800 Kz para oferecer um presente.',
        state,
      };
    }
    gain = 34;
    socialGain = 26;
    xpGain = 28;
  }

  const prevScore = state.romance[npcId] ?? 0;
  const nextScore = clamp(prevScore + gain, 0, 100);
  const becamePartner = nextScore >= 55;
  const nextPartners = becamePartner
    ? state.datingPartnerIds.includes(npcId)
      ? state.datingPartnerIds
      : [...state.datingPartnerIds, npcId]
    : state.datingPartnerIds;

  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_caop_life');
  const prog = applyXpGain(state.level, state.xp, xpGain);
  const tier = getRomanceTierLabel(nextScore);

  const verbText =
    kind === 'gift'
      ? `Ofereceste um presente especial a ${npcName}`
      : kind === 'date'
        ? `Tiveste um encontro romântico com ${npcName}`
        : `Paqueraste com ${npcName}`;

  return withDailyTask(
    {
      ok: true,
      message: `${verbText} · Romance ${nextScore}/100 (${tier})${
        bonusKz > 0 ? ` · +${formatKwanza(bonusKz)} bónus CAOP!` : '.'
      }`,
      state: {
        ...state,
        moneyKz: nextMoney + bonusKz,
        inventory: nextInventory,
        level: prog.level,
        xp: prog.xp,
        romance: {
          ...state.romance,
          [npcId]: nextScore,
        },
        datingPartnerIds: nextPartners,
        friendships: {
          ...state.friendships,
          [npcId]: Math.min(100, (state.friendships[npcId] ?? 0) + 12),
        },
        needs: {
          ...state.needs,
          social: clamp(state.needs.social + socialGain, 0, 100),
          energy: kind === 'date' ? clamp(state.needs.energy - 8, 0, 100) : state.needs.energy,
        },
        objectives,
      },
    },
    'socialize'
  );
}

export function buyCaopGood(state: GameState, good: CatalogItem): ActionOutcome {
  return withDailyTask(buyItem(state, good, false), 'caop_or_zungueira');
}

export function sellAtCaopMarket(
  state: GameState,
  itemId: string,
  sector: 'caop_a' | 'caop_b' | 'caop_c',
  nearPolice: boolean,
  rollFn: () => number = Math.random
): ActionOutcome {
  const item = state.inventory.find((i) => i.id === itemId);
  if (!item || item.quantity <= 0 || (item.category !== 'merchandise' && item.category !== 'collectible')) {
    return {
      ok: false,
      message: 'Selecciona um artigo de revenda ou coleccionável válido da tua mochila.',
      state,
    };
  }

  const nextInventory = state.inventory
    .map((it) => (it.id === itemId ? { ...it, quantity: it.quantity - 1 } : it))
    .filter((it) => it.quantity > 0);

  // Risk of getting caught ("ser pego") selling unsealed/parallel goods near police or in CAOP patrols
  const riskChance = item.isRisky
    ? nearPolice
      ? 0.85
      : sector === 'caop_a'
        ? 0.42
        : sector === 'caop_b'
          ? 0.22
          : 0.28
    : nearPolice && item.category === 'collectible'
      ? 0.45
      : 0;

  if (riskChance > 0 && (nearPolice && item.isRisky ? rollFn() < 0.92 : rollFn() < riskChance)) {
    const fine = Math.min(state.moneyKz, Math.round(item.priceKz * 0.65));
    return {
      ok: false,
      message: `Foste pego pela fiscalização na ${sector.toUpperCase().replace('_', ' ')}! ${item.name} confiscado + multa de ${formatKwanza(fine)} (-12 Reputação).`,
      state: {
        ...state,
        moneyKz: Math.max(0, state.moneyKz - fine),
        inventory: nextInventory,
        communityRep: Math.max(0, state.communityRep - 12),
        criminalRep: state.criminalRep + 8,
      },
    };
  }

  const sectorMult = sector === 'caop_c' ? 1.32 : sector === 'caop_b' ? 1.14 : 1.0;
  const commerceBonus = 1 + (state.skills.comercio - 1) * 0.1;
  const baseSale = item.resaleKz ?? Math.round(item.priceKz * 1.25);
  const saleKz = Math.round(baseSale * sectorMult * commerceBonus);

  const { objectives, bonusKz } = completeObjective(state.objectives, 'obj_caop_life');
  const prog = applyXpGain(state.level, state.xp, item.isRisky ? 26 : 18);

  return withDailyTask(
    {
      ok: true,
      message: `Vendeste ${item.name} na ${sector.toUpperCase().replace('_', ' ')} por ${formatKwanza(saleKz)}${
        bonusKz > 0 ? ` (+${formatKwanza(bonusKz)} bónus!)` : '.'
      }`,
      state: {
        ...state,
        moneyKz: state.moneyKz + saleKz + bonusKz,
        inventory: nextInventory,
        level: prog.level,
        xp: prog.xp,
        objectives,
      },
    },
    'caop_or_zungueira'
  );
}

export function restWhileSitting(state: GameState, spotName: string): ActionOutcome {
  return withDailyTask(
    {
      ok: true,
      message: `Sentaste-te em ${spotName} (+14 Energia · +4 Social).`,
      state: {
        ...state,
        needs: {
          ...state.needs,
          energy: clamp(state.needs.energy + 14, 0, 100),
          social: clamp(state.needs.social + 4, 0, 100),
        },
      },
    },
    'rest_seat'
  );
}

export function findNearbySeat(
  interactables: ReadonlyArray<InteractablePoint>,
  playerX: number,
  playerZ: number
): InteractablePoint | null {
  let closest: InteractablePoint | null = null;
  let bestDist = Infinity;
  for (const item of interactables) {
    if (item.type !== 'bench') continue;
    const dInteract = Math.hypot(item.x - playerX, item.z - playerZ);
    const dSeat =
      item.seatX !== undefined && item.seatZ !== undefined
        ? Math.hypot(item.seatX - playerX, item.seatZ - playerZ)
        : dInteract;
    const dist = Math.min(dInteract, dSeat);
    const reach = Math.max(item.radius, 3.0);
    if (dist <= reach && dist < bestDist) {
      bestDist = dist;
      closest = item;
    }
  }
  return closest;
}

export const CRIMINAL_DETENTION_COOLDOWN_MS = 28_000;
export type CriminalArrestStatus = 'free' | 'escorted' | 'detained';

export interface PoliceCriminalPursuitResult {
  action: 'none' | 'chase' | 'arrested' | 'escorting' | 'detained_arrived' | 'detained_wait';
  arrestStatus: CriminalArrestStatus;
  detainedUntilMs: number;
}

export function evaluatePoliceCriminalPursuit(params: {
  arrestStatus: CriminalArrestStatus;
  detainedUntilMs: number;
  criminalX: number;
  criminalZ: number;
  policeX: number;
  policeZ: number;
  esquadraX: number;
  esquadraZ: number;
  wasPursuing: boolean;
  nowMs: number;
  sightRadius?: number;
}): PoliceCriminalPursuitResult {
  const {
    arrestStatus,
    detainedUntilMs,
    criminalX,
    criminalZ,
    policeX,
    policeZ,
    esquadraX,
    esquadraZ,
    wasPursuing,
    nowMs,
    sightRadius = 22,
  } = params;

  if (arrestStatus === 'detained') {
    if (nowMs < detainedUntilMs) {
      return { action: 'detained_wait', arrestStatus: 'detained', detainedUntilMs };
    }
    return { action: 'none', arrestStatus: 'free', detainedUntilMs: 0 };
  }

  if (arrestStatus === 'escorted') {
    const esquadraDist = Math.hypot(esquadraX - policeX, esquadraZ - policeZ);
    if (esquadraDist <= 2.4) {
      return {
        action: 'detained_arrived',
        arrestStatus: 'detained',
        detainedUntilMs: nowMs + CRIMINAL_DETENTION_COOLDOWN_MS,
      };
    }
    return { action: 'escorting', arrestStatus: 'escorted', detainedUntilMs };
  }

  const policeDist = Math.hypot(policeX - criminalX, policeZ - criminalZ);
  if (wasPursuing && policeDist <= 1.85) {
    return { action: 'arrested', arrestStatus: 'escorted', detainedUntilMs: 0 };
  }

  if (policeDist <= sightRadius || (wasPursuing && policeDist <= sightRadius + 8)) {
    return { action: 'chase', arrestStatus: 'free', detainedUntilMs: 0 };
  }

  return { action: 'none', arrestStatus: 'free', detainedUntilMs: 0 };
}



