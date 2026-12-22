import type { ImposterQuestionPair } from './questions';
import {
  DEFAULT_SEEN_JEEM_TEAM1_NAME,
  DEFAULT_SEEN_JEEM_TEAM2_NAME,
  sanitizeSeenJeemCategoryIds,
  sanitizeSeenJeemTeamName,
} from './seenJeemRules';
import {
  LIARS_DEFAULT_LIVES,
  LIARS_DEFAULT_TURN_SECONDS,
  sanitizeLiarsStartingLives,
  sanitizeLiarsTurnSeconds,
} from './liarsTableRules';
import type {
  GameMode,
  LeaderboardEntry,
  Player,
  RoomData,
  RoomSettings,
  RoundEndReason,
  TimerDurationSeconds,
} from './types';

export const VOTING_DURATION_MS = 60_000;
export const MIN_PLAYERS_TO_START = 2;
export const MAX_NICKNAME_LENGTH = 20;
export const MAX_STORY_LENGTH = 180;
export const MIN_STORY_LENGTH = 3;
export const MAX_ANSWER_LENGTH = 120;
export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 15;
export const DEFAULT_MAX_ROUNDS = 5;

export const TIMER_OPTIONS: ReadonlyArray<{ seconds: TimerDurationSeconds; label: string }> = [
  { seconds: 60, label: '60 ثانية' },
  { seconds: 120, label: 'دقيقتين' },
  { seconds: 180, label: '3 دقائق' },
  { seconds: 240, label: '4 دقائق' },
  { seconds: 300, label: '5 دقائق' },
];

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  gameMode: 'two_lies',
  maxRounds: DEFAULT_MAX_ROUNDS,
  timerDurationSeconds: 60,
  cardSubMode: '1v1',
  seenJeemTeam1Name: DEFAULT_SEEN_JEEM_TEAM1_NAME,
  seenJeemTeam2Name: DEFAULT_SEEN_JEEM_TEAM2_NAME,
  seenJeemCategoryIds: [],
  liarsStartingLives: LIARS_DEFAULT_LIVES,
  liarsTurnSeconds: LIARS_DEFAULT_TURN_SECONDS,
};

// Unambiguous uppercase alphabet (omits I, L, O to prevent misreading room codes)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

export function getEffectiveSettings(room: Pick<RoomData, 'settings'> | null | undefined): RoomSettings {
  const s = room?.settings;
  const gameMode: GameMode =
    s?.gameMode === 'imposter'
      ? 'imposter'
      : s?.gameMode === 'card_battle'
        ? 'card_battle'
        : s?.gameMode === 'seen_jeem'
          ? 'seen_jeem'
          : s?.gameMode === 'liars_table'
            ? 'liars_table'
            : 'two_lies';
  const rawMax = typeof s?.maxRounds === 'number' ? Math.round(s.maxRounds) : DEFAULT_MAX_ROUNDS;
  const maxRounds = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, rawMax));
  const validTimers: TimerDurationSeconds[] = [60, 120, 180, 240, 300];
  const timerDurationSeconds: TimerDurationSeconds = validTimers.includes(
    s?.timerDurationSeconds as TimerDurationSeconds
  )
    ? (s!.timerDurationSeconds as TimerDurationSeconds)
    : 60;
  const cardSubMode = s?.cardSubMode === '2v2' ? '2v2' : '1v1';
  const seenJeemTeam1Name = sanitizeSeenJeemTeamName(
    s?.seenJeemTeam1Name,
    DEFAULT_SEEN_JEEM_TEAM1_NAME
  );
  const seenJeemTeam2Name = sanitizeSeenJeemTeamName(
    s?.seenJeemTeam2Name,
    DEFAULT_SEEN_JEEM_TEAM2_NAME
  );
  const seenJeemCategoryIds = sanitizeSeenJeemCategoryIds(s?.seenJeemCategoryIds);
  const liarsStartingLives = sanitizeLiarsStartingLives(s?.liarsStartingLives);
  const liarsTurnSeconds = sanitizeLiarsTurnSeconds(s?.liarsTurnSeconds);

  return {
    gameMode,
    maxRounds,
    timerDurationSeconds,
    cardSubMode,
    seenJeemTeam1Name,
    seenJeemTeam2Name,
    seenJeemCategoryIds,
    liarsStartingLives,
    liarsTurnSeconds,
  };
}

