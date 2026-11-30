import test from 'node:test';
import assert from 'node:assert/strict';
import { CAOP_GOODS, createInitialGameState, HAIR_STYLES, MARKET_CATALOG, ZUNGUEIRA_CATALOG } from './constants';
import {
  buildSequentialPlaylistIds,
  computeSpatialStageVolume,
  findStageTrackIndexByVideoId,
  getNextChannelTrackIndex,
  getStageTrackIndexForFrequency,
  isYoungFineExclusiveTrack,
  RADIO_FREQUENCIES,
  resolveCarRadioTransition,
  STAGE_TRACKS,
  tuneRadioFrequency,
  YOUNG_FINE_VIDEOS_URL,
} from './musicCatalog';
import {
  applyP2PSaleOutcome,
  applyXpGain,
  buyCaopGood,
  buyFromZungueira,
  buyItem,
  calculateScaledRobberyAmount,
  canTriggerRobbery,
  collectWorldItem,
  completeDailyTask,
  cookAtHome,
  CRIMINAL_DETENTION_COOLDOWN_MS,
  ensureDailyTasksForDay,
  evaluatePoliceCriminalPursuit,
  evaluateSecurityAtPosition,
  evaluateZungueiraEnforcement,
  executeAutomaticRobbery,
  findNearbySeat,
  findRestrictedVendZone,
  flirtOrDateNPC,
  formatGameClock,
  generateDailyTasksForDay,
  getDayPhase,
  getRomanceTierLabel,
  performWorkShift,
  recordStudioTrack,
  reportCrimeAndRecover,
  resolveCircleAABBCollision,
  resolveRobberyEncounter,
  restWhileSitting,
  ROBBERY_COOLDOWN_MS,
  sellAtCaopMarket,
  sellCollectibleItem,
  showerAtHome,
  socializeWithNPC,
  stepNeeds,
  studyCourse,
  travelToRegion,
  triggerDailyTask,
  upgradeHousing,
  visitHospital,
  visitYoungFineConcert,
} from './simulation';

test('clock formatting and Angolan day phases work across 24h', () => {
  assert.equal(formatGameClock(7 * 60 + 5), '07:05');
  assert.equal(formatGameClock(16 * 60 + 20), '16:20');
  assert.equal(getDayPhase(8 * 60), 'Manhã');
  assert.equal(getDayPhase(13 * 60), 'Meio-dia');
  assert.equal(getDayPhase(16 * 60 + 20), 'Fim de tarde');
  assert.equal(getDayPhase(22 * 60), 'Noite');
});

test('needs decay faster when sprinting and clamp to 0..100', () => {
  const base = createInitialGameState().needs;
  const walked = stepNeeds(base, 10, false, false);
  const sprinted = stepNeeds(base, 10, true, false);
  assert.ok(sprinted.energy < walked.energy);
  assert.ok(sprinted.thirst < walked.thirst);
  assert.ok(walked.hunger >= 0 && walked.hunger <= 100);
});

test('performing a work shift pays Kz, consumes needs, and completes job objective', () => {
  const state = createInitialGameState();
  const initialMoney = state.moneyKz;
  const res = performWorkShift(state, 'viana_mecanica');
  assert.equal(res.ok, true);
  assert.equal(res.state.moneyKz, initialMoney + 8500 + 3000);
  assert.equal(res.state.objectives.find((o) => o.id === 'obj_job')?.completed, true);
  assert.ok(res.state.needs.energy < state.needs.energy);
});

test('buying and consuming items updates Kwanza balance, inventory, and needs', () => {
  const state = createInitialGameState();
  const muamba = MARKET_CATALOG.find((i) => i.id === 'muamba')!;
  const afterBuy = buyItem(state, muamba, false);
  assert.equal(afterBuy.ok, true);
  assert.equal(afterBuy.state.moneyKz, state.moneyKz - muamba.priceKz);
  assert.equal(afterBuy.state.inventory.find((i) => i.id === 'muamba')?.quantity, 1);

  const hungry = { ...state, needs: { ...state.needs, hunger: 30 } };
  const afterEat = buyItem(hungry, muamba, true);
  assert.equal(afterEat.ok, true);
  assert.equal(afterEat.state.needs.hunger, 78);
});

