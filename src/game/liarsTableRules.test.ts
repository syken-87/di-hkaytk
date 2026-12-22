import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIARS_HAND_SIZE,
  LIARS_QUICK_REACTIONS,
  LIARS_REVEAL_DURATION_MS,
  advanceLiarsAfterReveal,
  challengeLiarsPlay,
  computeLiarsAwards,
  createFullLiarsDeck,
  createInitialLiarsTableState,
  isForcedChallenge,
  isPlayTruthful,
  normalizeLiarsTableState,
  playLiarsCards,
  resolveLiarsTimeout,
  setLiarsReaction,
  validateLiarsLobbyReady,
} from './liarsTableRules';
import type { LiarsCard, Player } from './types';

function makePlayer(id: string, name: string, joinedAt: number, connected = true): Player {
  return {
    id,
    name,
    score: 0,
    connected,
    joinedAt,
    hasBeenStoryteller: false,
    avatarIndex: 0,
  };
}

test('deck contains exactly 20 cards (6 A, 6 K, 6 Q, 2 JOKER) with unique IDs', () => {
  const deck = createFullLiarsDeck();
  assert.equal(deck.length, 20);
  assert.equal(new Set(deck.map((c) => c.id)).size, 20);
  assert.equal(deck.filter((c) => c.rank === 'A').length, 6);
  assert.equal(deck.filter((c) => c.rank === 'K').length, 6);
  assert.equal(deck.filter((c) => c.rank === 'Q').length, 6);
  assert.equal(deck.filter((c) => c.rank === 'JOKER').length, 2);
});

test('lobby validation accepts 2..4 connected players and rejects <2 or >4', () => {
  assert.equal(validateLiarsLobbyReady({ p1: makePlayer('p1', 'أحمد', 1) }).ok, false);
  const ok2 = validateLiarsLobbyReady({
    p1: makePlayer('p1', 'أحمد', 1),
    p2: makePlayer('p2', 'يوسف', 2),
  });
  assert.equal(ok2.ok, true);

  const tooMany = validateLiarsLobbyReady({
    p1: makePlayer('p1', '1', 1),
    p2: makePlayer('p2', '2', 2),
    p3: makePlayer('p3', '3', 3),
    p4: makePlayer('p4', '4', 4),
    p5: makePlayer('p5', '5', 5),
  });
  assert.equal(tooMany.ok, false);
});

test('initial deal gives 5 unique cards to each alive player and sets timer', () => {
  const state = createInitialLiarsTableState(['p1', 'p2', 'p3', 'p4'], 3, 45, 10_000, () => 0.2);
  assert.equal(state.stage, 'playing');
  assert.equal(state.roundNumber, 1);
  assert.equal(state.turnSeconds, 45);
  assert.equal(state.turnEndsAt, 55_000);
  assert.equal(state.lastPlay, null);

  const seen = new Set<string>();
  for (const id of ['p1', 'p2', 'p3', 'p4']) {
    assert.equal(state.lives[id], 3);
    assert.equal(state.hands[id].length, LIARS_HAND_SIZE);
    for (const card of state.hands[id]) {
      assert.ok(!seen.has(card.id));
      seen.add(card.id);
    }
  }
  assert.equal(seen.size, 20);
});

test('play truth with JOKER wild card penalizes challenger, while lie penalizes accused', () => {
  const jokerCard: LiarsCard = { id: 'JOKER-0', rank: 'JOKER' };
  const aceCard: LiarsCard = { id: 'A-0', rank: 'A' };
  const kingCard: LiarsCard = { id: 'K-0', rank: 'K' };

  assert.equal(isPlayTruthful([aceCard, jokerCard], 'A'), true);
  assert.equal(isPlayTruthful([aceCard, kingCard], 'A'), false);

  const players: Record<string, Player> = {
    p1: makePlayer('p1', 'أمين', 1),
    p2: makePlayer('p2', 'سفيان', 2),
  };

  let state = createInitialLiarsTableState(['p1', 'p2'], 3, 30, 1_000);
  state = {
    ...state,
    targetCard: 'A',
    currentTurnPlayerId: 'p1',
    hands: {
      p1: [aceCard, jokerCard, kingCard],
      p2: [{ id: 'Q-0', rank: 'Q' }, { id: 'Q-1', rank: 'Q' }],
    },
  };

  // p1 plays truthful A + JOKER
  const played = playLiarsCards(state, 'p1', ['A-0', 'JOKER-0'], 2_000);
  assert.equal(played.accepted, true);
  assert.equal(played.nextState.currentTurnPlayerId, 'p2');
  assert.equal(played.nextState.lastPlay?.message, 'حطيت 2 ورقات آس!');
  assert.equal(played.nextState.pileCount, 2);

  // p2 challenges truth -> p2 loses 1 life
  const challengedTruth = challengeLiarsPlay(played.nextState, 'p2', players, 3_000);
  assert.equal(challengedTruth.accepted, true);
  assert.equal(challengedTruth.nextState.stage, 'reveal');
  assert.equal(challengedTruth.nextState.reveal?.wasLie, false);
  assert.equal(challengedTruth.nextState.reveal?.loserId, 'p2');
  assert.equal(challengedTruth.nextState.reveal?.revealEndsAt, 3_000 + LIARS_REVEAL_DURATION_MS);
  assert.match(challengedTruth.nextState.reveal?.bannerText ?? '', /ظلمتو مسكين/);
  assert.equal(challengedTruth.nextState.lives.p2, 2);
  assert.equal(challengedTruth.nextState.lives.p1, 3);
  assert.equal(challengedTruth.nextState.stats.p2.falseAccusations, 1);

  // Now test lie: p1 plays K on A table -> p1 loses 1 life
  const lied = playLiarsCards(state, 'p1', ['K-0'], 2_000);
  const challengedLie = challengeLiarsPlay(lied.nextState, 'p2', players, 3_000);
  assert.equal(challengedLie.accepted, true);
  assert.equal(challengedLie.nextState.reveal?.wasLie, true);
  assert.equal(challengedLie.nextState.reveal?.loserId, 'p1');
  assert.match(challengedLie.nextState.reveal?.bannerText ?? '', /حصلت يا الخراط/);
  assert.equal(challengedLie.nextState.lives.p1, 2);
  assert.equal(challengedLie.nextState.stats.p2.bluffsCaught, 1);
  assert.equal(challengedLie.nextState.stats.p1.timesCaughtLying, 1);
});

