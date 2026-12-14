import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { db } from './config';
import {
  VOTING_DURATION_MS,
  applyVoteAndMaybeFinalize,
  finalizeRoundScoring,
  generateRoomCode,
  getConnectedPlayers,
  MIN_PLAYERS_TO_START,
  normalizeRoomCode,
  pickNextHost,
  selectNextStoryteller,
  shuffleStoriesOnce,
} from '../game/rules';
import type { Player, RoomData, RoundEndReason } from '../game/types';

const ROOMS_PATH = 'rooms';

function roomRef(code: string) {
  return ref(db, `${ROOMS_PATH}/${code}`);
}

function playerRef(code: string, playerId: string) {
  return ref(db, `${ROOMS_PATH}/${code}/players/${playerId}`);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefinedDeep(v);
      }
    }
    return clean as T;
  }
  return value;
}

export function subscribeServerTimeOffset(onOffset: (offsetMs: number) => void): Unsubscribe {
  const offsetRef = ref(db, '.info/serverTimeOffset');
  return onValue(offsetRef, (snap) => {
    const val = snap.val();
    onOffset(typeof val === 'number' ? val : 0);
  });
}

export function subscribeConnectionState(onConnected: (isConnected: boolean) => void): Unsubscribe {
  const connRef = ref(db, '.info/connected');
  return onValue(connRef, (snap) => {
    onConnected(snap.val() === true);
  });
}