test('studying unlocks advanced jobs and upgrading housing advances level', () => {
  const rich = { ...createInitialGameState(), moneyKz: 80000 };
  const studied = studyCourse(rich, 'curso_comercio');
  assert.equal(studied.ok, true);
  assert.equal(studied.state.skills.comercio, 2);

  const jobRes = performWorkShift(studied.state, 'viana_candongueiro');
  assert.equal(jobRes.ok, true);

  const built = upgradeHousing(rich);
  assert.equal(built.ok, true);
  assert.equal(built.state.housingLevel, 2);
});

test('travelling from Viana to Huambo completes exploration objective', () => {
  const state = createInitialGameState();
  const travel = travelToRegion(state, 'huambo');
  assert.equal(travel.ok, true);
  assert.equal(travel.state.region, 'huambo');
  assert.equal(travel.state.objectives.find((o) => o.id === 'obj_travel')?.completed, true);
});

test('travelling to Young Fine Street and listening to stage completes Young Fine objective', () => {
  const state = createInitialGameState();
  const arrived = travelToRegion(state, 'young_fine');
  assert.equal(arrived.ok, true);
  assert.equal(arrived.state.region, 'young_fine');
  assert.equal(arrived.state.playerPos.z, 26);

  const listened = visitYoungFineConcert(arrived.state);
  assert.equal(listened.ok, true);
  assert.equal(listened.state.objectives.find((o) => o.id === 'obj_young_fine')?.completed, true);
  assert.ok(listened.state.moneyKz > arrived.state.moneyKz);
  assert.ok(listened.state.needs.social >= arrived.state.needs.social);
});

test('circle-AABB collision pushes player cleanly outside building walls', () => {
  const colliders = [{ id: 'wall', minX: -5, maxX: 5, minZ: -5, maxZ: 5 }];
  const pushed = resolveCircleAABBCollision(4.8, 0, 0.5, colliders);
  assert.ok(pushed.x >= 5.5 - 0.001);
});

test('security zones evaluate risk higher in dark Cazenga alleys at night', () => {
  const safeDay = evaluateSecurityAtPosition('cazenga', -16, -14, 12 * 60);
  const alleyNight = evaluateSecurityAtPosition('cazenga', 24, -24, 22 * 60);
  assert.equal(safeDay.level, 'segura');
  assert.equal(alleyNight.level, 'risco');
  assert.ok(alleyNight.riskScore > safeDay.riskScore);
});

test('robbery loss scales by city and increases significantly from 00:00 onwards', () => {
  const vianaDay = calculateScaledRobberyAmount(2800, 'viana', 14 * 60);
  const cazengaDay = calculateScaledRobberyAmount(2800, 'cazenga', 14 * 60);
  const cazengaNight = calculateScaledRobberyAmount(2800, 'cazenga', 22 * 60);
  const cazengaAfterMidnight = calculateScaledRobberyAmount(2800, 'cazenga', 1 * 60 + 15);

  assert.ok(cazengaDay > vianaDay);
  assert.ok(cazengaNight > cazengaDay);
  assert.ok(cazengaAfterMidnight > cazengaNight);
  assert.equal(cazengaAfterMidnight, Math.round(2800 * 1.5 * 2.0));
});

