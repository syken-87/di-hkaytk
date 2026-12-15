import {
  CARD_BY_ID,
  MAPS,
  MAP_BY_ID,
  MEME_CARDS,
  WEAPON_BY_ID,
  computeCardOvr,
  type BattleMap,
  type BattleWeapon,
  type MemeCard,
} from './cardBattleData';
import type {
  CardBattleState,
  CardSeason,
  CardSubMode,
  Player,
  PlayerCardLoadout,
  RoomData,
  TeamColor,
} from './types';

export const CARD_BATTLE_INITIAL_BUDGET = 5000;
export const CARD_BATTLE_SQUAD_SIZE = 6;
export const CARD_BATTLE_MIN_SLOT_RESERVE = 400;
export const CARD_BATTLE_TOTAL_ROUNDS = 6;
export const CARD_BATTLE_ROULETTE_DURATION_MS = 5_000;
export const CARD_BATTLE_CLASH_AUTO_NEXT_MS = 6_000;

export interface CardPowerBreakdown {
  card: MemeCard;
  equippedWeapon: BattleWeapon | null;
  base: number;
  weaponBonus: number;
  subtotal: number;
  hasSynergy: boolean;
  synergyBonus: number;
  synergyLabel: string | null;
  hasHomeMap: boolean;
  mapBonus: number;
  mapLabel: string | null;
  weatherPenalty: number;
  weatherLabel: string | null;
  finalPower: number;
}

export function createInitialLoadout(): PlayerCardLoadout {
  return {
    budget: CARD_BATTLE_INITIAL_BUDGET,
    cardIds: [],
    equippedWeapons: {},
    ready: false,
    usedCardIds: [],
  };
}

export function normalizeLoadout(raw?: Partial<PlayerCardLoadout> | null): PlayerCardLoadout {
  return {
    budget: typeof raw?.budget === 'number' ? raw.budget : CARD_BATTLE_INITIAL_BUDGET,
    cardIds: Array.isArray(raw?.cardIds) ? raw.cardIds : [],
    equippedWeapons: raw?.equippedWeapons ? { ...raw.equippedWeapons } : {},
    ready: Boolean(raw?.ready),
    usedCardIds: Array.isArray(raw?.usedCardIds) ? raw.usedCardIds : [],
  };
}

/**
 * Returns the minimum budget that must remain after a purchase to afford `emptySlotsAfter`
 * additional distinct cards (at least 400 دج per remaining empty slot, and also enough for
 * the cheapest unowned cards so the player can never get soft-locked).
 */
export function getRequiredReserveForEmptySlots(
  ownedCardIds: string[],
  emptySlotsAfter: number
): number {
  if (emptySlotsAfter <= 0) return 0;
  const flatReserve = emptySlotsAfter * CARD_BATTLE_MIN_SLOT_RESERVE;
  const ownedSet = new Set(ownedCardIds);
  const cheapestUnownedSum = MEME_CARDS.filter((c) => !ownedSet.has(c.id))
    .map((c) => c.price)
    .sort((a, b) => a - b)
    .slice(0, emptySlotsAfter)
    .reduce((acc, price) => acc + price, 0);
  return Math.max(flatReserve, cheapestUnownedSum);
}

export function canBuyCard(
  loadout: PlayerCardLoadout,
  cardId: string
): { ok: true } | { ok: false; reason: string } {
  const card = CARD_BY_ID[cardId];
  if (!card) return { ok: false, reason: 'البطاقة غير موجودة.' };

  const currentIds = loadout.cardIds ?? [];
  if (currentIds.length >= CARD_BATTLE_SQUAD_SIZE) {
    return { ok: false, reason: 'اكتملت تشكيلتك بـ 6 بطاقات.' };
  }
  if (currentIds.includes(cardId)) {
    return { ok: false, reason: 'لا يمكنك شراء نفس البطاقة مرتين.' };
  }

  const remainingSlotsAfter = CARD_BATTLE_SQUAD_SIZE - currentIds.length - 1;
  const reserveNeeded = getRequiredReserveForEmptySlots([...currentIds, cardId], remainingSlotsAfter);
  if (loadout.budget - card.price < reserveNeeded) {
    return {
      ok: false,
      reason: `يجب الاحتفاظ بـ ${reserveNeeded} دج على الأقل لبقية البطاقات المطلوبة.`,
    };
  }

  return { ok: true };
}

