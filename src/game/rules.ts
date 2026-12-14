import type { LeaderboardEntry, Player, RoomData, RoundEndReason } from './types';

export const VOTING_DURATION_MS = 60_000;
export const MIN_PLAYERS_TO_START = 2;
export const MAX_NICKNAME_LENGTH = 20;
export const MAX_STORY_LENGTH = 180;
export const MIN_STORY_LENGTH = 3;

// Unambiguous uppercase alphabet (omits I, L, O to prevent misreading room codes)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ';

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

  // Fisher-Yates shuffle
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

/**
 * Selects the next storyteller among connected players.
 * Prioritizes players who have not been storyteller yet; resets cycle once everyone has played.
 */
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

  // Everyone connected has played: reset cycle and avoid immediate repeat if >1 player
  const pool =
    connected.length > 1 && previousStorytellerId
      ? connected.filter((p) => p.id !== previousStorytellerId)
      : connected;
  const idx = Math.floor(rng() * pool.length);
  return { storytellerId: pool[idx].id, shouldResetCycle: true };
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

/**
 * Pure atomic scoring transition used inside Firebase runTransaction.
 * Idempotent: if currentRound.scored is already true, returns the room unchanged.
 */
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

/**
 * Pure atomic vote reducer used inside Firebase runTransaction.
 * Prevents duplicate votes, storyteller self-voting, and out-of-range indices.
 * Automatically finalizes the round if all connected eligible players have voted.
 */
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

  if (haveAllEligibleVoted(nextRoom.players, nextRoom.currentRound!.storytellerId, updatedVotes)) {
    nextRoom = finalizeRoundScoring(nextRoom, 'all_voted');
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
  awardedPlayerIds: string[] = []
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
    return {
      player,
      rank: currentRank,
      gainedThisRound: awardedSet.has(player.id),
    };
  });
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