export function subscribeToRoom(
  code: string,
  onData: (room: RoomData | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const normalized = normalizeRoomCode(code);
  return onValue(
    roomRef(normalized),
    (snap) => {
      const val = snap.val() as RoomData | null;
      onData(val);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function setupPlayerPresence(code: string, playerId: string): Unsubscribe {
  const normalized = normalizeRoomCode(code);
  const connRef = ref(db, '.info/connected');
  const playerConnectedRef = ref(db, `${ROOMS_PATH}/${normalized}/players/${playerId}/connected`);

  return onValue(connRef, (snap) => {
    if (snap.val() === true) {
      onDisconnect(playerConnectedRef)
        .set(false)
        .then(() => set(playerConnectedRef, true))
        .catch(() => {
          // Ignore transient disconnect setup race if player already left
        });
    }
  });
}

export async function createRoom(
  playerId: string,
  nickname: string,
  serverTimeOffset: number
): Promise<string> {
  const now = Date.now() + serverTimeOffset;
  const hostPlayer: Player = {
    id: playerId,
    name: nickname,
    score: 0,
    connected: true,
    joinedAt: now,
    hasBeenStoryteller: false,
    avatarIndex: Math.floor(Math.random() * 8),
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRoomCode();
    const targetRef = roomRef(code);
    const newRoom: RoomData = {
      code,
      hostId: playerId,
      phase: 'lobby',
      createdAt: now,
      players: {
        [playerId]: hostPlayer,
      },
    };

    const result = await runTransaction(targetRef, (existing) => {
      if (existing !== null) {
        return undefined; // Abort and retry a different room code
      }
      return stripUndefinedDeep(newRoom);
    });

    if (result.committed) {
      return code;
    }
  }

  throw new Error('تعذر إنشاء رمز غرفة جديد، يرجى المحاولة مرة أخرى.');
}

export async function joinRoom(
  rawCode: string,
  playerId: string,
  nickname: string,
  serverTimeOffset: number
): Promise<string> {
  const code = normalizeRoomCode(rawCode);
  const snap = await get(roomRef(code));
  if (!snap.exists()) {
    throw new Error('لم يتم العثور على غرفة بهذا الرمز. تأكد من الرمز وحاول مجدداً.');
  }

  const room = snap.val() as RoomData;
  const existingPlayer = room.players?.[playerId];

  if (existingPlayer) {
    await update(playerRef(code, playerId), {
      name: nickname,
      connected: true,
    });
    return code;
  }

  const existingCount = Object.keys(room.players ?? {}).length;
  const now = Date.now() + serverTimeOffset;
  const newPlayer: Player = {
    id: playerId,
    name: nickname,
    score: 0,
    connected: true,
    joinedAt: now,
    hasBeenStoryteller: false,
    avatarIndex: existingCount % 8,
  };

  await set(playerRef(code, playerId), stripUndefinedDeep(newPlayer));
  return code;
}

export async function leaveRoom(code: string, playerId: string, isLobby: boolean): Promise<void> {
  const normalized = normalizeRoomCode(code);
  const playerConnectedRef = ref(db, `${ROOMS_PATH}/${normalized}/players/${playerId}/connected`);
  try {
    await onDisconnect(playerConnectedRef).cancel();
  } catch {
    // ignore
  }

  if (isLobby) {
    await remove(playerRef(normalized, playerId));
  } else {
    await set(playerConnectedRef, false);
  }
}

export async function ensureActiveHost(code: string): Promise<void> {
  const normalized = normalizeRoomCode(code);
  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || !current.players) return current;
    const nextHost = pickNextHost(current.players, current.hostId);
    if (!nextHost || nextHost === current.hostId) {
      return undefined;
    }
    return {
      ...current,
      hostId: nextHost,
    };
  });
}

export async function startGameOrNextRound(code: string, requesterId: string): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه بدء الجولة.';
      return undefined;
    }
    if (current.phase !== 'lobby' && current.phase !== 'results') {
      return undefined;
    }

    const connected = getConnectedPlayers(current.players);
    if (connected.length < MIN_PLAYERS_TO_START) {
      rejectionMessage = 'تحتاج إلى لاعبين متصلين على الأقل لبدء اللعبة.';
      return undefined;
    }

    const previousStorytellerId = current.currentRound?.storytellerId;
    const { storytellerId, shouldResetCycle } = selectNextStoryteller(
      current.players,
      previousStorytellerId
    );
    if (!storytellerId) {
      rejectionMessage = 'لا يوجد لاعبون متصلون لاختيار الراوي.';
      return undefined;
    }

    const updatedPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(current.players)) {
      if (!player) continue;
      updatedPlayers[id] = {
        ...player,
        hasBeenStoryteller: shouldResetCycle
          ? id === storytellerId
          : player.hasBeenStoryteller || id === storytellerId,
      };
    }

    const nextRoundNumber = (current.currentRound?.roundNumber ?? 0) + 1;

    return stripUndefinedDeep({
      ...current,
      phase: 'submission',
      players: updatedPlayers,
      currentRound: {
        roundNumber: nextRoundNumber,
        storytellerId,
        scored: false,
      },
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function reassignStoryteller(code: string, requesterId: string): Promise<void> {
  const normalized = normalizeRoomCode(code);
  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.hostId !== requesterId || current.phase !== 'submission') {
      return undefined;
    }
    const previousId = current.currentRound?.storytellerId;
    const { storytellerId, shouldResetCycle } = selectNextStoryteller(current.players, previousId);
    if (!storytellerId) return undefined;

    const updatedPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(current.players)) {
      if (!player) continue;
      updatedPlayers[id] = {
        ...player,
        hasBeenStoryteller: shouldResetCycle
          ? id === storytellerId
          : player.hasBeenStoryteller || id === storytellerId,
      };
    }

    return stripUndefinedDeep({
      ...current,
      players: updatedPlayers,
      currentRound: {
        roundNumber: current.currentRound?.roundNumber ?? 1,
        storytellerId,
        scored: false,
      },
    } satisfies RoomData);
  });
}

export async function submitStories(
  code: string,
  storytellerId: string,
  lie1: string,
  lie2: string,
  truth: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  // Shuffle ONCE before saving into the database
  const { stories, trueStoryIndex } = shuffleStoriesOnce(lie1, lie2, truth);
  const votingEndsAt = Date.now() + serverTimeOffset + VOTING_DURATION_MS;
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || !current.currentRound) return current;
    if (current.phase !== 'submission') {
      rejectionMessage = 'تم إرسال القصص بالفعل.';
      return undefined;
    }
    if (current.currentRound.storytellerId !== storytellerId) {
      rejectionMessage = 'ليس دورك لكتابة القصص في هذه الجولة.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      phase: 'voting',
      currentRound: {
        ...current.currentRound,
        stories,
        trueStoryIndex,
        votingEndsAt,
        votes: {},
        scored: false,
      },
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function castVote(
  code: string,
  playerId: string,
  storyIndex: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    const outcome = applyVoteAndMaybeFinalize(current, playerId, storyIndex);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر تسجيل صوتك.';
      return undefined;
    }
    return stripUndefinedDeep(outcome.nextRoom);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function finalizeVotingPhase(
  code: string,
  reason: RoundEndReason
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'voting' || !current.currentRound || current.currentRound.scored) {
      return undefined;
    }
    return stripUndefinedDeep(finalizeRoundScoring(current, reason));
  });
}
