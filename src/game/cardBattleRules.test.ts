import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARD_BY_ID,
  MAPS,
  MEME_CARDS,
  WEAPONS,
  computeCardOvr,
  getCardTier,
} from './cardBattleData';
import {
  CARD_BATTLE_INITIAL_BUDGET,
  CARD_BATTLE_SQUAD_SIZE,
  advanceCardBattleAfterClash,
  applyCardPickAndMaybeResolve,
  autoFillLoadout,
  buyCardInLoadout,
  calculateCardCombatPower,
  createInitialLoadout,
  equipWeaponInLoadout,
  removeCardFromLoadout,
  unequipWeaponInLoadout,
  validateCardBattleLobbyReady,
} from './cardBattleRules';
import type { Player, RoomData } from './types';

function makePlayer(overrides: Partial<Player> & { id: string; name: string }): Player {
  return {
    score: 0,
    connected: true,
    joinedAt: 1000,
    hasBeenStoryteller: false,
    avatarIndex: 0,
    ...overrides,
  };
}

test('cardBattleData has exact 22 cards, 7 weapons, 10 maps, OVR formula and FIFA tiers', () => {
  assert.equal(MEME_CARDS.length, 22);
  assert.equal(WEAPONS.length, 7);
  assert.equal(MAPS.length, 10);

  // c1: (91 + 72 + 88) / 3 = 83.666 -> 84 (gold)
  assert.equal(computeCardOvr(CARD_BY_ID.c1), 84);
  assert.equal(getCardTier(84), 'gold');
  // c10: (76 + 65 + 82) / 3 = 74.333 -> 74 (bronze)
  assert.equal(computeCardOvr(CARD_BY_ID.c10), 74);
  assert.equal(getCardTier(74), 'bronze');
  // c18: (79 + 85 + 75) / 3 = 79.666 -> 80 (silver)
  assert.equal(computeCardOvr(CARD_BY_ID.c18), 80);
  assert.equal(getCardTier(80), 'silver');
});

test('shop rules prevent duplicate cards, enforce remaining-slot budget reserve, and refund on remove', () => {
  let loadout = createInitialLoadout();
  assert.equal(loadout.budget, CARD_BATTLE_INITIAL_BUDGET);

  const b1 = buyCardInLoadout(loadout, 'c15'); // 1150 -> 3850 left
  assert.equal(b1.ok, true);
  loadout = b1.next;

  // Duplicate card rejected
  assert.equal(buyCardInLoadout(loadout, 'c15').ok, false);

  // Buy expensive cards until reserve kicks in
  loadout = buyCardInLoadout(loadout, 'c1').next; // 1100 -> 2750
  loadout = buyCardInLoadout(loadout, 'c2').next; // 1050 -> 1700
  loadout = buyCardInLoadout(loadout, 'c6').next; // 1000 -> 700 left, 2 slots remaining!
  // Now remaining budget is 700? Wait: canBuyCard must have prevented c6 because 2 remaining slots need >= 850 (400+450)!
  // Let's verify that directly!
  const tight = buyCardInLoadout(
    { budget: 1700, cardIds: ['c15', 'c1', 'c2'], equippedWeapons: {}, ready: false },
    'c6' // 1000 -> leaves 700, which is < 850 needed for 2 slots!
  );
  assert.equal(tight.ok, false);

  // Equip weapon and verify refund on card removal
  let withCards = createInitialLoadout();
  withCards = buyCardInLoadout(withCards, 'c22').next; // 400 -> 4600
  const eq = equipWeaponInLoadout(withCards, 'c22', 'w1'); // 800 -> 3800
  assert.equal(eq.ok, true);
  assert.equal(eq.next.budget, 3800);

  const unEq = unequipWeaponInLoadout(eq.next, 'c22');
  assert.equal(unEq.budget, 4600);

  const removed = removeCardFromLoadout(eq.next, 'c22');
  assert.equal(removed.budget, 5000);
  assert.equal(removed.cardIds.length, 0);
});

test('autoFillLoadout always completes 6 unique cards within 5000 دج budget', () => {
  const filled = autoFillLoadout(createInitialLoadout(), () => 0.35);
  assert.equal(filled.cardIds.length, CARD_BATTLE_SQUAD_SIZE);
  assert.equal(new Set(filled.cardIds).size, CARD_BATTLE_SQUAD_SIZE);
  assert.ok(filled.budget >= 0);
});