test('automatic robbery catch steals money and collectible item with post-midnight penalty', () => {
  const base = createInitialGameState('Kiala', undefined, 'cazenga');
  const withLoot = collectWorldItem({ ...base, moneyKz: 20000, timeOfDayMinutes: 30 }, 'loot_cazenga_radio').state;
  const robbed = executeAutomaticRobbery(withLoot, 'Sombra da Viela', 'Beco das Obras', 2_000_000, 2800);

  assert.equal(robbed.ok, false);
  // 2800 * 1.5 (cazenga) * 2.0 (00:30 post-midnight) = 8400 Kz
  assert.equal(robbed.state.moneyKz, withLoot.moneyKz - 8400);
  assert.equal(robbed.state.inventory.some((i) => i.id === 'item_radio_vintage'), false);
  assert.equal(robbed.state.pendingRecoveryIncident?.stolenItemName, 'Rádio Transistor Clássico de Luanda');
});

test('robbery encounter enforces anti-abuse cooldown and supports police recovery', () => {
  const state = { ...createInitialGameState(), moneyKz: 10000 };
  const encounter = {
    npcId: 'npc_meliante_1',
    npcName: 'Sombra da Viela',
    zoneName: 'Beco das Obras',
    demandKz: 3500,
    canCallPolice: false,
  };
  const now = 1_000_000;
  assert.equal(canTriggerRobbery(state, now, 0.72), true);

  const robbed = resolveRobberyEncounter(state, encounter, 'comply', now);
  assert.equal(robbed.ok, true);
  assert.equal(robbed.state.moneyKz, 6500);
  assert.ok(robbed.state.pendingRecoveryIncident);
  // Anti-abuse cooldown prevents immediate repeat robbery
  assert.equal(canTriggerRobbery(robbed.state, now + 10_000, 0.8), false);
  assert.equal(canTriggerRobbery(robbed.state, now + ROBBERY_COOLDOWN_MS + 1000, 0.8), true);

  const recovered = reportCrimeAndRecover(robbed.state);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.state.moneyKz, 6500 + 3500 + 1500);
  assert.equal(recovered.state.pendingRecoveryIncident, null);
  assert.ok(recovered.state.communityRep > state.communityRep);
});

test('P2P found-item trade settles cleanly without patrol, and penalizes BOTH seller and buyer if caught by patrol', () => {
  const sellerStart = collectWorldItem(
    { ...createInitialGameState('Vendedor'), communityRep: 40, moneyKz: 15000 },
    'loot_cazenga_radio'
  ).state;
  const buyerStart = { ...createInitialGameState('Comprador'), communityRep: 40, moneyKz: 15000 };

  // Clean trade
  const cleanSell = applyP2PSaleOutcome(sellerStart, {
    offerId: 'p2p_1',
    role: 'seller',
    itemId: 'item_radio_vintage',
    itemName: 'Rádio Transistor Clássico de Luanda',
    rarity: 'raro',
    priceKz: 6000,
    caughtByPatrol: false,
    fineKz: 0,
    counterpartyName: 'Comprador',
  });
  const cleanBuy = applyP2PSaleOutcome(buyerStart, {
    offerId: 'p2p_1',
    role: 'buyer',
    itemId: 'item_radio_vintage',
    itemName: 'Rádio Transistor Clássico de Luanda',
    rarity: 'raro',
    priceKz: 6000,
    caughtByPatrol: false,
    fineKz: 0,
    counterpartyName: 'Vendedor',
  });

  assert.equal(cleanSell.ok, true);
  assert.equal(cleanSell.state.moneyKz, sellerStart.moneyKz + 6000);
  assert.equal(cleanSell.state.inventory.some((i) => i.id === 'item_radio_vintage'), false);
  assert.equal(cleanBuy.ok, true);
  assert.equal(cleanBuy.state.moneyKz, buyerStart.moneyKz - 6000);
  assert.equal(cleanBuy.state.inventory.some((i) => i.id === 'item_radio_vintage'), true);

  // Caught by police patrol: BOTH lose money (fine), item is confiscated, and BOTH lose communityRep
  const bustedSell = applyP2PSaleOutcome(sellerStart, {
    offerId: 'p2p_2',
    role: 'seller',
    itemId: 'item_radio_vintage',
    itemName: 'Rádio Transistor Clássico de Luanda',
    rarity: 'raro',
    priceKz: 6000,
    caughtByPatrol: true,
    fineKz: 4500,
    counterpartyName: 'Comprador',
  });
  const bustedBuy = applyP2PSaleOutcome(buyerStart, {
    offerId: 'p2p_2',
    role: 'buyer',
    itemId: 'item_radio_vintage',
    itemName: 'Rádio Transistor Clássico de Luanda',
    rarity: 'raro',
    priceKz: 6000,
    caughtByPatrol: true,
    fineKz: 4500,
    counterpartyName: 'Vendedor',
  });

  assert.equal(bustedSell.ok, false);
  assert.equal(bustedSell.state.moneyKz, sellerStart.moneyKz - 4500);
  assert.equal(bustedSell.state.inventory.some((i) => i.id === 'item_radio_vintage'), false);
  assert.equal(bustedSell.state.communityRep, sellerStart.communityRep - 15);
  assert.equal(bustedSell.state.criminalRep, 10);

  assert.equal(bustedBuy.ok, false);
  assert.equal(bustedBuy.state.moneyKz, buyerStart.moneyKz - 4500);
  assert.equal(bustedBuy.state.inventory.some((i) => i.id === 'item_radio_vintage'), false);
  assert.equal(bustedBuy.state.communityRep, buyerStart.communityRep - 15);
  assert.equal(bustedBuy.state.criminalRep, 10);
});