test('skip 0-card players, enforce forced challenge, and resolve timeout automatically', () => {
  const players: Record<string, Player> = {
    p1: makePlayer('p1', 'أ', 1),
    p2: makePlayer('p2', 'ب', 2),
    p3: makePlayer('p3', 'ج', 3),
  };

  let state = createInitialLiarsTableState(['p1', 'p2', 'p3'], 3, 30, 1_000);
  state = {
    ...state,
    targetCard: 'K',
    currentTurnPlayerId: 'p1',
    hands: {
      p1: [{ id: 'K-0', rank: 'K' }],
      p2: [], // already empty!
      p3: [{ id: 'Q-0', rank: 'Q' }],
    },
  };

  // p1 plays last card -> skips p2 (0 cards) and lands on p3
  const afterP1 = playLiarsCards(state, 'p1', ['K-0'], 2_000);
  assert.equal(afterP1.accepted, true);
  assert.equal(afterP1.nextState.currentTurnPlayerId, 'p3');

  // All other alive players (p1, p2) now have 0 cards -> Forced Challenge for p3!
  assert.equal(isForcedChallenge(afterP1.nextState, 'p3'), true);
  const blockedPlay = playLiarsCards(afterP1.nextState, 'p3', ['Q-0'], 3_000);
  assert.equal(blockedPlay.accepted, false);

  // Timeout before deadline is rejected; timeout at deadline auto-challenges
  const tooEarly = resolveLiarsTimeout(
    afterP1.nextState,
    players,
    afterP1.nextState.turnEndsAt - 1,
    afterP1.nextState.turnId
  );
  assert.equal(tooEarly.accepted, false);

  const onTime = resolveLiarsTimeout(
    afterP1.nextState,
    players,
    afterP1.nextState.turnEndsAt + 10,
    afterP1.nextState.turnId
  );
  assert.equal(onTime.accepted, true);
  assert.equal(onTime.nextState.stage, 'reveal');
  assert.equal(onTime.nextState.reveal?.loserId, 'p3');
});

test('elimination, round progression, winner detection, awards, reactions, and RTDB normalization', () => {
  const players: Record<string, Player> = {
    p1: makePlayer('p1', 'كريم', 1),
    p2: makePlayer('p2', 'نور', 2),
  };

  let state = createInitialLiarsTableState(['p1', 'p2'], 3, 30, 1_000);
  state = {
    ...state,
    lives: { p1: 1, p2: 2 },
    targetCard: 'Q',
    currentTurnPlayerId: 'p1',
    hands: {
      p1: [{ id: 'A-0', rank: 'A' }],
      p2: [{ id: 'Q-0', rank: 'Q' }],
    },
  };

  const reactionRes = setLiarsReaction(state, 'p2', LIARS_QUICK_REACTIONS[0], 1_500);
  assert.equal(reactionRes.accepted, true);
  assert.equal(reactionRes.nextState.reactions.p2.text, LIARS_QUICK_REACTIONS[0]);

  const liePlay = playLiarsCards(reactionRes.nextState, 'p1', ['A-0'], 2_000);
  const reveal = challengeLiarsPlay(liePlay.nextState, 'p2', players, 3_000);
  assert.equal(reveal.nextState.lives.p1, 0);
  assert.equal(reveal.nextState.reveal?.eliminated, true);
  assert.deepEqual(reveal.nextState.eliminatedIds, ['p1']);

  // Simulate RTDB dropping empty array hands
  const rawFromDb = { ...reveal.nextState, hands: { p2: reveal.nextState.hands.p2 } };
  const normalized = normalizeLiarsTableState(rawFromDb);
  assert.deepEqual(normalized.hands.p1, []);

  // Only 1 alive player remains -> match completes with winner p2
  const finished = advanceLiarsAfterReveal(normalized, 8_000);
  assert.equal(finished.completed, true);
  assert.equal(finished.nextState.winnerId, 'p2');

  const awards = computeLiarsAwards(finished.nextState);
  assert.equal(awards.winnerId, 'p2');
  assert.equal(awards.topDetectiveId, 'p2');
  assert.equal(awards.topDetectiveCount, 1);
  assert.equal(awards.biggestLiarId, 'p1');
  assert.equal(awards.biggestLiarCount, 1);
});
