import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVoteAndMaybeFinalize,
  finalizeRoundScoring,
  formatConnectedPlayersAr,
  formatCountdown,
  formatStorytellerRevealedAr,
  generateRoomCode,
  getSortedLeaderboard,
  haveAllEligibleVoted,
  normalizeRoomCode,
  pickNextHost,
  selectNextStoryteller,
  shuffleStoriesOnce,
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

test('generateRoomCode returns 4 uppercase unambiguous letters', () => {
  const code = generateRoomCode(() => 0.25);
  assert.equal(code.length, 4);
  assert.match(code, /^[A-Z]{4}$/);
  assert.equal(normalizeRoomCode('  ab-cd12  '), 'ABCD');
});

test('validation rejects empty nicknames, bad codes, and duplicate stories', () => {
  assert.equal(validateNickname(' ').ok, false);
  assert.equal(validateNickname('أ').ok, false);
  assert.equal(validateNickname('  سارة  ').ok, true);

  assert.equal(validateRoomCodeInput('AB').ok, false);
  assert.equal(validateRoomCodeInput('abcd').ok, true);

  assert.equal(validateStories('كذبة أولى', '', 'حقيقة').ok, false);
  assert.equal(validateStories('نفس القصة', 'نفس القصة', 'حقيقة مختلفة').ok, false);
  assert.equal(validateStories('سافرت إلى اليابان', 'قفزت بالمظلة', 'أجيد العزف على العود').ok, true);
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

test('voting prevents duplicates, blocks storyteller, and finalizes early when all connected eligible vote', () => {
  const room: RoomData = {
    code: 'KZWQ',
    hostId: 'p1',
    phase: 'voting',
    createdAt: 1000,
    players: {
      p1: makePlayer({ id: 'p1', name: 'أحمد', joinedAt: 1 }),
      p2: makePlayer({ id: 'p2', name: 'سارة', joinedAt: 2 }),
      p3: makePlayer({ id: 'p3', name: 'ليلى', joinedAt: 3 }),
      p4: makePlayer({ id: 'p4', name: 'خالد', connected: false, joinedAt: 4 }),
    },
    currentRound: {
      roundNumber: 1,
      storytellerId: 'p1',
      stories: ['كذبة 1', 'حقيقة', 'كذبة 2'],
      trueStoryIndex: 1,
      votingEndsAt: 61_000,
      votes: {},
      scored: false,
    },
  };

  // Storyteller cannot vote
  const selfVote = applyVoteAndMaybeFinalize(room, 'p1', 1);
  assert.equal(selfVote.accepted, false);

  // Player 2 votes correctly (index 1) -> still waiting for p3
  const v1 = applyVoteAndMaybeFinalize(room, 'p2', 1);
  assert.equal(v1.accepted, true);
  assert.equal(v1.nextRoom.phase, 'voting');

  // Duplicate vote from p2 is rejected
  const dup = applyVoteAndMaybeFinalize(v1.nextRoom, 'p2', 0);
  assert.equal(dup.accepted, false);
  assert.equal(dup.nextRoom.currentRound?.votes?.p2, 1);

  // Player 3 votes wrong (index 0) -> p4 is disconnected, so all connected eligible voted!
  const v2 = applyVoteAndMaybeFinalize(v1.nextRoom, 'p3', 0);
  assert.equal(v2.accepted, true);
  assert.equal(v2.nextRoom.phase, 'results');
  assert.equal(v2.nextRoom.currentRound?.endedReason, 'all_voted');
  assert.equal(v2.nextRoom.currentRound?.scored, true);
  assert.equal(v2.nextRoom.players.p2.score, 1);
  assert.equal(v2.nextRoom.players.p3.score, 0);
  assert.equal(v2.nextRoom.players.p1.score, 0);
  assert.deepEqual(v2.nextRoom.currentRound?.awardedPlayerIds, ['p2']);
});

test('finalizeRoundScoring on timeout is strictly idempotent and never double-awards points', () => {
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
      storytellerId: 'p1',
      stories: ['حقيقة', 'كذبة 1', 'كذبة 2'],
      trueStoryIndex: 0,
      votes: { p2: 0 },
      scored: false,
    },
  };

  const once = finalizeRoundScoring(room, 'timeout');
  assert.equal(once.phase, 'results');
  assert.equal(once.players.p2.score, 2);

  // Calling again must be a no-op
  const twice = finalizeRoundScoring(once, 'timeout');
  assert.equal(twice.players.p2.score, 2);
});

test('haveAllEligibleVoted returns false if no connected eligible voters exist', () => {
  const players: Record<string, Player> = {
    p1: makePlayer({ id: 'p1', name: 'أحمد', connected: true }),
    p2: makePlayer({ id: 'p2', name: 'سارة', connected: false }),
  };
  assert.equal(haveAllEligibleVoted(players, 'p1', {}), false);
});

test('leaderboard sorts descending by score with tie-safe ranks and host failover picks next connected player', () => {
  const players: Record<string, Player> = {
    p1: makePlayer({ id: 'p1', name: 'أحمد', score: 1, connected: false, joinedAt: 1 }),
    p2: makePlayer({ id: 'p2', name: 'سارة', score: 3, connected: true, joinedAt: 2 }),
    p3: makePlayer({ id: 'p3', name: 'عمر', score: 3, connected: true, joinedAt: 3 }),
  };

  const board = getSortedLeaderboard(players, ['p2']);
  assert.equal(board[0].player.id, 'p2');
  assert.equal(board[0].rank, 1);
  assert.equal(board[0].gainedThisRound, true);
  assert.equal(board[1].player.id, 'p3');
  assert.equal(board[1].rank, 1);
  assert.equal(board[2].player.id, 'p1');
  assert.equal(board[2].rank, 3);

  assert.equal(pickNextHost(players, 'p1'), 'p2');
  assert.equal(formatCountdown(59_100), '1:00');
  assert.equal(formatCountdown(5_001), '0:06');
  assert.equal(formatCountdown(0), '0:00');

  assert.equal(formatConnectedPlayersAr(1), 'لاعب واحد متصل');
  assert.equal(formatConnectedPlayersAr(2), 'لاعبان متصلان');
  assert.equal(formatConnectedPlayersAr(5), '5 لاعبين متصلين');
  assert.equal(formatStorytellerRevealedAr(0), 'خدعت الجميع بنجاح! لم يكشف أحد حقيقتك');
  assert.equal(formatStorytellerRevealedAr(1), 'لاعب واحد كشف قصتك الحقيقية');
  assert.equal(formatStorytellerRevealedAr(2), 'لاعبان كشفا قصتك الحقيقية');
});