test('spatial stage audio volume stays full near stage and fades smoothly to zero outside zone', () => {
  assert.equal(computeSpatialStageVolume(3, 0.8), 0.8);
  assert.equal(computeSpatialStageVolume(10, 0.8), 0.8);
  const mid = computeSpatialStageVolume(23, 0.8);
  assert.ok(mid > 0 && mid < 0.8);
  assert.equal(computeSpatialStageVolume(36, 0.8), 0);
  assert.equal(computeSpatialStageVolume(50, 0.8), 0);
});

test('collecting Cazenga nocturnal items completes objective, grants XP, and sells for Kz', () => {
  const state = createInitialGameState();
  const found = collectWorldItem(state, 'loot_cazenga_radio');
  assert.equal(found.ok, true);
  assert.equal(found.state.objectives.find((o) => o.id === 'obj_explore_cazenga')?.completed, true);
  assert.ok(found.state.xp > 0 || found.state.level > 1);

  const sold = sellCollectibleItem(found.state, 'item_radio_vintage');
  assert.equal(sold.ok, true);
  assert.equal(sold.state.moneyKz, found.state.moneyKz + 8500);
});

test('XP leveling scales cleanly across thresholds', () => {
  const res = applyXpGain(1, 90, 60);
  assert.equal(res.leveledUp, true);
  assert.equal(res.level, 2);
  assert.equal(res.xp, 30);
});

test('interior home cooking, shower, hospital care, and studio recording work properly', () => {
  const base = createInitialGameState();
  const hungry = { ...base, needs: { ...base.needs, hunger: 35, hygiene: 30, health: 40 } };

  const cooked = cookAtHome(hungry);
  assert.equal(cooked.ok, true);
  assert.equal(cooked.state.needs.hunger, 73);

  const showered = showerAtHome(cooked.state);
  assert.equal(showered.ok, true);
  assert.equal(showered.state.needs.hygiene, 81);

  const treated = visitHospital(showered.state, 'consulta_rapida');
  assert.equal(treated.ok, true);
  assert.equal(treated.state.moneyKz, base.moneyKz - 2000);
  assert.equal(treated.state.needs.health, 90);

  const recorded = recordStudioTrack(treated.state);
  assert.equal(recorded.ok, true);
  assert.equal(recorded.state.moneyKz, treated.state.moneyKz + 4500);
  assert.ok(recorded.state.communityRep > treated.state.communityRep);
});

