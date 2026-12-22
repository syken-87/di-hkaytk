import test from 'node:test';
import assert from 'node:assert/strict';
import { IMPOSTER_QUESTIONS } from './questions';
import {
  advanceImposterToVoting,
  applyImposterAnswerAndMaybeAdvance,
  applyImposterVoteAndMaybeFinalize,
  applyVoteAndMaybeFinalize,
  finalizeImposterRoundScoring,
  finalizeRoundScoring,
  formatConnectedPlayersAr,
  formatCountdown,
  formatStorytellerRevealedAr,
  formatTimerDurationAr,
  generateRoomCode,
  getEffectiveSettings,
  getSortedLeaderboard,
  haveAllEligibleVoted,
  isFinalRound,
  normalizeRoomCode,
  pickNextHost,
  pickRandomImposter,
  pickUnusedQuestion,
  selectNextStoryteller,
  shuffleStoriesOnce,
  validateImposterAnswer,
  validateNickname,
  validateRoomCodeInput,
  validateStories,
} from './rules';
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

test('IMPOSTER_QUESTIONS contains all 100 unique Arabic question pairs', () => {
  assert.equal(IMPOSTER_QUESTIONS.length, 100);
  const ids = new Set(IMPOSTER_QUESTIONS.map((q) => q.id));
  assert.equal(ids.size, 100);
  for (const q of IMPOSTER_QUESTIONS) {
    assert.ok(q.normal.trim().length > 0);
    assert.ok(q.imposter.trim().length > 0);
  }
});

test('generateRoomCode returns 4 uppercase unambiguous letters', () => {
  const code = generateRoomCode(() => 0.25);
  assert.equal(code.length, 4);
  assert.match(code, /^[A-Z]{4}$/);
  assert.equal(normalizeRoomCode('  ab-cd12  '), 'ABCD');
});

test('validation rejects empty nicknames, bad codes, duplicate stories, and empty imposter answers', () => {
  assert.equal(validateNickname(' ').ok, false);
  assert.equal(validateNickname('أ').ok, false);
  assert.equal(validateNickname('  سارة  ').ok, true);

  assert.equal(validateRoomCodeInput('AB').ok, false);
  assert.equal(validateRoomCodeInput('abcd').ok, true);

  assert.equal(validateStories('كذبة أولى', '', 'حقيقة').ok, false);
  assert.equal(validateStories('نفس القصة', 'نفس القصة', 'حقيقة مختلفة').ok, false);
  assert.equal(validateStories('سافرت إلى اليابان', 'قفزت بالمظلة', 'أجيد العزف على العود').ok, true);

  assert.equal(validateImposterAnswer('   ').ok, false);
  assert.equal(validateImposterAnswer('البحر').ok, true);
});

test('getEffectiveSettings clamps rounds 1..15 and validates timers 60..300', () => {
  assert.deepEqual(getEffectiveSettings(null), {
    gameMode: 'two_lies',
    maxRounds: 5,
    timerDurationSeconds: 60,
    cardSubMode: '1v1',
    seenJeemTeam1Name: 'الفريق الأول',
    seenJeemTeam2Name: 'الفريق الثاني',
    seenJeemCategoryIds: [],
    liarsStartingLives: 3,
    liarsTurnSeconds: 30,
  });

  const clamped = getEffectiveSettings({
    settings: { gameMode: 'imposter', maxRounds: 99, timerDurationSeconds: 180 },
  });
  assert.equal(clamped.gameMode, 'imposter');
  assert.equal(clamped.maxRounds, 15);
  assert.equal(clamped.timerDurationSeconds, 180);
  assert.equal(formatTimerDurationAr(120), 'دقيقتين');
  assert.equal(formatTimerDurationAr(300), '5 دقائق');
});

test('shuffleStoriesOnce preserves all 3 stories and accurately tracks trueStoryIndex', () => {
  const { stories, trueStoryIndex } = shuffleStoriesOnce('كذبة 1', 'كذبة 2', 'هذه هي الحقيقة', () => 0.1);
  assert.equal(stories.length, 3);
  assert.equal(stories[trueStoryIndex], 'هذه هي الحقيقة');
  assert.ok(stories.includes('كذبة 1'));
  assert.ok(stories.includes('كذبة 2'));
});

test('selectNextStoryteller prioritizes unplayed players and resets cycle when all have played', () => {
  const players: Record<string, Player> = {
    p1: makePlayer({ id: 'p1', name: 'أحمد', hasBeenStoryteller: true, joinedAt: 1 }),
    p2: makePlayer({ id: 'p2', name: 'سارة', hasBeenStoryteller: false, joinedAt: 2 }),
    p3: makePlayer({ id: 'p3', name: 'عمر', hasBeenStoryteller: false, connected: false, joinedAt: 3 }),
  };

  const first = selectNextStoryteller(players, 'p1', () => 0);
  assert.equal(first.storytellerId, 'p2');
  assert.equal(first.shouldResetCycle, false);

  players.p2.hasBeenStoryteller = true;
  const reset = selectNextStoryteller(players, 'p2', () => 0);
  assert.equal(reset.storytellerId, 'p1');
  assert.equal(reset.shouldResetCycle, true);
});