export function buyCardInLoadout(
  loadout: PlayerCardLoadout,
  cardId: string
): { next: PlayerCardLoadout; ok: boolean; reason?: string } {
  const check = canBuyCard(loadout, cardId);
  if (!check.ok) {
    return { next: loadout, ok: false, reason: check.reason };
  }
  const card = CARD_BY_ID[cardId];
  return {
    ok: true,
    next: {
      ...loadout,
      budget: loadout.budget - card.price,
      cardIds: [...(loadout.cardIds ?? []), cardId],
      ready: false,
    },
  };
}

export function removeCardFromLoadout(
  loadout: PlayerCardLoadout,
  cardId: string
): PlayerCardLoadout {
  const currentIds = loadout.cardIds ?? [];
  if (!currentIds.includes(cardId)) return loadout;

  const card = CARD_BY_ID[cardId];
  const equippedWeapons = { ...(loadout.equippedWeapons ?? {}) };
  let refund = card ? card.price : 0;

  const weaponId = equippedWeapons[cardId];
  if (weaponId) {
    const weapon = WEAPON_BY_ID[weaponId];
    if (weapon) refund += weapon.price;
    delete equippedWeapons[cardId];
  }

  return {
    ...loadout,
    budget: loadout.budget + refund,
    cardIds: currentIds.filter((id) => id !== cardId),
    equippedWeapons,
    ready: false,
  };
}

export function canEquipWeaponOnCard(
  loadout: PlayerCardLoadout,
  cardId: string,
  weaponId: string
): { ok: true } | { ok: false; reason: string } {
  const currentIds = loadout.cardIds ?? [];
  if (!currentIds.includes(cardId)) {
    return { ok: false, reason: 'اختر بطاقة من تشكيلتك أولاً لتجهيز السلاح.' };
  }
  const weapon = WEAPON_BY_ID[weaponId];
  if (!weapon) return { ok: false, reason: 'السلاح غير موجود.' };

  const equippedWeapons = loadout.equippedWeapons ?? {};
  const previousWeaponId = equippedWeapons[cardId];
  if (previousWeaponId === weaponId) {
    return { ok: false, reason: 'هذا السلاح مجهّز بالفعل على البطاقة.' };
  }

  const prevRefund = previousWeaponId && WEAPON_BY_ID[previousWeaponId]
    ? WEAPON_BY_ID[previousWeaponId].price
    : 0;
  const emptySlots = CARD_BATTLE_SQUAD_SIZE - currentIds.length;
  const reserveNeeded = getRequiredReserveForEmptySlots(currentIds, emptySlots);
  const nextBudget = loadout.budget + prevRefund - weapon.price;

  if (nextBudget < reserveNeeded) {
    return {
      ok: false,
      reason:
        emptySlots > 0
          ? `الميزانية لا تكفي مع الاحتفاظ بـ ${reserveNeeded} دج لبقية البطاقات.`
          : 'الميزانية لا تكفي لشراء هذا السلاح.',
    };
  }

  return { ok: true };
}

export function equipWeaponInLoadout(
  loadout: PlayerCardLoadout,
  cardId: string,
  weaponId: string
): { next: PlayerCardLoadout; ok: boolean; reason?: string } {
  const check = canEquipWeaponOnCard(loadout, cardId, weaponId);
  if (!check.ok) {
    return { next: loadout, ok: false, reason: check.reason };
  }
  const weapon = WEAPON_BY_ID[weaponId];
  const equippedWeapons = { ...(loadout.equippedWeapons ?? {}) };
  const prevWeaponId = equippedWeapons[cardId];
  const prevRefund = prevWeaponId && WEAPON_BY_ID[prevWeaponId] ? WEAPON_BY_ID[prevWeaponId].price : 0;

  equippedWeapons[cardId] = weaponId;

  return {
    ok: true,
    next: {
      ...loadout,
      budget: loadout.budget + prevRefund - weapon.price,
      equippedWeapons,
      ready: false,
    },
  };
}

export function unequipWeaponInLoadout(
  loadout: PlayerCardLoadout,
  cardId: string
): PlayerCardLoadout {
  const equippedWeapons = { ...(loadout.equippedWeapons ?? {}) };
  const weaponId = equippedWeapons[cardId];
  if (!weaponId) return loadout;
  const weapon = WEAPON_BY_ID[weaponId];
  delete equippedWeapons[cardId];

  return {
    ...loadout,
    budget: loadout.budget + (weapon ? weapon.price : 0),
    equippedWeapons,
    ready: false,
  };
}

/**
 * Auto-fills any remaining empty slots up to 6 distinct cards within the player's budget.
 * Guarantees 6 unique cards are always filled safely.
 */