export function getGameModeLabel(mode: GameMode): string {
  if (mode === 'imposter') return 'سؤال الإمبوستر';
  if (mode === 'card_battle') return 'معركة البطاقات DZ';
  if (mode === 'seen_jeem') return 'سين جيم DZ';
  if (mode === 'liars_table') return 'طاولة الكذابين';
  return 'كذبتين وحقيقة';
}

export function formatTimerDurationAr(seconds: number): string {
  const match = TIMER_OPTIONS.find((opt) => opt.seconds === seconds);
  if (match) return match.label;
  if (seconds < 60) return `${seconds} ثانية`;
  return `${Math.round(seconds / 60)} دقائق`;
}

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

export function validateNickname(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { ok: false, error: 'يرجى إدخال اسم لا يقل عن حرفين.' };
  }
  if (trimmed.length > MAX_NICKNAME_LENGTH) {
    return { ok: false, error: `الاسم طويل جداً (الحد الأقصى ${MAX_NICKNAME_LENGTH} حرفاً).` };
  }
  return { ok: true, value: trimmed };
}

export function validateRoomCodeInput(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const code = normalizeRoomCode(raw);
  if (code.length !== 4) {
    return { ok: false, error: 'رمز الغرفة يجب أن يتكون من ٤ أحرف إنجليزية.' };
  }
  return { ok: true, value: code };
}

export function validateStories(
  lie1: string,
  lie2: string,
  truth: string
): { ok: true; values: { lie1: string; lie2: string; truth: string } } | { ok: false; error: string } {
  const l1 = lie1.trim();
  const l2 = lie2.trim();
  const t = truth.trim();

  if (!l1 || !l2 || !t) {
    return { ok: false, error: 'يرجى كتابة جميع القصص الثلاث قبل الإرسال.' };
  }
  if (l1.length < MIN_STORY_LENGTH || l2.length < MIN_STORY_LENGTH || t.length < MIN_STORY_LENGTH) {
    return { ok: false, error: 'كل قصة يجب أن تحتوي على ٣ أحرف على الأقل.' };
  }
  if (l1.length > MAX_STORY_LENGTH || l2.length > MAX_STORY_LENGTH || t.length > MAX_STORY_LENGTH) {
    return { ok: false, error: `الحد الأقصى لكل قصة هو ${MAX_STORY_LENGTH} حرفاً.` };
  }
  const normalized = [l1.toLowerCase(), l2.toLowerCase(), t.toLowerCase()];
  if (new Set(normalized).size < 3) {
    return { ok: false, error: 'يرجى كتابة ٣ قصص مختلفة عن بعضها.' };
  }

  return { ok: true, values: { lie1: l1, lie2: l2, truth: t } };
}

export function validateImposterAnswer(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1) {
    return { ok: false, error: 'يرجى كتابة إجابتك قبل الإرسال.' };
  }
  if (trimmed.length > MAX_ANSWER_LENGTH) {
    return { ok: false, error: `الإجابة طويلة جداً (الحد الأقصى ${MAX_ANSWER_LENGTH} حرفاً).` };
  }
  return { ok: true, value: trimmed };
}

export function shuffleStoriesOnce(
  lie1: string,
  lie2: string,
  truth: string,
  rng: () => number = Math.random
): { stories: [string, string, string]; trueStoryIndex: number } {
  const items: Array<{ text: string; isTruth: boolean }> = [
    { text: lie1.trim(), isTruth: false },
    { text: lie2.trim(), isTruth: false },
    { text: truth.trim(), isTruth: true },
  ];

  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = items[i];
    items[i] = items[j];
    items[j] = temp;
  }

  const trueStoryIndex = items.findIndex((item) => item.isTruth);
  return {
    stories: [items[0].text, items[1].text, items[2].text],
    trueStoryIndex,
  };
}