test('police chases zungueiras near shops, esquadra, or public plazas and seizes goods on catch', () => {
  // Inside Mercado de Viana restricted zone
  const zone = findRestrictedVendZone('viana', -18, -12);
  assert.ok(zone);
  assert.equal(zone.kind, 'loja');

  // Police within range initiates chase
  const chase = evaluateZungueiraEnforcement({
    region: 'viana',
    zungueiraX: -18,
    zungueiraZ: -12,
    policeX: -10,
    policeZ: -8,
    wasChasing: false,
    confiscatedUntilMs: 0,
    nowMs: 100_000,
  });
  assert.equal(chase.status, 'chasing');

  // Police catches zungueira within 1.75m -> goods confiscated
  const seized = evaluateZungueiraEnforcement({
    region: 'viana',
    zungueiraX: -18,
    zungueiraZ: -12,
    policeX: -17.2,
    policeZ: -11.5,
    wasChasing: true,
    confiscatedUntilMs: 0,
    nowMs: 105_000,
  });
  assert.equal(seized.status, 'seized');
  assert.ok(seized.confiscatedUntilMs > 105_000);

  // During confiscation cooldown, zungueira cannot sell
  const drink = ZUNGUEIRA_CATALOG[0];
  const base = createInitialGameState();
  const blockedBuy = buyFromZungueira(base, drink, 'Zungueira Fátima', true, true);
  assert.equal(blockedBuy.ok, false);

  // Normal street purchase restores thirst & social
  const thirsty = { ...base, needs: { ...base.needs, thirst: 40 } };
  const okBuy = buyFromZungueira(thirsty, drink, 'Zungueira Fátima', false, true);
  assert.equal(okBuy.ok, true);
  assert.equal(okBuy.state.moneyKz, base.moneyKz - drink.priceKz);
  assert.equal(okBuy.state.needs.thirst, 84);
});

test('CAOP A/B/C suburban commerce yields profit when clear and confiscates/fines when caught ("ser pego")', () => {
  const start = { ...createInitialGameState('Kiala', undefined, 'young_fine'), moneyKz: 25000 };
  const riskyGood = CAOP_GOODS.find((g) => g.isRisky)!;
  const bought = buyCaopGood(start, riskyGood);
  assert.equal(bought.ok, true);
  assert.equal(bought.state.moneyKz, 25000 - riskyGood.priceKz);

  // Clean sale in CAOP C (rollFn returning 0.99 avoids arrest when away from police)
  const sold = sellAtCaopMarket(bought.state, riskyGood.id, 'caop_c', false, () => 0.99);
  assert.equal(sold.ok, true);
  assert.ok(sold.state.moneyKz > start.moneyKz);
  assert.equal(sold.state.objectives.find((o) => o.id === 'obj_caop_life')?.completed, true);

  // Busted by patrol near police
  const boughtAgain = buyCaopGood(start, riskyGood).state;
  const busted = sellAtCaopMarket(boughtAgain, riskyGood.id, 'caop_a', true, () => 0.05);
  assert.equal(busted.ok, false);
  assert.ok(busted.state.moneyKz < boughtAgain.moneyKz);
  assert.ok(busted.state.criminalRep > 0);
  assert.ok(busted.state.communityRep < start.communityRep);
});