export function autoFillLoadout(
  loadout: PlayerCardLoadout,
  rng: () => number = Math.random
): PlayerCardLoadout {
  let current: PlayerCardLoadout = {
    budget: loadout.budget,
    cardIds: [...(loadout.cardIds ?? [])],
    equippedWeapons: { ...(loadout.equippedWeapons ?? {}) },
    ready: loadout.ready,
    usedCardIds: [...(loadout.usedCardIds ?? [])],
  };

  while (current.cardIds.length < CARD_BATTLE_SQUAD_SIZE) {
    const remainingSlotsAfter = CARD_BATTLE_SQUAD_SIZE - current.cardIds.length - 1;
    const ownedSet = new Set(current.cardIds);

    const affordable = MEME_CARDS.filter((card) => {
      if (ownedSet.has(card.id)) return false;
      const reserve = getRequiredReserveForEmptySlots(
        [...current.cardIds, card.id],
        remainingSlotsAfter
      );
      return current.budget - card.price >= reserve;
    });

    if (affordable.length === 0) {
      // Fallback: pick cheapest unowned card if budget was somehow externally altered
      const cheapest = MEME_CARDS.filter((c) => !ownedSet.has(c.id)).sort(
        (a, b) => a.price - b.price
      )[0];
      if (!cheapest) break;
      current = {
        ...current,
        budget: Math.max(0, current.budget - cheapest.price),
        cardIds: [...current.cardIds, cheapest.id],
      };
      continue;
    }

    const picked = affordable[Math.floor(rng() * affordable.length)];
    current = {
      ...current,
      budget: current.budget - picked.price,
      cardIds: [...current.cardIds, picked.id],
    };
  }

  return current;
}

export function pickRandomMapAndSeason(rng: () => number = Math.random): {
  map: BattleMap;
  season: CardSeason;
} {
  const map = MAPS[Math.floor(rng() * MAPS.length)];
  const season: CardSeason = rng() < 0.5 ? 'الشتاء' : 'الصيف';
  return { map, season };
}

/**
 * Exact combat calculation formula:
 * 1. base = card.ovr
 * 2. weaponBonus = equippedWeapon ? equippedWeapon.bonus : 0
 * 3. subtotal = base + weaponBonus
 * 4. Wilaya Synergy (+10%): squad has >= 2 cards from card.wilaya -> +Math.round(subtotal * 0.10)
 * 5. Home Map Bonus (+10%): card.wilaya === activeMap.wilaya -> +Math.round(subtotal * 0.10)
 * 6. Season Penalty (-7%):
 *    - Winter & card.cold < 60 -> -Math.round(subtotal * 0.07)
 *    - Summer & card.heat < 60 -> -Math.round(subtotal * 0.07)
 * 7. finalPower = subtotal + synergyBonus + mapBonus - weatherPenalty
 */
export function calculateCardCombatPower(
  cardId: string,
  squadCardIds: string[],
  equippedWeaponId: string | undefined,
  activeMapId: string,
  season: CardSeason
): CardPowerBreakdown {
  const card = CARD_BY_ID[cardId];
  if (!card) {
    throw new Error(`Unknown cardId: ${cardId}`);
  }
  const activeMap = MAP_BY_ID[activeMapId];
  const equippedWeapon = equippedWeaponId ? WEAPON_BY_ID[equippedWeaponId] ?? null : null;

  const base = computeCardOvr(card);
  const weaponBonus = equippedWeapon ? equippedWeapon.bonus : 0;
  const subtotal = base + weaponBonus;

  const sameWilayaCount = squadCardIds
    .map((id) => CARD_BY_ID[id])
    .filter((c) => c && c.wilaya === card.wilaya).length;
  const hasSynergy = sameWilayaCount >= 2;
  const synergyBonus = hasSynergy ? Math.round(subtotal * 0.1) : 0;
  const synergyLabel = hasSynergy ? `تآزر ${card.wilaya} +10%` : null;

  const hasHomeMap = Boolean(activeMap && card.wilaya === activeMap.wilaya);
  const mapBonus = hasHomeMap ? Math.round(subtotal * 0.1) : 0;
  const mapLabel = hasHomeMap ? 'أرض الميدان +10%' : null;

  const hasWinterPenalty = season === 'الشتاء' && card.cold < 60;
  const hasSummerPenalty = season === 'الصيف' && card.heat < 60;
  const weatherPenalty = hasWinterPenalty || hasSummerPenalty ? Math.round(subtotal * 0.07) : 0;
  const weatherLabel = hasWinterPenalty
    ? 'برد الشتاء -7% ❄️'
    : hasSummerPenalty
      ? 'سخانة الصيف -7% ☀️'
      : null;

  const finalPower = subtotal + synergyBonus + mapBonus - weatherPenalty;

  return {
    card,
    equippedWeapon,
    base,
    weaponBonus,
    subtotal,
    hasSynergy,
    synergyBonus,
    synergyLabel,
    hasHomeMap,
    mapBonus,
    mapLabel,
    weatherPenalty,
    weatherLabel,
    finalPower,
  };
}