test('combat power formula applies OVR, weapon bonus, +10% Wilaya Synergy, +10% Home Map, and -7% Season Penalty', () => {
  // Card c3 (موح ميلانو): العاصمة, power=86, cold=55 (<60!), heat=90 -> OVR = Math.round(231/3) = 77
  // Squad has c1 + c3 (2 العاصمة cards -> Synergy +10%)
  // Active Map m1 (درب باب الزوار, العاصمة -> Home Map +10%)
  // Weapon w1 (+18) -> subtotal = 77 + 18 = 95
  // Synergy: +Math.round(95 * 0.10) = +10
  // Home Map: +Math.round(95 * 0.10) = +10
  // Season Winter & cold=55 < 60: -Math.round(95 * 0.07) = -7
  // Final = 95 + 10 + 10 - 7 = 108
  const res = calculateCardCombatPower(
    'c3',
    ['c1', 'c3', 'c6', 'c13', 'c15', 'c22'],
    'w1',
    'm1',
    'الشتاء'
  );
  assert.equal(res.base, 77);
  assert.equal(res.weaponBonus, 18);
  assert.equal(res.subtotal, 95);
  assert.equal(res.synergyBonus, 10);
  assert.equal(res.synergyLabel, 'تآزر العاصمة +10%');
  assert.equal(res.mapBonus, 10);
  assert.equal(res.mapLabel, 'أرض الميدان +10%');
  assert.equal(res.weatherPenalty, 7);
  assert.equal(res.weatherLabel, 'برد الشتاء -7% ❄️');
  assert.equal(res.finalPower, 108);

  // Summer penalty test: c20 (فارس الجبل, heat=45 < 60, cold=95, power=77 -> OVR=72), no synergy, away map
  const summerRes = calculateCardCombatPower(
    'c20',
    ['c20', 'c1', 'c6', 'c11', 'c15', 'c22'],
    undefined,
    'm1',
    'الصيف'
  );
  assert.equal(summerRes.base, 72);
  assert.equal(summerRes.synergyBonus, 0);
  assert.equal(summerRes.mapBonus, 0);
  assert.equal(summerRes.weatherPenalty, Math.round(72 * 0.07)); // 5
  assert.equal(summerRes.weatherLabel, 'سخانة الصيف -7% ☀️');
  assert.equal(summerRes.finalPower, 67);
});

test('1v1 and 2v2 blind pick & clash scoring work atomically and prevent card reuse', () => {
  const room2v2: RoomData = {
    code: 'DZ22',
    hostId: 'p1',
    phase: 'card_battle',
    createdAt: 1000,
    settings: { gameMode: 'card_battle', maxRounds: 6, timerDurationSeconds: 120, cardSubMode: '2v2' },
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', team: 'red', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', team: 'red', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'عمر', team: 'blue', joinedAt: 3 }),
      p4: makePlayer({ id: 'p4', name: 'نورة', team: 'blue', joinedAt: 4 }),
    },
    cardBattle: {
      subMode: '2v2',
      fighterIds: ['p1', 'p2', 'p3', 'p4'],
      teams: { p1: 'red', p2: 'red', p3: 'blue', p4: 'blue' },
      teamScores: { red: 0, blue: 0 },
      shopEndsAt: 5000,
      shopDurationSeconds: 120,
      mapId: 'm1', // العاصمة
      season: 'الصيف',
      loadouts: {
        p1: { budget: 0, cardIds: ['c1', 'c2', 'c6', 'c11', 'c13', 'c22'], equippedWeapons: { c1: 'w1' }, ready: true, usedCardIds: [] },
        p2: { budget: 0, cardIds: ['c2', 'c3', 'c7', 'c12', 'c14', 'c16'], equippedWeapons: {}, ready: true, usedCardIds: [] },
        p3: { budget: 0, cardIds: ['c16', 'c22', 'c10', 'c20', 'c19', 'c14'], equippedWeapons: {}, ready: true, usedCardIds: [] },
        p4: { budget: 0, cardIds: ['c22', 'c16', 'c10', 'c20', 'c17', 'c18'], equippedWeapons: {}, ready: true, usedCardIds: [] },
      },
      round: {
        roundNumber: 1,
        stage: 'picking',
        picks: {},
        scored: false,
      },
    },
  };

  let state = room2v2;
  state = applyCardPickAndMaybeResolve(state, 'p1', 'c1', 10000).nextRoom;
  // Duplicate pick rejected
  assert.equal(applyCardPickAndMaybeResolve(state, 'p1', 'c2', 10000).accepted, false);
  state = applyCardPickAndMaybeResolve(state, 'p2', 'c2', 10000).nextRoom;
  state = applyCardPickAndMaybeResolve(state, 'p3', 'c16', 10000).nextRoom;
  assert.equal(state.cardBattle?.round?.stage, 'picking');

  // 4th pick triggers simultaneous clash!
  const resolved = applyCardPickAndMaybeResolve(state, 'p4', 'c22', 10000);
  assert.equal(resolved.accepted, true);
  assert.equal(resolved.nextRoom.cardBattle?.round?.stage, 'clash');
  assert.equal(resolved.nextRoom.cardBattle?.round?.winnerTeam, 'red');
  assert.equal(resolved.nextRoom.cardBattle?.teamScores?.red, 1);
  assert.equal(resolved.nextRoom.cardBattle?.teamScores?.blue, 0);
  assert.equal(resolved.nextRoom.players.p1.score, 1);
  assert.equal(resolved.nextRoom.players.p2.score, 1);
  assert.equal(resolved.nextRoom.players.p3.score, 0);

  // Advance to Round 2 -> c1 cannot be reused by p1!
  const round2 = advanceCardBattleAfterClash(resolved.nextRoom);
  assert.equal(round2.cardBattle?.round?.roundNumber, 2);
  assert.equal(round2.cardBattle?.round?.stage, 'picking');
  assert.equal(applyCardPickAndMaybeResolve(round2, 'p1', 'c1', 20000).accepted, false);

  // Lobby 2v2 validation
  assert.equal(validateCardBattleLobbyReady(room2v2.players, '2v2').ok, true);
  assert.equal(validateCardBattleLobbyReady(room2v2.players, '1v1').ok, false);
});