test('romance ("Namorar"), sitting rest, and CAOP C world bounds work cleanly', () => {
  const base = createInitialGameState();
  const s1 = flirtOrDateNPC(base, 'npc_caop_kiara', 'Kiara da Praça', 'flirt');
  const s2 = flirtOrDateNPC(s1.state, 'npc_caop_kiara', 'Kiara da Praça', 'date');
  const s3 = flirtOrDateNPC(s2.state, 'npc_caop_kiara', 'Kiara da Praça', 'gift');
  assert.equal(s3.ok, true);
  assert.ok((s3.state.romance.npc_caop_kiara ?? 0) >= 80);
  assert.equal(getRomanceTierLabel(s3.state.romance.npc_caop_kiara ?? 0), 'Namorado(a) ❤️');
  assert.equal(s3.state.datingPartnerIds.includes('npc_caop_kiara'), true);

  const tired = { ...base, needs: { ...base.needs, energy: 50 } };
  const rested = restWhileSitting(tired, 'Banco da Praça');
  assert.equal(rested.state.needs.energy, 64);

  // Player in CAOP C (x = 84) is no longer clamped inward to 86
  const caopPos = resolveCircleAABBCollision(84, -8, 0.45, []);
  assert.ok(Math.abs(caopPos.x - 84) < 0.01);

  // Nighttime CAOP C registers high risk and enables nocturnal crime triggers
  const caopNight = evaluateSecurityAtPosition('young_fine', 78, 0, 1 * 60);
  assert.equal(caopNight.level, 'risco');
  assert.ok(caopNight.riskScore >= 0.72);
  assert.equal(canTriggerRobbery(base, 200_000, caopNight.riskScore), true);

  const collectedCaop = collectWorldItem(base, 'loot_caop_c_fita');
  assert.equal(collectedCaop.ok, true);
  assert.equal(collectedCaop.state.inventory.some((i) => i.id === 'item_fita_caop_c'), true);
});

test('Rádio Luanda offers multiple Angolan-culture frequencies while playing ONLY Young Fine music', () => {
  assert.ok(RADIO_FREQUENCIES.length >= 5);

  const uniqueFrequencies = new Set(RADIO_FREQUENCIES.map((f) => f.frequencyMhz));
  assert.equal(uniqueFrequencies.size, RADIO_FREQUENCIES.length);

  for (const station of RADIO_FREQUENCIES) {
    assert.equal(isYoungFineExclusiveTrack(station.track), true);
    assert.ok(station.track.artist.toUpperCase().startsWith('YOUNG FINE'));
    assert.equal(station.track.officialChannelUrl, YOUNG_FINE_VIDEOS_URL);
  }

  // Non-Young Fine track should fail exclusivity check
  assert.equal(
    isYoungFineExclusiveTrack({
      id: 'other',
      artist: 'OUTRO ARTISTA',
      title: 'Outro Som',
      bpm: 100,
      sourceMode: 'instrumental_preview',
      officialChannelUrl: 'https://example.com',
      note: '',
    }),
    false
  );

  // Dial wrapping works cleanly in both directions
  const wrappedBack = tuneRadioFrequency(-1);
  assert.equal(wrappedBack.index, RADIO_FREQUENCIES.length - 1);
  const tunedKizomba = tuneRadioFrequency('rl_92_3_kizomba');
  assert.equal(tunedKizomba.station.frequencyMhz, '92.3 FM');
  assert.equal(isYoungFineExclusiveTrack(tunedKizomba.station.track), true);

  // Real @YOUNGFINE YouTube IDs across both Stage & Radio
  const radioVideoIds = new Set(RADIO_FREQUENCIES.map((f) => f.track.youtubeVideoId));
  assert.equal(radioVideoIds.size, RADIO_FREQUENCIES.length);
  for (const track of [...STAGE_TRACKS, ...RADIO_FREQUENCIES.map((f) => f.track)]) {
    assert.ok(track.youtubeVideoId && /^[A-Za-z0-9_-]{11}$/.test(track.youtubeVideoId));
    assert.equal(isYoungFineExclusiveTrack(track), true);
  }
});