export function validateCardBattleLobbyReady(
  players: Record<string, Player> | undefined,
  subMode: CardSubMode
): { ok: true; fighterIds: string[]; teams?: Record<string, TeamColor> } | { ok: false; reason: string } {
  const connected = Object.values(players ?? {})
    .filter((p) => p && p.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt);

  if (subMode === '1v1') {
    if (connected.length !== 2) {
      return {
        ok: false,
        reason:
          connected.length < 2
            ? 'وضع 1v1 يتطلب لاعبين متصلين بالضبط.'
            : 'وضع 1v1 مخصص للاعبين فقط. غيّر الوضع إلى 2v2 أو قلل اللاعبين.',
      };
    }
    return {
      ok: true,
      fighterIds: connected.map((p) => p.id),
    };
  }

  // 2v2 mode: requires 4 connected players, 2 in red and 2 in blue
  if (connected.length !== 4) {
    return {
      ok: false,
      reason: `وضع 2v2 يتطلب 4 لاعبين متصلين بالضبط (الحالي: ${connected.length}).`,
    };
  }

  const red = connected.filter((p) => p.team === 'red');
  const blue = connected.filter((p) => p.team === 'blue');
  if (red.length !== 2 || blue.length !== 2) {
    return {
      ok: false,
      reason: 'يجب توزيع اللاعبين بالتساوي: لاعبان في الفريق الأحمر ولاعبان في الفريق الأزرق.',
    };
  }

  const teams: Record<string, TeamColor> = {};
  for (const p of red) teams[p.id] = 'red';
  for (const p of blue) teams[p.id] = 'blue';

  return {
    ok: true,
    fighterIds: [...red.map((p) => p.id), ...blue.map((p) => p.id)],
    teams,
  };
}

export function haveAllFightersReadyInShop(cb: CardBattleState | undefined): boolean {
  if (!cb || !cb.fighterIds?.length) return false;
  return cb.fighterIds.every((id) => {
    const loadout = cb.loadouts?.[id];
    return Boolean(loadout && loadout.ready && (loadout.cardIds?.length ?? 0) === CARD_BATTLE_SQUAD_SIZE);
  });
}

/**
 * Resolves a completed blind-pick round (all fighters picked a card):
 * computes combat scores for 1v1 or 2v2, awards +1 point to winner(s), marks cards used,
 * and transitions round.stage -> 'clash' with a 6-second auto-advance timestamp.
 */