test('pickUnusedQuestion avoids previously used IDs and resets once exhausted', () => {
  const miniBank = IMPOSTER_QUESTIONS.slice(0, 3);
  const first = pickUnusedQuestion(miniBank, [1, 2], () => 0);
  assert.equal(first.question.id, 3);
  assert.deepEqual(first.nextUsedIds, [1, 2, 3]);

  const reset = pickUnusedQuestion(miniBank, [1, 2, 3], () => 0);
  assert.equal(reset.question.id, 1);
  assert.deepEqual(reset.nextUsedIds, [1]);
});

test('Two Lies voting prevents duplicates, blocks storyteller, and finalizes early', () => {
  const room: RoomData = {
    code: 'KZWQ',
    hostId: 'p1',
    phase: 'voting',
    createdAt: 1000,
    settings: { gameMode: 'two_lies', maxRounds: 3, timerDurationSeconds: 120 },
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'ليلى', joinedAt: 3 }),
      p4: makePlayer({ id: 'p4', name: 'خالد', connected: false, joinedAt: 4 }),
    },
    currentRound: {
      roundNumber: 1,
      gameMode: 'two_lies',
      storytellerId: 'p1',
      stories: ['كذبة 1', 'حقيقة', 'كذبة 2'],
      trueStoryIndex: 1,
      timerEndTime: 121_000,
      votingEndsAt: 121_000,
      votes: {},
      scored: false,
    },
  };

  assert.equal(applyVoteAndMaybeFinalize(room, 'p1', 1).accepted, false);

  const v1 = applyVoteAndMaybeFinalize(room, 'p2', 1);
  assert.equal(v1.accepted, true);
  assert.equal(v1.nextRoom.phase, 'voting');

  const dup = applyVoteAndMaybeFinalize(v1.nextRoom, 'p2', 0);
  assert.equal(dup.accepted, false);

  const v2 = applyVoteAndMaybeFinalize(v1.nextRoom, 'p3', 0);
  assert.equal(v2.accepted, true);
  assert.equal(v2.nextRoom.phase, 'results');
  assert.equal(v2.nextRoom.players.p2.score, 1);
  assert.equal(v2.nextRoom.players.p3.score, 0);
});

test('Imposter answering auto-advances when all connected submit and sets synced timerEndTime', () => {
  const room: RoomData = {
    code: 'IMPQ',
    hostId: 'p1',
    phase: 'answering',
    createdAt: 1000,
    settings: { gameMode: 'imposter', maxRounds: 2, timerDurationSeconds: 180 },
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'عمر', joinedAt: 3 }),
    },
    currentRound: {
      roundNumber: 1,
      gameMode: 'imposter',
      questionId: 1,
      normalQuestion: IMPOSTER_QUESTIONS[0].normal,
      imposterQuestion: IMPOSTER_QUESTIONS[0].imposter,
      imposterId: 'p3',
      timerDurationSeconds: 180,
      answers: {},
      scored: false,
    },
  };

  const a1 = applyImposterAnswerAndMaybeAdvance(room, 'p1', 'غرفتي', 5000);
  assert.equal(a1.accepted, true);
  assert.equal(a1.nextRoom.phase, 'answering');

  // Duplicate answer blocked
  assert.equal(applyImposterAnswerAndMaybeAdvance(a1.nextRoom, 'p1', 'آخر', 5000).accepted, false);

  const a2 = applyImposterAnswerAndMaybeAdvance(a1.nextRoom, 'p2', 'البحر', 5500);
  assert.equal(a2.nextRoom.phase, 'answering');

  const a3 = applyImposterAnswerAndMaybeAdvance(a2.nextRoom, 'p3', 'المطبخ', 6000);
  assert.equal(a3.accepted, true);
  assert.equal(a3.nextRoom.phase, 'imposter_voting');
  assert.equal(a3.nextRoom.currentRound?.timerEndTime, 6000 + 180_000);
});