test('findNearbySeat enforces sitting only near real seats and rejects empty ground', () => {
  const interactables = [
    {
      id: 'bench_1',
      region: 'young_fine' as const,
      type: 'bench' as const,
      title: 'Banco Young Fine',
      subtitle: 'Sentar',
      x: 10,
      z: 10,
      radius: 2.8,
      seatX: 10.4,
      seatZ: 10,
      seatRotY: 0,
    },
    {
      id: 'shop_1',
      region: 'young_fine' as const,
      type: 'market' as const,
      title: 'Loja',
      subtitle: 'Comprar',
      x: 0,
      z: 0,
      radius: 3.2,
    },
  ];

  assert.equal(findNearbySeat(interactables, 0, 0), null);
  assert.equal(findNearbySeat(interactables, 25, 25), null);

  const found = findNearbySeat(interactables, 11.5, 10.2);
  assert.equal(found?.id, 'bench_1');
});

test('evaluatePoliceCriminalPursuit chases spotted criminals, escorts to Esquadra, and detains', () => {
  const far = evaluatePoliceCriminalPursuit({
    arrestStatus: 'free',
    detainedUntilMs: 0,
    criminalX: 40,
    criminalZ: 40,
    policeX: 0,
    policeZ: 0,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: false,
    nowMs: 1_000,
  });
  assert.equal(far.action, 'none');

  const chase = evaluatePoliceCriminalPursuit({
    arrestStatus: 'free',
    detainedUntilMs: 0,
    criminalX: 12,
    criminalZ: 0,
    policeX: 0,
    policeZ: 0,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: false,
    nowMs: 2_000,
  });
  assert.equal(chase.action, 'chase');
  assert.equal(chase.arrestStatus, 'free');

  const caught = evaluatePoliceCriminalPursuit({
    arrestStatus: 'free',
    detainedUntilMs: 0,
    criminalX: 1.2,
    criminalZ: 0,
    policeX: 0,
    policeZ: 0,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: true,
    nowMs: 3_000,
  });
  assert.equal(caught.action, 'arrested');
  assert.equal(caught.arrestStatus, 'escorted');

  const enRoute = evaluatePoliceCriminalPursuit({
    arrestStatus: 'escorted',
    detainedUntilMs: 0,
    criminalX: -8,
    criminalZ: -8,
    policeX: -8,
    policeZ: -8,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: true,
    nowMs: 4_000,
  });
  assert.equal(enRoute.action, 'escorting');

  const arrived = evaluatePoliceCriminalPursuit({
    arrestStatus: 'escorted',
    detainedUntilMs: 0,
    criminalX: -19,
    criminalZ: -19,
    policeX: -19.2,
    policeZ: -19.2,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: true,
    nowMs: 5_000,
  });
  assert.equal(arrived.action, 'detained_arrived');
  assert.equal(arrived.arrestStatus, 'detained');
  assert.equal(arrived.detainedUntilMs, 5_000 + CRIMINAL_DETENTION_COOLDOWN_MS);

  const released = evaluatePoliceCriminalPursuit({
    arrestStatus: 'detained',
    detainedUntilMs: arrived.detainedUntilMs,
    criminalX: -20,
    criminalZ: -20,
    policeX: -20,
    policeZ: -20,
    esquadraX: -20,
    esquadraZ: -20,
    wasPursuing: false,
    nowMs: arrived.detainedUntilMs + 1,
  });
  assert.equal(released.action, 'none');
  assert.equal(released.arrestStatus, 'free');

  assert.equal(HAIR_STYLES.length, 7);
  assert.ok(HAIR_STYLES.some((h) => h.id === 'locs'));
  assert.ok(HAIR_STYLES.some((h) => h.id === 'buzz'));
});

