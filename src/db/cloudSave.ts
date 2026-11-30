import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { normalizeGameState } from '../game/constants';
import type { GameState, RegionId } from '../game/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export interface PublicResidentSummary {
  uid: string;
  characterName: string;
  region: RegionId;
  level: number;
  housingLevel: number;
  communityRep: number;
}

function sanitizeRegion(region: RegionId): RegionId {
  const allowed: RegionId[] = ['viana', 'cazenga', 'ilha', 'young_fine', 'huambo'];
  return allowed.includes(region) ? region : 'viana';
}

export async function loadCharacterSaveFromCloud(uid: string): Promise<GameState | null> {
  const path = `characters/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'characters', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    return normalizeGameState({
      characterName: typeof raw.characterName === 'string' ? raw.characterName : 'Kiala Mendes',
      region: sanitizeRegion(raw.region as RegionId),
      moneyKz: typeof raw.moneyKz === 'number' ? raw.moneyKz : 18500,
      level: typeof raw.level === 'number' ? raw.level : 1,
      xp: typeof raw.xp === 'number' ? raw.xp : 0,
      communityRep: typeof raw.communityRep === 'number' ? raw.communityRep : 10,
      criminalRep: typeof raw.criminalRep === 'number' ? raw.criminalRep : 0,
      housingLevel: typeof raw.housingLevel === 'number' ? raw.housingLevel : 1,
      dayCount: typeof raw.dayCount === 'number' ? raw.dayCount : 1,
      timeOfDayMinutes: typeof raw.timeOfDayMinutes === 'number' ? raw.timeOfDayMinutes : 980,
      appearance: raw.appearance as GameState['appearance'],
      needs: raw.needs as GameState['needs'],
      skills: raw.skills as GameState['skills'],
      playerPos: raw.playerPos as GameState['playerPos'],
      visitedRegions: Array.isArray(raw.visitedRegions) ? (raw.visitedRegions as RegionId[]) : ['viana'],
      collectedIds: Array.isArray(raw.collectedIds) ? (raw.collectedIds as string[]) : [],
      objectives: Array.isArray(raw.objectives) ? (raw.objectives as GameState['objectives']) : undefined,
      inventory: Array.isArray(raw.inventory) ? (raw.inventory as GameState['inventory']) : undefined,
      friendships: (raw.friendships as Record<string, number>) ?? {},
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCharacterToCloud(uid: string, state: GameState): Promise<void> {
  const charPath = `characters/${uid}`;
  const pubPath = `publicProfiles/${uid}`;

  const cleanName = (state.characterName.trim() || 'Kiala Mendes').slice(0, 32);
  const cleanRegion = sanitizeRegion(state.region);
  const timeMins = Math.max(0, Math.min(1439, Math.floor(state.timeOfDayMinutes)));

  // Preserve immutable createdAt if document already exists
  let existingCreatedAt: Timestamp | null = null;
  try {
    const existingSnap = await getDoc(doc(db, 'characters', uid));
    if (existingSnap.exists()) {
      const created = existingSnap.data()?.createdAt;
      if (created) existingCreatedAt = created as Timestamp;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, charPath);
  }

  const charPayload = {
    ownerId: uid,
    characterName: cleanName,
    region: cleanRegion,
    moneyKz: Math.max(0, Math.min(1_000_000_000, Math.round(state.moneyKz))),
    level: Math.max(1, Math.min(999, Math.round(state.level))),
    xp: Math.max(0, Math.min(10_000_000, Math.round(state.xp))),
    communityRep: Math.max(-10_000, Math.min(1_000_000, Math.round(state.communityRep))),
    criminalRep: Math.max(0, Math.min(1_000_000, Math.round(state.criminalRep))),
    housingLevel: Math.max(1, Math.min(10, Math.round(state.housingLevel))),
    dayCount: Math.max(1, Math.min(100_000, Math.round(state.dayCount))),
    timeOfDayMinutes: timeMins,
    appearance: {
      skinTone: String(state.appearance.skinTone).slice(0, 24),
      hairStyle: String(state.appearance.hairStyle).slice(0, 24),
      hairColor: String(state.appearance.hairColor).slice(0, 24),
      shirtColor: String(state.appearance.shirtColor).slice(0, 24),
      pantsColor: String(state.appearance.pantsColor).slice(0, 24),
      accessory: String(state.appearance.accessory).slice(0, 24),
      outfitStyle: String(state.appearance.outfitStyle ?? 'urban_jacket').slice(0, 24),
      expression: String(state.appearance.expression ?? 'neutral').slice(0, 24),
    },
    needs: {
      hunger: Math.round(state.needs.hunger),
      energy: Math.round(state.needs.energy),
      thirst: Math.round(state.needs.thirst),
      hygiene: Math.round(state.needs.hygiene),
      social: Math.round(state.needs.social),
      health: Math.round(state.needs.health),
    },
    skills: {
      mecanica: Math.round(state.skills.mecanica),
      comercio: Math.round(state.skills.comercio),
      agricultura: Math.round(state.skills.agricultura),
      cultura: Math.round(state.skills.cultura),
    },
    playerPos: {
      x: Number(state.playerPos.x.toFixed(2)),
      z: Number(state.playerPos.z.toFixed(2)),
      rotY: Number(state.playerPos.rotY.toFixed(3)),
    },
    visitedRegions: state.visitedRegions.slice(0, 10).map((r) => String(r).slice(0, 24)),
    collectedIds: state.collectedIds.slice(0, 100).map((c) => String(c).slice(0, 64)),
    objectives: state.objectives.slice(0, 20).map((o) => ({
      id: String(o.id).slice(0, 48),
      title: String(o.title).slice(0, 96),
      completed: Boolean(o.completed),
      rewardKz: Math.round(o.rewardKz),
    })),
    inventory: state.inventory.slice(0, 50).map((i) => ({
      id: String(i.id).slice(0, 48),
      name: String(i.name).slice(0, 64),
      category: String(i.category).slice(0, 24),
      quantity: Math.max(1, Math.round(i.quantity)),
      priceKz: Math.max(0, Math.round(i.priceKz)),
      ...(i.rarity ? { rarity: i.rarity } : {}),
    })),
    friendships: Object.fromEntries(
      Object.entries(state.friendships)
        .slice(0, 100)
        .map(([k, v]) => [String(k).slice(0, 48), Math.round(v)])
    ),
    createdAt: existingCreatedAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'characters', uid), charPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, charPath);
  }

  try {
    await setDoc(doc(db, 'publicProfiles', uid), {
      uid,
      characterName: cleanName,
      region: cleanRegion,
      level: charPayload.level,
      housingLevel: charPayload.housingLevel,
      communityRep: charPayload.communityRep,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pubPath);
  }
}

export async function fetchPublicProfiles(): Promise<PublicResidentSummary[]> {
  const path = 'publicProfiles';
  try {
    const q = query(collection(db, path), orderBy('level', 'desc'), limit(12));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        characterName: String(data.characterName ?? 'Viajante'),
        region: sanitizeRegion(data.region as RegionId),
        level: Number(data.level ?? 1),
        housingLevel: Number(data.housingLevel ?? 1),
        communityRep: Number(data.communityRep ?? 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