test('Imposter voting prevents self-vote and awards +1 to correct voters when Imposter is caught (0 for Imposter)', () => {
  const baseRoom: RoomData = {
    code: 'IMPQ',
    hostId: 'p1',
    phase: 'answering',
    createdAt: 1000,
    settings: { gameMode: 'imposter', maxRounds: 2, timerDurationSeconds: 120 },
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'عمر', joinedAt: 3 }),
    },
    currentRound: {
      roundNumber: 1,
      gameMode: 'imposter',
      questionId: 1,
      normalQuestion: IMPOSTER_QUESTIONS[0].normal,
      imposterQuestion: IMPOSTER_QUESTIONS[0].imposter,
      imposterId: 'p3',
      timerDurationSeconds: 120,
      answers: { p1: 'غرفتي', p2: 'البحر', p3: 'المطبخ' },
      scored: false,
    },
  };

  const votingRoom = advanceImposterToVoting(baseRoom, 10_000, false);
  assert.equal(votingRoom.phase, 'imposter_voting');

  // Cannot vote for self
  assert.equal(applyImposterVoteAndMaybeFinalize(votingRoom, 'p1', 'p1').accepted, false);

  const v1 = applyImposterVoteAndMaybeFinalize(votingRoom, 'p1', 'p3');
  assert.equal(v1.accepted, true);
  // Duplicate vote rejected
  assert.equal(applyImposterVoteAndMaybeFinalize(v1.nextRoom, 'p1', 'p2').accepted, false);

  const v2 = applyImposterVoteAndMaybeFinalize(v1.nextRoom, 'p2', 'p3');
  assert.equal(v2.nextRoom.phase, 'imposter_voting');

  const v3 = applyImposterVoteAndMaybeFinalize(v2.nextRoom, 'p3', 'p1');
  assert.equal(v3.nextRoom.phase, 'results');
  assert.equal(v3.nextRoom.currentRound?.imposterEscaped, false);
  assert.equal(v3.nextRoom.currentRound?.imposterAwardedPoints, 0);
  assert.equal(v3.nextRoom.players.p1.score, 1);
  assert.equal(v3.nextRoom.players.p2.score, 1);
  assert.equal(v3.nextRoom.players.p3.score, 0);
});

test('Imposter gets +2 points when escaping (not highest votes) while correct voter still gets +1', () => {
  const room: RoomData = {
    code: 'IMPQ',
    hostId: 'p1',
    phase: 'imposter_voting',
    createdAt: 1000,
    settings: { gameMode: 'imposter', maxRounds: 1, timerDurationSeconds: 60 },
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'عمر', joinedAt: 3 }),
    },
    currentRound: {
      roundNumber: 1,
      gameMode: 'imposter',
      questionId: 1,
      normalQuestion: IMPOSTER_QUESTIONS[0].normal,
      imposterQuestion: IMPOSTER_QUESTIONS[0].imposter,
      imposterId: 'p3',
      imposterVotes: {
        p1: 'p3', // 1 vote for imposter (correct -> +1)
        p2: 'p1', // 1 vote for p1
        p3: 'p1', // 2nd vote for p1 -> p1 has highest votes, imposter escapes (+2)!
      },
      scored: false,
    },
  };

  const finalized = finalizeImposterRoundScoring(room, 'all_voted');
  assert.equal(finalized.phase, 'results');
  assert.equal(finalized.currentRound?.imposterEscaped, true);
  assert.equal(finalized.currentRound?.imposterAwardedPoints, 2);
  assert.equal(finalized.players.p1.score, 1);
  assert.equal(finalized.players.p2.score, 0);
  assert.equal(finalized.players.p3.score, 2);
  assert.equal(isFinalRound(finalized), true);

  // Strict idempotency check
  const twice = finalizeImposterRoundScoring(finalized, 'timeout');
  assert.equal(twice.players.p3.score, 2);
  assert.equal(twice.players.p1.score, 1);

  const board = getSortedLeaderboard(finalized.players, finalized.currentRound?.awardedPlayerIds, finalized.currentRound);
  assert.equal(board[0].player.id, 'p3');
  assert.equal(board[0].pointsDeltaThisRound, 2);
  assert.equal(board[1].player.id, 'p1');
  assert.equal(board[1].pointsDeltaThisRound, 1);
});

test('finalizeRoundScoring on timeout is strictly idempotent and helper utilities work', () => {
  const room: RoomData = {
    code: 'ABCD',
    hostId: 'p1',
    phase: 'voting',
    createdAt: 1000,
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', score: 2 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', score: 1 }),
    },
    currentRound: {
      roundNumber: 2,
      gameMode: 'two_lies',
      storytellerId: 'p1',
      stories: ['حقيقة', 'كذبة 1', 'كذبة 2'],
      trueStoryIndex: 0,
      votes: { p2: 0 },
      scored: false,
    },
  };

  const once = finalizeRoundScoring(room, 'timeout');
  assert.equal(once.players.p2.score, 2);
  const twice = finalizeRoundScoring(once, 'timeout');
  assert.equal(twice.players.p2.score, 2);

  assert.equal(haveAllEligibleVoted(room.players, 'p1', {}), false);
  assert.equal(pickRandomImposter(room.players, 'p1', () => 0), 'p2');
  assert.equal(pickNextHost({ p1: makePlayer({ id: 'p1', name: 'أ', connected: false }), p2: makePlayer({ id: 'p2', name: 'ب', connected: true }) }, 'p1'), 'p2');
  assert.equal(formatCountdown(125_000), '2:05');
  assert.equal(formatConnectedPlayersAr(2), 'لاعبان متصلان');
  assert.equal(formatStorytellerRevealedAr(1), 'لاعب واحد كشف قصتك الحقيقية');
});
