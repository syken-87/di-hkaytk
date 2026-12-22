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
import { IMPOSTER_QUESTIONS } from '../game/questions';
import {
  CARD_BATTLE_ROULETTE_DURATION_MS,
  CARD_BATTLE_SQUAD_SIZE,
  advanceCardBattleAfterClash,
  applyCardPickAndMaybeResolve,
  autoFillLoadout,
  createInitialLoadout,
  haveAllFightersReadyInShop,
  pickRandomMapAndSeason,
  validateCardBattleLobbyReady,
} from '../game/cardBattleRules';
import {
  DEFAULT_ROOM_SETTINGS,
  MIN_PLAYERS_TO_START,
  advanceImposterToVoting,
  applyImposterAnswerAndMaybeAdvance,
  applyImposterVoteAndMaybeFinalize,
  applyVoteAndMaybeFinalize,
  finalizeImposterRoundScoring,
  finalizeRoundScoring,
  generateRoomCode,
  getConnectedPlayers,
  getEffectiveSettings,
  normalizeRoomCode,
  pickNextHost,
  pickRandomImposter,
  pickUnusedQuestion,
  selectNextStoryteller,
  shuffleStoriesOnce,
} from '../game/rules';
import {
  activateSeenJeemLifeline,
  adjustSeenJeemScore,
  awardSeenJeemQuestion,
  createInitialSeenJeemState,
  openSeenJeemQuestion,
  revealSeenJeemAnswer,
  validateSeenJeemSetup,
} from '../game/seenJeemRules';
import {
  LIARS_DEFAULT_LIVES,
  LIARS_DEFAULT_TURN_SECONDS,
  advanceLiarsAfterReveal,
  challengeLiarsPlay,
  createInitialLiarsTableState,
  playLiarsCards,
  resolveLiarsTimeout,
  setLiarsReaction,
  validateLiarsLobbyReady,
} from '../game/liarsTableRules';
import type {
  CardBattleState,
  Player,
  PlayerCardLoadout,
  RoomData,
  RoomSettings,
  RoundEndReason,
  SeenJeemLifelineKey,
  SeenJeemTeamId,
  TeamColor,
} from '../game/types';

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
    team: 'red',
  };

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRoomCode();
    const targetRef = roomRef(code);
    const newRoom: RoomData = {
      code,
      hostId: playerId,
      phase: 'lobby',
      createdAt: now,
      settings: { ...DEFAULT_ROOM_SETTINGS },
      usedQuestionIds: [],
      players: {
        [playerId]: hostPlayer,
      },
    };

    const result = await runTransaction(targetRef, (existing) => {
      if (existing !== null) {
        return undefined;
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

  const connectedPlayers = getConnectedPlayers(room.players);
  const redCount = connectedPlayers.filter((p) => p.team === 'red').length;
  const blueCount = connectedPlayers.filter((p) => p.team === 'blue').length;
  const defaultTeam: TeamColor = redCount <= blueCount ? 'red' : 'blue';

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
    team: defaultTeam,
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

export async function updateRoomSettings(
  code: string,
  requesterId: string,
  partial: Partial<RoomSettings>
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه تعديل الإعدادات.';
      return undefined;
    }
    if (current.phase !== 'lobby') {
      return undefined;
    }

    const prev = getEffectiveSettings(current);
    // Default Shop/Draft timer to 120s when switching into Card Battle mode
    const autoTimer =
      partial.gameMode === 'card_battle' &&
      prev.gameMode !== 'card_battle' &&
      partial.timerDurationSeconds === undefined
        ? 120
        : partial.timerDurationSeconds ?? prev.timerDurationSeconds;

    const merged = getEffectiveSettings({
      settings: {
        ...prev,
        ...partial,
        timerDurationSeconds: autoTimer,
      },
    });

    // If switching to 2v2, auto-balance unassigned connected players into Red/Blue (max 2 each)
    let updatedPlayers = current.players;
    if (merged.gameMode === 'card_battle' && merged.cardSubMode === '2v2' && current.players) {
      const nextPlayers: Record<string, Player> = { ...current.players };
      const connected = getConnectedPlayers(nextPlayers);
      let redCount = connected.filter((p) => p.team === 'red').length;
      let blueCount = connected.filter((p) => p.team === 'blue').length;

      for (const p of connected) {
        if (!p.team || (p.team === 'red' && redCount > 2) || (p.team === 'blue' && blueCount > 2)) {
          if (redCount < 2) {
            if (p.team === 'blue') blueCount--;
            nextPlayers[p.id] = { ...p, team: 'red' };
            redCount++;
          } else if (blueCount < 2) {
            if (p.team === 'red') redCount--;
            nextPlayers[p.id] = { ...p, team: 'blue' };
            blueCount++;
          }
        }
      }
      updatedPlayers = nextPlayers;
    }

    return stripUndefinedDeep({
      ...current,
      settings: merged,
      players: updatedPlayers,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function selectPlayerTeam(
  code: string,
  playerId: string,
  team: TeamColor
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'lobby' || !current.players?.[playerId]) {
      return undefined;
    }

    const settings = getEffectiveSettings(current);
    if (settings.gameMode === 'card_battle') {
      const connected = getConnectedPlayers(current.players);
      const currentTeamCount = connected.filter((p) => p.id !== playerId && p.team === team).length;
      if (currentTeamCount >= 2) {
        rejectionMessage =
          team === 'red'
            ? 'الفريق الأحمر ممتلئ بالفعل (لاعبان كحد أقصى).'
            : 'الفريق الأزرق ممتلئ بالفعل (لاعبان كحد أقصى).';
        return undefined;
      }
    }

    return stripUndefinedDeep({
      ...current,
      players: {
        ...current.players,
        [playerId]: {
          ...current.players[playerId],
          team,
        },
      },
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function startGameOrNextRound(
  code: string,
  requesterId: string,
  serverTimeOffset = 0
): Promise<void> {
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

    const settings = getEffectiveSettings(current);

    // ------------------------------------------------------------
    // Mode 3: "معركة البطاقات DZ" (Algerian Meme Card Battle)
    // ------------------------------------------------------------
    if (settings.gameMode === 'card_battle' && current.phase === 'lobby') {
      const subMode = settings.cardSubMode ?? '1v1';
      const check = validateCardBattleLobbyReady(current.players, subMode);
      if (!check.ok) {
        rejectionMessage = check.reason;
        return undefined;
      }

      const resetPlayers: Record<string, Player> = {};
      for (const [id, player] of Object.entries(current.players)) {
        if (!player) continue;
        resetPlayers[id] = {
          ...player,
          score: 0,
        };
      }

      const loadouts: Record<string, PlayerCardLoadout> = {};
      for (const fighterId of check.fighterIds) {
        loadouts[fighterId] = createInitialLoadout();
      }

      const shopDurationSeconds = settings.timerDurationSeconds;
      const shopEndsAt = Date.now() + serverTimeOffset + shopDurationSeconds * 1000;

      const cardBattle: CardBattleState = {
        subMode,
        fighterIds: check.fighterIds,
        teams: check.teams,
        teamScores: subMode === '2v2' ? { red: 0, blue: 0 } : undefined,
        shopEndsAt,
        shopDurationSeconds,
        loadouts,
      };

      return stripUndefinedDeep({
        code: current.code,
        hostId: current.hostId,
        createdAt: current.createdAt,
        settings,
        phase: 'card_shop',
        players: resetPlayers,
        cardBattle,
      } satisfies RoomData);
    }

    // ------------------------------------------------------------
    // Mode 4: "سين جيم DZ" (Trivia Board Game — supports 1+ players)
    // ------------------------------------------------------------
    if (settings.gameMode === 'seen_jeem' && current.phase === 'lobby') {
      const setupCheck = validateSeenJeemSetup(settings.seenJeemCategoryIds);
      if (!setupCheck.ok) {
        rejectionMessage = setupCheck.reason;
        return undefined;
      }

      const resetPlayers: Record<string, Player> = {};
      for (const [id, player] of Object.entries(current.players ?? {})) {
        if (!player) continue;
        resetPlayers[id] = {
          ...player,
          score: 0,
        };
      }

      const seenJeem = createInitialSeenJeemState(
        settings.seenJeemTeam1Name,
        settings.seenJeemTeam2Name,
        setupCheck.categoryIds
      );

      return stripUndefinedDeep({
        code: current.code,
        hostId: current.hostId,
        createdAt: current.createdAt,
        settings,
        phase: 'seen_jeem_board',
        players: resetPlayers,
        seenJeem,
      } satisfies RoomData);
    }

    // ------------------------------------------------------------
    // Mode 5: "طاولة الكذابين" (Algerian Liar's Bar — 2 to 4 players)
    // ------------------------------------------------------------
    if (settings.gameMode === 'liars_table' && current.phase === 'lobby') {
      const lobbyCheck = validateLiarsLobbyReady(current.players);
      if (!lobbyCheck.ok) {
        rejectionMessage = lobbyCheck.reason;
        return undefined;
      }

      const resetPlayers: Record<string, Player> = {};
      for (const [id, player] of Object.entries(current.players ?? {})) {
        if (!player) continue;
        resetPlayers[id] = {
          ...player,
          score: 0,
        };
      }

      const now = Date.now() + serverTimeOffset;
      const liarsTable = createInitialLiarsTableState(
        lobbyCheck.playerIds,
        settings.liarsStartingLives ?? LIARS_DEFAULT_LIVES,
        settings.liarsTurnSeconds ?? LIARS_DEFAULT_TURN_SECONDS,
        now
      );

      return stripUndefinedDeep({
        code: current.code,
        hostId: current.hostId,
        createdAt: current.createdAt,
        settings,
        phase: 'liars_table',
        players: resetPlayers,
        liarsTable,
      } satisfies RoomData);
    }

    // ------------------------------------------------------------
    // Modes 1 & 2: Two Lies & Imposter Question
    // ------------------------------------------------------------
    const connected = getConnectedPlayers(current.players);
    if (connected.length < MIN_PLAYERS_TO_START) {
      rejectionMessage = 'تحتاج إلى لاعبين متصلين على الأقل لبدء اللعبة.';
      return undefined;
    }

    const isFreshMatch = current.phase === 'lobby';
    const nextRoundNumber = isFreshMatch ? 1 : (current.currentRound?.roundNumber ?? 0) + 1;

    if (!isFreshMatch && nextRoundNumber > settings.maxRounds) {
      return stripUndefinedDeep({
        ...current,
        phase: 'podium',
      } satisfies RoomData);
    }

    if (settings.gameMode === 'imposter') {
      const existingUsed = isFreshMatch ? [] : current.usedQuestionIds ?? [];
      const { question, nextUsedIds } = pickUnusedQuestion(IMPOSTER_QUESTIONS, existingUsed);
      const previousImposterId = isFreshMatch ? undefined : current.currentRound?.imposterId;
      const imposterId = pickRandomImposter(current.players, previousImposterId);

      if (!imposterId) {
        rejectionMessage = 'لا يوجد لاعبون متصلون لبدء الجولة.';
        return undefined;
      }

      const updatedPlayers: Record<string, Player> = {};
      for (const [id, player] of Object.entries(current.players)) {
        if (!player) continue;
        updatedPlayers[id] = {
          ...player,
          score: isFreshMatch ? 0 : player.score ?? 0,
        };
      }

      return stripUndefinedDeep({
        ...current,
        settings,
        phase: 'answering',
        usedQuestionIds: nextUsedIds,
        players: updatedPlayers,
        currentRound: {
          roundNumber: nextRoundNumber,
          gameMode: 'imposter',
          questionId: question.id,
          normalQuestion: question.normal,
          imposterQuestion: question.imposter,
          imposterId,
          timerDurationSeconds: settings.timerDurationSeconds,
          answers: {},
          scored: false,
        },
      } satisfies RoomData);
    }

    // Mode 1: Two Lies & A Truth
    const basePlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(current.players)) {
      if (!player) continue;
      basePlayers[id] = {
        ...player,
        score: isFreshMatch ? 0 : player.score ?? 0,
        hasBeenStoryteller: isFreshMatch ? false : player.hasBeenStoryteller,
      };
    }

    const previousStorytellerId = isFreshMatch ? undefined : current.currentRound?.storytellerId;
    const { storytellerId, shouldResetCycle } = selectNextStoryteller(
      basePlayers,
      previousStorytellerId
    );
    if (!storytellerId) {
      rejectionMessage = 'لا يوجد لاعبون متصلون لاختيار الراوي.';
      return undefined;
    }

    const updatedPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(basePlayers)) {
      updatedPlayers[id] = {
        ...player,
        hasBeenStoryteller: shouldResetCycle
          ? id === storytellerId
          : player.hasBeenStoryteller || id === storytellerId,
      };
    }

    return stripUndefinedDeep({
      ...current,
      settings,
      phase: 'submission',
      players: updatedPlayers,
      currentRound: {
        roundNumber: nextRoundNumber,
        gameMode: 'two_lies',
        storytellerId,
        timerDurationSeconds: settings.timerDurationSeconds,
        scored: false,
      },
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function showFinalPodium(code: string, requesterId: string): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه عرض النتيجة النهائية.';
      return undefined;
    }
    if (current.phase !== 'results') {
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      phase: 'podium',
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function returnToLobby(code: string, requesterId: string): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه العودة للوبي.';
      return undefined;
    }

    const resetPlayers: Record<string, Player> = {};
    for (const [id, player] of Object.entries(current.players ?? {})) {
      if (!player) continue;
      if (!player.connected && id !== current.hostId) continue;
      resetPlayers[id] = {
        ...player,
        score: 0,
        hasBeenStoryteller: false,
      };
    }

    return stripUndefinedDeep({
      code: current.code,
      hostId: current.hostId,
      phase: 'lobby',
      createdAt: current.createdAt,
      settings: getEffectiveSettings(current),
      usedQuestionIds: [],
      players: resetPlayers,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

// ============================================================
// Two Lies & A Truth Actions
// ============================================================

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

    const settings = getEffectiveSettings(current);

    return stripUndefinedDeep({
      ...current,
      players: updatedPlayers,
      currentRound: {
        roundNumber: current.currentRound?.roundNumber ?? 1,
        gameMode: 'two_lies',
        storytellerId,
        timerDurationSeconds: current.currentRound?.timerDurationSeconds ?? settings.timerDurationSeconds,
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
  const { stories, trueStoryIndex } = shuffleStoriesOnce(lie1, lie2, truth);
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

    const settings = getEffectiveSettings(current);
    const durationSec = current.currentRound.timerDurationSeconds ?? settings.timerDurationSeconds;
    const timerEndTime = Date.now() + serverTimeOffset + durationSec * 1000;

    return stripUndefinedDeep({
      ...current,
      phase: 'voting',
      currentRound: {
        ...current.currentRound,
        stories,
        trueStoryIndex,
        timerDurationSeconds: durationSec,
        timerEndTime,
        votingEndsAt: timerEndTime,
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

// ============================================================
// Imposter Question ("سؤال الإمبوستر") Actions
// ============================================================

export async function submitImposterAnswer(
  code: string,
  playerId: string,
  answerText: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    const now = Date.now() + serverTimeOffset;
    const outcome = applyImposterAnswerAndMaybeAdvance(current, playerId, answerText, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر إرسال إجابتك.';
      return undefined;
    }
    return stripUndefinedDeep(outcome.nextRoom);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function advanceImposterAnswering(
  code: string,
  requesterId: string | null,
  forceByHost: boolean,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'answering' || !current.currentRound) {
      return undefined;
    }
    if (forceByHost && current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه تخطي مرحلة الإجابات.';
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    return stripUndefinedDeep(advanceImposterToVoting(current, now, forceByHost));
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function castImposterVote(
  code: string,
  voterId: string,
  targetPlayerId: string
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    const outcome = applyImposterVoteAndMaybeFinalize(current, voterId, targetPlayerId);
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

export async function finalizeImposterVotingPhase(
  code: string,
  reason: RoundEndReason
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (
      !current ||
      current.phase !== 'imposter_voting' ||
      !current.currentRound ||
      current.currentRound.scored
    ) {
      return undefined;
    }
    return stripUndefinedDeep(finalizeImposterRoundScoring(current, reason));
  });
}

// ============================================================
// Card Battle DZ ("معركة البطاقات DZ") Actions
// ============================================================

export async function syncCardBattleLoadout(
  code: string,
  playerId: string,
  loadout: PlayerCardLoadout,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'card_shop' || !current.cardBattle) {
      return undefined;
    }
    if (!current.cardBattle.fighterIds.includes(playerId)) {
      return undefined;
    }

    const sanitizedLoadout: PlayerCardLoadout = {
      budget: Math.max(0, loadout.budget),
      cardIds: (loadout.cardIds ?? []).slice(0, CARD_BATTLE_SQUAD_SIZE),
      equippedWeapons: loadout.equippedWeapons ?? {},
      ready: Boolean(loadout.ready && (loadout.cardIds ?? []).length === CARD_BATTLE_SQUAD_SIZE),
      usedCardIds: [],
    };

    const nextCardBattle: CardBattleState = {
      ...current.cardBattle,
      loadouts: {
        ...current.cardBattle.loadouts,
        [playerId]: sanitizedLoadout,
      },
    };

    if (haveAllFightersReadyInShop(nextCardBattle)) {
      const { map, season } = pickRandomMapAndSeason();
      const now = Date.now() + serverTimeOffset;
      return stripUndefinedDeep({
        ...current,
        phase: 'card_roulette',
        cardBattle: {
          ...nextCardBattle,
          mapId: map.id,
          season,
          rouletteEndsAt: now + CARD_BATTLE_ROULETTE_DURATION_MS,
        },
      } satisfies RoomData);
    }

    return stripUndefinedDeep({
      ...current,
      cardBattle: nextCardBattle,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function finalizeCardShopByTimeout(
  code: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'card_shop' || !current.cardBattle) {
      return undefined;
    }

    const completedLoadouts: Record<string, PlayerCardLoadout> = {};
    for (const fighterId of current.cardBattle.fighterIds) {
      const existing = current.cardBattle.loadouts?.[fighterId] ?? createInitialLoadout();
      const filled =
        (existing.cardIds?.length ?? 0) < CARD_BATTLE_SQUAD_SIZE
          ? autoFillLoadout(existing)
          : existing;
      completedLoadouts[fighterId] = {
        ...filled,
        ready: true,
        usedCardIds: [],
      };
    }

    const { map, season } = pickRandomMapAndSeason();
    const now = Date.now() + serverTimeOffset;

    return stripUndefinedDeep({
      ...current,
      phase: 'card_roulette',
      cardBattle: {
        ...current.cardBattle,
        loadouts: completedLoadouts,
        mapId: map.id,
        season,
        rouletteEndsAt: now + CARD_BATTLE_ROULETTE_DURATION_MS,
      },
    } satisfies RoomData);
  });
}

export async function startCardBattleFromRoulette(code: string): Promise<void> {
  const normalized = normalizeRoomCode(code);

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'card_roulette' || !current.cardBattle) {
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      phase: 'card_battle',
      cardBattle: {
        ...current.cardBattle,
        round: {
          roundNumber: 1,
          stage: 'picking',
          picks: {},
          scored: false,
        },
      },
    } satisfies RoomData);
  });
}

export async function lockCardBattlePick(
  code: string,
  playerId: string,
  cardId: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current) return current;
    const now = Date.now() + serverTimeOffset;
    const outcome = applyCardPickAndMaybeResolve(current, playerId, cardId, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر تثبيت البطاقة.';
      return undefined;
    }
    return stripUndefinedDeep(outcome.nextRoom);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function advanceCardBattleRound(code: string): Promise<void> {
  const normalized = normalizeRoomCode(code);

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (
      !current ||
      current.phase !== 'card_battle' ||
      current.cardBattle?.round?.stage !== 'clash'
    ) {
      return undefined;
    }
    return stripUndefinedDeep(advanceCardBattleAfterClash(current));
  });
}

// ============================================================
// Seen Jeem DZ ("سين جيم DZ") Actions
// ============================================================

export async function openSeenJeemQuestionTx(
  code: string,
  requesterId: string,
  categoryId: string,
  questionId: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه فتح الأسئلة.';
      return undefined;
    }

    const now = Date.now() + serverTimeOffset;
    const outcome = openSeenJeemQuestion(current.seenJeem, categoryId, questionId, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر فتح السؤال.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      seenJeem: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function activateSeenJeemLifelineTx(
  code: string,
  requesterId: string,
  team: SeenJeemTeamId,
  lifeline: SeenJeemLifelineKey,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه تفعيل وسائل المساعدة.';
      return undefined;
    }

    const now = Date.now() + serverTimeOffset;
    const outcome = activateSeenJeemLifeline(current.seenJeem, team, lifeline, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر تفعيل وسيلة المساعدة.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      seenJeem: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function revealSeenJeemAnswerTx(
  code: string,
  requesterId: string
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه إظهار الإجابة.';
      return undefined;
    }

    const outcome = revealSeenJeemAnswer(current.seenJeem);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر إظهار الإجابة.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      seenJeem: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function awardSeenJeemQuestionTx(
  code: string,
  requesterId: string,
  winner: SeenJeemTeamId | 'none'
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه احتساب النقاط.';
      return undefined;
    }

    const outcome = awardSeenJeemQuestion(current.seenJeem, winner);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر احتساب النقاط.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      phase: outcome.completed ? 'podium' : 'seen_jeem_board',
      seenJeem: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function adjustSeenJeemScoreTx(
  code: string,
  requesterId: string,
  team: SeenJeemTeamId,
  delta: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه تعديل النقاط يدوياً.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      seenJeem: adjustSeenJeemScore(current.seenJeem, team, delta),
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function finishSeenJeemMatchTx(
  code: string,
  requesterId: string
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'seen_jeem_board' || !current.seenJeem) {
      return undefined;
    }
    if (current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه إنهاء المباراة.';
      return undefined;
    }

    return stripUndefinedDeep({
      ...current,
      phase: 'podium',
      seenJeem: {
        ...current.seenJeem,
        activeQuestion: null,
      },
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

// ============================================================
// Liar's Table ("طاولة الكذابين") Actions
// ============================================================

export async function playLiarsCardsTx(
  code: string,
  playerId: string,
  cardIds: ReadonlyArray<string>,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'liars_table' || !current.liarsTable) {
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    const outcome = playLiarsCards(current.liarsTable, playerId, cardIds, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر لعب الأوراق.';
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      liarsTable: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function challengeLiarsPlayTx(
  code: string,
  challengerId: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'liars_table' || !current.liarsTable) {
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    const outcome = challengeLiarsPlay(current.liarsTable, challengerId, current.players, now);
    if (!outcome.accepted) {
      rejectionMessage = outcome.reason ?? 'تعذر تنفيذ التحدي.';
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      liarsTable: outcome.nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function resolveLiarsTimeoutTx(
  code: string,
  expectedTurnId: number,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'liars_table' || !current.liarsTable) {
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    const outcome = resolveLiarsTimeout(current.liarsTable, current.players, now, expectedTurnId);
    if (!outcome.accepted) {
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      liarsTable: outcome.nextState,
    } satisfies RoomData);
  });
}

export async function advanceLiarsRoundTx(
  code: string,
  requesterId: string | null,
  forceByHost: boolean,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);
  let rejectionMessage: string | null = null;

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'liars_table' || !current.liarsTable) {
      return undefined;
    }
    if (current.liarsTable.stage !== 'reveal') {
      return undefined;
    }
    if (forceByHost && current.hostId !== requesterId) {
      rejectionMessage = 'فقط مضيف الغرفة يمكنه بدء الجولة التالية مبكراً.';
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    const revealEndsAt = current.liarsTable.reveal?.revealEndsAt ?? 0;
    if (!forceByHost && now < revealEndsAt) {
      return undefined;
    }

    const { nextState, completed } = advanceLiarsAfterReveal(current.liarsTable, now);
    return stripUndefinedDeep({
      ...current,
      phase: completed ? 'podium' : 'liars_table',
      liarsTable: nextState,
    } satisfies RoomData);
  });

  if (rejectionMessage) {
    throw new Error(rejectionMessage);
  }
}

export async function sendLiarsReactionTx(
  code: string,
  playerId: string,
  text: string,
  serverTimeOffset: number
): Promise<void> {
  const normalized = normalizeRoomCode(code);

  await runTransaction(roomRef(normalized), (current: RoomData | null) => {
    if (!current || current.phase !== 'liars_table' || !current.liarsTable) {
      return undefined;
    }
    const now = Date.now() + serverTimeOffset;
    const outcome = setLiarsReaction(current.liarsTable, playerId, text, now);
    if (!outcome.accepted) {
      return undefined;
    }
    return stripUndefinedDeep({
      ...current,
      liarsTable: outcome.nextState,
    } satisfies RoomData);
  });
}