export function getConnectedPlayers(players: Record<string, Player> | undefined): Player[] {
  if (!players) return [];
  return Object.values(players)
    .filter((p) => p && p.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

export function getAllPlayers(players: Record<string, Player> | undefined): Player[] {
  if (!players) return [];
  return Object.values(players)
    .filter(Boolean)
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

export function selectNextStoryteller(
  players: Record<string, Player> | undefined,
  previousStorytellerId?: string,
  rng: () => number = Math.random
): { storytellerId: string | null; shouldResetCycle: boolean } {
  const connected = getConnectedPlayers(players);
  if (connected.length === 0) {
    return { storytellerId: null, shouldResetCycle: false };
  }

  const unplayed = connected.filter((p) => !p.hasBeenStoryteller);
  if (unplayed.length > 0) {
    const idx = Math.floor(rng() * unplayed.length);
    return { storytellerId: unplayed[idx].id, shouldResetCycle: false };
  }

  const pool =
    connected.length > 1 && previousStorytellerId
      ? connected.filter((p) => p.id !== previousStorytellerId)
      : connected;
  const idx = Math.floor(rng() * pool.length);
  return { storytellerId: pool[idx].id, shouldResetCycle: true };
}

/**
 * Picks 1 unused question pair from IMPOSTER_QUESTIONS.
 * If all questions have been used, resets the pool cleanly.
 */
export function pickUnusedQuestion(
  questions: ReadonlyArray<ImposterQuestionPair>,
  usedQuestionIds: number[] = [],
  rng: () => number = Math.random
): { question: ImposterQuestionPair; nextUsedIds: number[] } {
  const usedSet = new Set(usedQuestionIds);
  const available = questions.filter((q) => !usedSet.has(q.id));

  if (available.length > 0) {
    const chosen = available[Math.floor(rng() * available.length)];
    return {
      question: chosen,
      nextUsedIds: [...usedQuestionIds, chosen.id],
    };
  }

  const chosen = questions[Math.floor(rng() * questions.length)];
  return {
    question: chosen,
    nextUsedIds: [chosen.id],
  };
}

export function pickRandomImposter(
  players: Record<string, Player> | undefined,
  previousImposterId?: string,
  rng: () => number = Math.random
): string | null {
  const connected = getConnectedPlayers(players);
  if (connected.length === 0) return null;
  const pool =
    connected.length > 1 && previousImposterId
      ? connected.filter((p) => p.id !== previousImposterId)
      : connected;
  return pool[Math.floor(rng() * pool.length)].id;
}

export function getEligibleVoterIds(
  players: Record<string, Player> | undefined,
  storytellerId: string
): string[] {
  return getConnectedPlayers(players)
    .filter((p) => p.id !== storytellerId)
    .map((p) => p.id);
}

export function haveAllEligibleVoted(
  players: Record<string, Player> | undefined,
  storytellerId: string,
  votes: Record<string, number> | undefined
): boolean {
  const eligibleIds = getEligibleVoterIds(players, storytellerId);
  if (eligibleIds.length === 0) {
    return false;
  }
  const safeVotes = votes ?? {};
  return eligibleIds.every((id) => typeof safeVotes[id] === 'number');
}

export function finalizeRoundScoring(room: RoomData, reason: RoundEndReason): RoomData {
  const round = room.currentRound;
  if (!round || room.phase !== 'voting' || round.scored) {
    return room;
  }

  const votes = round.votes ?? {};
  const trueIndex = round.trueStoryIndex;
  const updatedPlayers: Record<string, Player> = {};
  const awardedPlayerIds: string[] = [];

  for (const [id, player] of Object.entries(room.players ?? {})) {
    if (!player) continue;
    const isCorrect =
      id !== round.storytellerId &&
      typeof trueIndex === 'number' &&
      votes[id] === trueIndex;

    if (isCorrect) {
      awardedPlayerIds.push(id);
      updatedPlayers[id] = {
        ...player,
        score: (player.score ?? 0) + 1,
      };
    } else {
      updatedPlayers[id] = { ...player };
    }
  }

  return {
    ...room,
    phase: 'results',
    players: updatedPlayers,
    currentRound: {
      ...round,
      votes,
      scored: true,
      awardedPlayerIds,
      endedReason: reason,
    },
  };
}

export function applyVoteAndMaybeFinalize(
  room: RoomData,
  playerId: string,
  storyIndex: number
): { nextRoom: RoomData; accepted: boolean; reason?: string } {
  if (room.phase !== 'voting' || !room.currentRound) {
    return { nextRoom: room, accepted: false, reason: 'التصويت غير متاح حالياً.' };
  }
  if (!room.players?.[playerId]) {
    return { nextRoom: room, accepted: false, reason: 'اللاعب غير موجود في الغرفة.' };
  }
  if (room.currentRound.storytellerId === playerId) {
    return { nextRoom: room, accepted: false, reason: 'لا يمكن للراوي التصويت لقصصه.' };
  }
  if (!Number.isInteger(storyIndex) || storyIndex < 0 || storyIndex > 2) {
    return { nextRoom: room, accepted: false, reason: 'اختيار غير صالح.' };
  }

  const existingVotes = room.currentRound.votes ?? {};
  if (typeof existingVotes[playerId] === 'number') {
    return { nextRoom: room, accepted: false, reason: 'لقد قمت بالتصويت مسبقاً.' };
  }

  const updatedVotes: Record<string, number> = {
    ...existingVotes,
    [playerId]: storyIndex,
  };

  let nextRoom: RoomData = {
    ...room,
    currentRound: {
      ...room.currentRound,
      votes: updatedVotes,
    },
  };

  if (
    nextRoom.currentRound?.storytellerId &&
    haveAllEligibleVoted(nextRoom.players, nextRoom.currentRound.storytellerId, updatedVotes)
  ) {
    nextRoom = finalizeRoundScoring(nextRoom, 'all_voted');
  }

  return { nextRoom, accepted: true };
}

// ============================================================
// Imposter Question ("سؤال الإمبوستر") Pure Rules & Reducers
// ============================================================

export function haveAllConnectedAnswered(
  players: Record<string, Player> | undefined,
  answers: Record<string, string> | undefined
): boolean {
  const connected = getConnectedPlayers(players);
  if (connected.length === 0) return false;
  const safeAnswers = answers ?? {};
  return connected.every((p) => typeof safeAnswers[p.id] === 'string' && safeAnswers[p.id].trim().length > 0);
}

export function haveAllConnectedVotedImposter(
  players: Record<string, Player> | undefined,
  imposterVotes: Record<string, string> | undefined
): boolean {
  const connected = getConnectedPlayers(players);
  if (connected.length === 0) return false;
  const safeVotes = imposterVotes ?? {};
  return connected.every((p) => typeof safeVotes[p.id] === 'string' && safeVotes[p.id].length > 0);
}

export function applyImposterAnswerAndMaybeAdvance(
  room: RoomData,
  playerId: string,
  answerText: string,
  nowMs: number
): { nextRoom: RoomData; accepted: boolean; reason?: string } {
  if (room.phase !== 'answering' || !room.currentRound) {
    return { nextRoom: room, accepted: false, reason: 'مرحلة الإجابة غير نشطة حالياً.' };
  }
  if (!room.players?.[playerId]) {
    return { nextRoom: room, accepted: false, reason: 'اللاعب غير موجود في الغرفة.' };
  }
  const existingAnswers = room.currentRound.answers ?? {};
  if (typeof existingAnswers[playerId] === 'string' && existingAnswers[playerId].trim().length > 0) {
    return { nextRoom: room, accepted: false, reason: 'تم إرسال إجابتك مسبقاً.' };
  }

  const trimmed = answerText.trim();
  if (!trimmed) {
    return { nextRoom: room, accepted: false, reason: 'يرجى كتابة إجابة.' };
  }

  const updatedAnswers: Record<string, string> = {
    ...existingAnswers,
    [playerId]: trimmed,
  };

  if (haveAllConnectedAnswered(room.players, updatedAnswers)) {
    const settings = getEffectiveSettings(room);
    const durationSec = room.currentRound.timerDurationSeconds ?? settings.timerDurationSeconds;
    const timerEndTime = nowMs + durationSec * 1000;
    return {
      accepted: true,
      nextRoom: {
        ...room,
        phase: 'imposter_voting',
        currentRound: {
          ...room.currentRound,
          answers: updatedAnswers,
          timerDurationSeconds: durationSec,
          timerEndTime,
          votingEndsAt: timerEndTime,
          imposterVotes: {},
          scored: false,
        },
      },
    };
  }

  return {
    accepted: true,
    nextRoom: {
      ...room,
      currentRound: {
        ...room.currentRound,
        answers: updatedAnswers,
      },
    },
  };
}

export function advanceImposterToVoting(
  room: RoomData,
  nowMs: number,
  forceAdvanced: boolean
): RoomData {
  if (room.phase !== 'answering' || !room.currentRound) {
    return room;
  }
  const settings = getEffectiveSettings(room);
  const durationSec = room.currentRound.timerDurationSeconds ?? settings.timerDurationSeconds;
  const timerEndTime = nowMs + durationSec * 1000;
  return {
    ...room,
    phase: 'imposter_voting',
    currentRound: {
      ...room.currentRound,
      answers: room.currentRound.answers ?? {},
      timerDurationSeconds: durationSec,
      timerEndTime,
      votingEndsAt: timerEndTime,
      imposterVotes: {},
      scored: false,
      forceAdvanced,
    },
  };
}

/**
 * Pure idempotent scoring transition for Imposter Question mode:
 * - Every player who correctly voted for the Imposter receives +1 point.
 * - If the Imposter did NOT get the strictly highest number of votes (escaped), the Imposter receives +2 points.
 */
export function finalizeImposterRoundScoring(room: RoomData, reason: RoundEndReason): RoomData {
  const round = room.currentRound;
  if (!round || room.phase !== 'imposter_voting' || round.scored || !round.imposterId) {
    return room;
  }

  const votes = round.imposterVotes ?? {};
  const imposterId = round.imposterId;
  const voteCounts: Record<string, number> = {};
  const correctVoterIds: string[] = [];

  for (const [voterId, targetId] of Object.entries(votes)) {
    if (!targetId || voterId === targetId) continue;
    voteCounts[targetId] = (voteCounts[targetId] ?? 0) + 1;
    if (targetId === imposterId && voterId !== imposterId) {
      correctVoterIds.push(voterId);
    }
  }

  const imposterVoteCount = voteCounts[imposterId] ?? 0;
  let maxOtherVoteCount = 0;
  for (const [targetId, count] of Object.entries(voteCounts)) {
    if (targetId !== imposterId && count > maxOtherVoteCount) {
      maxOtherVoteCount = count;
    }
  }

  const imposterCaught = imposterVoteCount > 0 && imposterVoteCount > maxOtherVoteCount;
  const imposterEscaped = !imposterCaught;
  const imposterAwardedPoints = imposterEscaped ? 2 : 0;

  const correctSet = new Set(correctVoterIds);
  const updatedPlayers: Record<string, Player> = {};
  const awardedPlayerIds: string[] = [];

  for (const [id, player] of Object.entries(room.players ?? {})) {
    if (!player) continue;
    let delta = 0;
    if (correctSet.has(id)) {
      delta += 1;
    }
    if (id === imposterId && imposterEscaped) {
      delta += 2;
    }
    if (delta > 0) {
      awardedPlayerIds.push(id);
    }
    updatedPlayers[id] = {
      ...player,
      score: (player.score ?? 0) + delta,
    };
  }

  return {
    ...room,
    phase: 'results',
    players: updatedPlayers,
    currentRound: {
      ...round,
      imposterVotes: votes,
      scored: true,
      imposterEscaped,
      imposterAwardedPoints,
      correctVoterIds,
      awardedPlayerIds,
      endedReason: reason,
    },
  };
}

export function applyImposterVoteAndMaybeFinalize(
  room: RoomData,
  voterId: string,
  targetPlayerId: string
): { nextRoom: RoomData; accepted: boolean; reason?: string } {
  if (room.phase !== 'imposter_voting' || !room.currentRound) {
    return { nextRoom: room, accepted: false, reason: 'التصويت غير متاح حالياً.' };
  }
  if (!room.players?.[voterId] || !room.players?.[targetPlayerId]) {
    return { nextRoom: room, accepted: false, reason: 'اللاعب غير موجود في الغرفة.' };
  }
  if (voterId === targetPlayerId) {
    return { nextRoom: room, accepted: false, reason: 'لا يمكنك التصويت لنفسك.' };
  }

  const existingVotes = room.currentRound.imposterVotes ?? {};
  if (typeof existingVotes[voterId] === 'string' && existingVotes[voterId].length > 0) {
    return { nextRoom: room, accepted: false, reason: 'لقد قمت بالتصويت مسبقاً.' };
  }

  const updatedVotes: Record<string, string> = {
    ...existingVotes,
    [voterId]: targetPlayerId,
  };

  let nextRoom: RoomData = {
    ...room,
    currentRound: {
      ...room.currentRound,
      imposterVotes: updatedVotes,
    },
  };

  if (haveAllConnectedVotedImposter(nextRoom.players, updatedVotes)) {
    nextRoom = finalizeImposterRoundScoring(nextRoom, 'all_voted');
  }

  return { nextRoom, accepted: true };
}

export function pickNextHost(
  players: Record<string, Player> | undefined,
  currentHostId: string
): string | null {
  if (!players) return null;
  if (players[currentHostId]?.connected) {
    return currentHostId;
  }
  const connected = getConnectedPlayers(players);
  if (connected.length > 0) {
    return connected[0].id;
  }
  return currentHostId;
}

export function getSortedLeaderboard(
  players: Record<string, Player> | undefined,
  awardedPlayerIds: string[] = [],
  round?: RoomData['currentRound']
): LeaderboardEntry[] {
  const awardedSet = new Set(awardedPlayerIds);
  const sorted = getAllPlayers(players).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.connected !== b.connected) return a.connected ? -1 : 1;
    return a.joinedAt - b.joinedAt;
  });

  let currentRank = 1;
  return sorted.map((player, index) => {
    if (index > 0 && sorted[index - 1].score > player.score) {
      currentRank = index + 1;
    }

    let pointsDeltaThisRound = 0;
    if (round?.gameMode === 'imposter') {
      if (round.correctVoterIds?.includes(player.id)) {
        pointsDeltaThisRound += 1;
      }
      if (round.imposterId === player.id && round.imposterEscaped) {
        pointsDeltaThisRound += round.imposterAwardedPoints ?? 2;
      }
    } else if (awardedSet.has(player.id)) {
      pointsDeltaThisRound = 1;
    }

    return {
      player,
      rank: currentRank,
      gainedThisRound: pointsDeltaThisRound > 0,
      pointsDeltaThisRound,
    };
  });
}

export function isFinalRound(room: Pick<RoomData, 'settings' | 'currentRound'> | null | undefined): boolean {
  if (!room?.currentRound) return false;
  const { maxRounds } = getEffectiveSettings(room);
  return room.currentRound.roundNumber >= maxRounds;
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatConnectedPlayersAr(count: number): string {
  if (count === 0) return 'لا يوجد لاعبون متصلون';
  if (count === 1) return 'لاعب واحد متصل';
  if (count === 2) return 'لاعبان متصلان';
  if (count <= 10) return `${count} لاعبين متصلين`;
  return `${count} لاعباً متصلاً`;
}

export function formatStorytellerRevealedAr(correctCount: number): string {
  if (correctCount === 0) return 'خدعت الجميع بنجاح! لم يكشف أحد حقيقتك';
  if (correctCount === 1) return 'لاعب واحد كشف قصتك الحقيقية';
  if (correctCount === 2) return 'لاعبان كشفا قصتك الحقيقية';
  if (correctCount <= 10) return `كشف ${correctCount} لاعبين قصتك الحقيقية`;
  return `كشف ${correctCount} لاعباً قصتك الحقيقية`;
}