test('Daily Tasks Diary generates Day 1 suggestions, awards XP once per task, and refreshes on new days', () => {
  const day1 = createInitialGameState();
  assert.equal(day1.dailyTasks.length, 3);
  assert.equal(day1.dailyTasks[0].title, 'Visitar o mercado');
  assert.equal(day1.dailyTasks[1].title, 'Socializar com um vizinho');
  assert.equal(day1.dailyTasks[0].completed, false);

  // Socializing marks "Socializar com um vizinho" complete and grants +15 action XP + +25 daily XP
  const talked = socializeWithNPC(day1, 'npc_1', 'Vizinha Ana');
  assert.equal(talked.ok, true);
  assert.equal(
    talked.state.dailyTasks.find((t) => t.kind === 'socialize')?.completed,
    true
  );
  assert.equal(talked.state.xp, 15 + 25);

  // Triggering the same daily task again on the same day does not double-award XP
  const duplicate = triggerDailyTask(talked.state, 'socialize');
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.state.xp, 40);

  // Triggering market visit awards +25 XP
  const visited = triggerDailyTask(talked.state, 'visit_market');
  assert.equal(visited.ok, true);
  assert.equal(visited.state.dailyTasks.find((t) => t.kind === 'visit_market')?.completed, true);
  assert.equal(visited.state.xp, 65);

  // Day rollover generates a fresh set of 3 incomplete tasks for Day 2
  const day2 = ensureDailyTasksForDay({ ...visited.state, dayCount: 2 });
  assert.equal(day2.dailyTasks.length, 3);
  assert.equal(day2.dailyTasks[0].day, 2);
  assert.ok(day2.dailyTasks.every((t) => !t.completed));

  // Level-up works when daily task XP pushes past threshold
  const nearLvl = { ...createInitialGameState(), xp: 105 };
  const lvlUp = completeDailyTask(nearLvl, 'visit_market');
  assert.equal(lvlUp.leveledUp, true);
  assert.equal(lvlUp.state.level, 2);
  assert.equal(lvlUp.state.xp, 10);

  assert.equal(generateDailyTasksForDay(3).length, 3);
});

test('sequential @YOUNGFINE playlist includes all channel tracks in order and Car Radio transitions preserve manual state', () => {
  const allIds = buildSequentialPlaylistIds(0);
  assert.equal(allIds.length, STAGE_TRACKS.length);
  assert.equal(new Set(allIds).size, STAGE_TRACKS.length);
  assert.equal(allIds[0], STAGE_TRACKS[0].youtubeVideoId);

  const fromThird = buildSequentialPlaylistIds(STAGE_TRACKS[2].youtubeVideoId!);
  assert.equal(fromThird.length, STAGE_TRACKS.length);
  assert.equal(fromThird[0], STAGE_TRACKS[2].youtubeVideoId);
  assert.equal(fromThird[fromThird.length - 1], STAGE_TRACKS[1].youtubeVideoId);

  assert.equal(findStageTrackIndexByVideoId(STAGE_TRACKS[5].youtubeVideoId!), 5);
  assert.equal(getNextChannelTrackIndex(STAGE_TRACKS.length - 1), 0);
  assert.equal(getStageTrackIndexForFrequency(2), 2);

  // Car Radio: entering vehicle starts radio automatically; exiting stops auto-started radio
  const enterCar = resolveCarRadioTransition({
    radioPlaying: false,
    carRadioAutoStarted: false,
    enteringVehicle: true,
  });
  assert.equal(enterCar.shouldPlayRadio, true);
  assert.equal(enterCar.nextCarRadioAutoStarted, true);

  const exitCar = resolveCarRadioTransition({
    radioPlaying: true,
    carRadioAutoStarted: enterCar.nextCarRadioAutoStarted,
    enteringVehicle: false,
  });
  assert.equal(exitCar.shouldPlayRadio, false);
  assert.equal(exitCar.nextCarRadioAutoStarted, false);

  // Manual phone radio stays playing after exiting vehicle
  const enterWithPhoneRadio = resolveCarRadioTransition({
    radioPlaying: true,
    carRadioAutoStarted: false,
    enteringVehicle: true,
  });
  assert.equal(enterWithPhoneRadio.nextCarRadioAutoStarted, false);
  const exitWithPhoneRadio = resolveCarRadioTransition({
    radioPlaying: true,
    carRadioAutoStarted: false,
    enteringVehicle: false,
  });
  assert.equal(exitWithPhoneRadio.shouldPlayRadio, true);
});