export function resolveCardBattleClash(room: RoomData, nowMs: number): RoomData {
  const cb = room.cardBattle;
  const round = cb?.round;
  if (!cb || !round || room.phase !== 'card_battle' || round.stage !== 'picking' || round.scored) {
    return room;
  }
  if (!cb.mapId || !cb.season) return room;

  const picks = round.picks ?? {};
  const allPicked = cb.fighterIds.every((id) => typeof picks[id] === 'string' && picks[id].length > 0);
  if (!allPicked) return room;

  const powersByPlayer: Record<string, number> = {};
  const updatedLoadouts: Record<string, PlayerCardLoadout> = { ...cb.loadouts };

  for (const fighterId of cb.fighterIds) {
    const loadout = cb.loadouts[fighterId];
    const pickedCardId = picks[fighterId];
    const breakdown = calculateCardCombatPower(
      pickedCardId,
      loadout.cardIds ?? [],
      loadout.equippedWeapons?.[pickedCardId],
      cb.mapId,
      cb.season
    );
    powersByPlayer[fighterId] = breakdown.finalPower;

    const prevUsed = loadout.usedCardIds ?? [];
    updatedLoadouts[fighterId] = {
      ...loadout,
      usedCardIds: prevUsed.includes(pickedCardId) ? prevUsed : [...prevUsed, pickedCardId],
    };
  }

  const updatedPlayers: Record<string, Player> = {};
  for (const [id, p] of Object.entries(room.players ?? {})) {
    if (p) updatedPlayers[id] = { ...p };
  }

  let winnerPlayerId: string | null = null;
  let winnerTeam: TeamColor | 'draw' | null = null;
  const nextTeamScores = cb.teamScores
    ? { red: cb.teamScores.red, blue: cb.teamScores.blue }
    : { red: 0, blue: 0 };

  if (cb.subMode === '1v1') {
    const [pA, pB] = cb.fighterIds;
    const powerA = powersByPlayer[pA] ?? 0;
    const powerB = powersByPlayer[pB] ?? 0;
    if (powerA > powerB) {
      winnerPlayerId = pA;
      if (updatedPlayers[pA]) updatedPlayers[pA].score = (updatedPlayers[pA].score ?? 0) + 1;
    } else if (powerB > powerA) {
      winnerPlayerId = pB;
      if (updatedPlayers[pB]) updatedPlayers[pB].score = (updatedPlayers[pB].score ?? 0) + 1;
    }
  } else {
    let redTotal = 0;
    let blueTotal = 0;
    for (const fighterId of cb.fighterIds) {
      const team = cb.teams?.[fighterId];
      if (team === 'red') redTotal += powersByPlayer[fighterId] ?? 0;
      if (team === 'blue') blueTotal += powersByPlayer[fighterId] ?? 0;
    }

    if (redTotal > blueTotal) {
      winnerTeam = 'red';
      nextTeamScores.red += 1;
      for (const fighterId of cb.fighterIds) {
        if (cb.teams?.[fighterId] === 'red' && updatedPlayers[fighterId]) {
          updatedPlayers[fighterId].score = (updatedPlayers[fighterId].score ?? 0) + 1;
        }
      }
    } else if (blueTotal > redTotal) {
      winnerTeam = 'blue';
      nextTeamScores.blue += 1;
      for (const fighterId of cb.fighterIds) {
        if (cb.teams?.[fighterId] === 'blue' && updatedPlayers[fighterId]) {
          updatedPlayers[fighterId].score = (updatedPlayers[fighterId].score ?? 0) + 1;
        }
      }
    } else {
      winnerTeam = 'draw';
    }
  }

  return {
    ...room,
    players: updatedPlayers,
    cardBattle: {
      ...cb,
      teamScores: cb.subMode === '2v2' ? nextTeamScores : cb.teamScores,
      loadouts: updatedLoadouts,
      round: {
        ...round,
        stage: 'clash',
        picks,
        clashEndsAt: nowMs + CARD_BATTLE_CLASH_AUTO_NEXT_MS,
        winnerPlayerId,
        winnerTeam,
        scored: true,
      },
    },
  };
}

export function applyCardPickAndMaybeResolve(
  room: RoomData,
  playerId: string,
  cardId: string,
  nowMs: number
): { nextRoom: RoomData; accepted: boolean; reason?: string } {
  const cb = room.cardBattle;
  const round = cb?.round;
  if (!cb || !round || room.phase !== 'card_battle' || round.stage !== 'picking') {
    return { nextRoom: room, accepted: false, reason: 'اختيار البطاقة غير متاح حالياً.' };
  }
  if (!cb.fighterIds.includes(playerId)) {
    return { nextRoom: room, accepted: false, reason: 'أنت مشاهد في هذه المباراة.' };
  }

  const loadout = cb.loadouts?.[playerId];
  if (!loadout || !(loadout.cardIds ?? []).includes(cardId)) {
    return { nextRoom: room, accepted: false, reason: 'هذه البطاقة ليست ضمن تشكيلتك.' };
  }
  if ((loadout.usedCardIds ?? []).includes(cardId)) {
    return { nextRoom: room, accepted: false, reason: 'لقد استخدمت هذه البطاقة في جولة سابقة.' };
  }

  const existingPicks = round.picks ?? {};
  if (existingPicks[playerId]) {
    return { nextRoom: room, accepted: false, reason: 'تم تثبيت بطاقتك مسبقاً.' };
  }

  const nextPicks = { ...existingPicks, [playerId]: cardId };
  let nextRoom: RoomData = {
    ...room,
    cardBattle: {
      ...cb,
      round: {
        ...round,
        picks: nextPicks,
      },
    },
  };

  const allPicked = cb.fighterIds.every((id) => Boolean(nextPicks[id]));
  if (allPicked) {
    nextRoom = resolveCardBattleClash(nextRoom, nowMs);
  }

  return { nextRoom, accepted: true };
}

export function advanceCardBattleAfterClash(room: RoomData): RoomData {
  const cb = room.cardBattle;
  const round = cb?.round;
  if (!cb || !round || room.phase !== 'card_battle' || round.stage !== 'clash') {
    return room;
  }

  if (round.roundNumber >= CARD_BATTLE_TOTAL_ROUNDS) {
    return {
      ...room,
      phase: 'podium',
    };
  }

  return {
    ...room,
    cardBattle: {
      ...cb,
      round: {
        roundNumber: round.roundNumber + 1,
        stage: 'picking',
        picks: {},
        scored: false,
      },
    },
  };
}
