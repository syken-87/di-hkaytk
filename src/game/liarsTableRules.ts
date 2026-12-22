import type {
  LiarsCard,
  LiarsCardRank,
  LiarsPlayerStats,
  LiarsReaction,
  LiarsRevealResult,
  LiarsStartingLives,
  LiarsTableState,
  LiarsTargetRank,
  LiarsTurnSeconds,
  Player,
} from './types';

export const LIARS_MIN_PLAYERS = 2;
export const LIARS_MAX_PLAYERS = 4;
export const LIARS_DEFAULT_LIVES: LiarsStartingLives = 3;
export const LIARS_DEFAULT_TURN_SECONDS: LiarsTurnSeconds = 30;
export const LIARS_HAND_SIZE = 5;
export const LIARS_MAX_PLAY_CARDS = 3;
export const LIARS_REVEAL_DURATION_MS = 5_000;
export const LIARS_REACTION_DURATION_MS = 4_200;

export const LIARS_LIVES_OPTIONS: ReadonlyArray<{ value: LiarsStartingLives; label: string }> = [
  { value: 3, label: '3 أرواح' },
  { value: 5, label: '5 أرواح' },
];

export const LIARS_TURN_OPTIONS: ReadonlyArray<{ value: LiarsTurnSeconds; label: string }> = [
  { value: 30, label: '30 ثانية' },
  { value: 45, label: '45 ثانية' },
];

export const LIARS_TARGET_RANKS: ReadonlyArray<LiarsTargetRank> = ['A', 'K', 'Q'];

export const LIARS_QUICK_REACTIONS: ReadonlyArray<string> = [
  'والله ما نكذب 😇',
  'عينيك يزغدو 👀',
  'باينة خرطي 😂',
  'حلّف! 🤨',
  'غير سلكها 💀',
];

export const LIARS_CARD_META: Record<
  LiarsCardRank,
  {
    nameAr: string;
    shortAr: string;
    tableTitleAr: string;
    symbol: string;
    code: string;
    colorClass: string;
  }
> = {
  A: {
    nameAr: 'الآس',
    shortAr: 'آس',
    tableTitleAr: 'طاولة الآس ♠️',
    symbol: '♠️',
    code: 'A',
    colorClass: 'text-slate-900',
  },
  K: {
    nameAr: 'الملك',
    shortAr: 'ملك',
    tableTitleAr: 'طاولة الملك 👑',
    symbol: '👑',
    code: 'K',
    colorClass: 'text-amber-700',
  },
  Q: {
    nameAr: 'الملكة',
    shortAr: 'ملكة',
    tableTitleAr: 'طاولة الملكة 💎',
    symbol: '💎',
    code: 'Q',
    colorClass: 'text-rose-700',
  },
  JOKER: {
    nameAr: 'الجوكر',
    shortAr: 'جوكر',
    tableTitleAr: 'جوكر 🃏',
    symbol: '🃏',
    code: '★',
    colorClass: 'text-emerald-700',
  },
};

export function sanitizeLiarsStartingLives(value: unknown): LiarsStartingLives {
  return value === 5 ? 5 : 3;
}

export function sanitizeLiarsTurnSeconds(value: unknown): LiarsTurnSeconds {
  return value === 45 ? 45 : 30;
}

export function formatPlayedSpeechAr(count: number, targetRank: LiarsTargetRank): string {
  const rankWord = LIARS_CARD_META[targetRank].shortAr;
  if (count === 1) return `حطيت ورقة ${rankWord}!`;
  if (count === 2) return `حطيت 2 ورقات ${rankWord}!`;
  return `حطيت ${count} ورقات ${rankWord}!`;
}

export function createFullLiarsDeck(): LiarsCard[] {
  const deck: LiarsCard[] = [];
  for (let i = 0; i < 6; i++) deck.push({ id: `A-${i}`, rank: 'A' });
  for (let i = 0; i < 6; i++) deck.push({ id: `K-${i}`, rank: 'K' });
  for (let i = 0; i < 6; i++) deck.push({ id: `Q-${i}`, rank: 'Q' });
  for (let i = 0; i < 2; i++) deck.push({ id: `JOKER-${i}`, rank: 'JOKER' });
  return deck;
}

export function shuffleCards<T>(items: ReadonlyArray<T>, rng: () => number = Math.random): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

export function pickRandomTargetRank(rng: () => number = Math.random): LiarsTargetRank {
  return LIARS_TARGET_RANKS[Math.floor(rng() * LIARS_TARGET_RANKS.length)];
}

export function isCardValidForTarget(card: LiarsCard, targetRank: LiarsTargetRank): boolean {
  return card.rank === targetRank || card.rank === 'JOKER';
}

export function isPlayTruthful(cards: ReadonlyArray<LiarsCard>, targetRank: LiarsTargetRank): boolean {
  return cards.length > 0 && cards.every((card) => isCardValidForTarget(card, targetRank));
}

function emptyStats(): LiarsPlayerStats {
  return {
    bluffsCaught: 0,
    timesCaughtLying: 0,
    falseAccusations: 0,
    cardsPlayed: 0,
  };
}

/**
 * Normalizes a LiarsTableState coming back from Firebase RTDB,
 * which strips empty arrays/objects.
 */
export function normalizeLiarsTableState(raw: LiarsTableState): LiarsTableState {
  const seatOrder = Array.isArray(raw.seatOrder) ? raw.seatOrder.filter(Boolean) : [];
  const eliminatedIds = Array.isArray(raw.eliminatedIds) ? raw.eliminatedIds.filter(Boolean) : [];
  const lives: Record<string, number> = {};
  const hands: Record<string, LiarsCard[]> = {};
  const stats: Record<string, LiarsPlayerStats> = {};

  for (const id of seatOrder) {
    const rawLife = raw.lives?.[id];
    lives[id] = typeof rawLife === 'number' ? Math.max(0, rawLife) : 0;
    const rawHand = raw.hands?.[id];
    hands[id] = Array.isArray(rawHand) ? rawHand.filter(Boolean) : [];
    const rawStat = raw.stats?.[id];
    stats[id] = {
      bluffsCaught: rawStat?.bluffsCaught ?? 0,
      timesCaughtLying: rawStat?.timesCaughtLying ?? 0,
      falseAccusations: rawStat?.falseAccusations ?? 0,
      cardsPlayed: rawStat?.cardsPlayed ?? 0,
    };
  }

  const lastPlay = raw.lastPlay
    ? {
        ...raw.lastPlay,
        cards: Array.isArray(raw.lastPlay.cards) ? raw.lastPlay.cards : [],
      }
    : null;

  const reveal: LiarsRevealResult | null = raw.reveal
    ? {
        ...raw.reveal,
        cards: Array.isArray(raw.reveal.cards) ? raw.reveal.cards : [],
      }
    : null;

  const reactions: Record<string, LiarsReaction> = raw.reactions ?? {};

  return {
    stage: raw.stage === 'reveal' ? 'reveal' : 'playing',
    roundNumber: typeof raw.roundNumber === 'number' && raw.roundNumber > 0 ? raw.roundNumber : 1,
    turnId: typeof raw.turnId === 'number' ? raw.turnId : 1,
    startingLives: sanitizeLiarsStartingLives(raw.startingLives),
    turnSeconds: sanitizeLiarsTurnSeconds(raw.turnSeconds),
    seatOrder,
    lives,
    eliminatedIds,
    hands,
    pileCount: typeof raw.pileCount === 'number' ? Math.max(0, raw.pileCount) : 0,
    targetCard:
      raw.targetCard === 'A' || raw.targetCard === 'K' || raw.targetCard === 'Q'
        ? raw.targetCard
        : 'A',
    currentTurnPlayerId: raw.currentTurnPlayerId ?? seatOrder[0] ?? '',
    turnEndsAt: typeof raw.turnEndsAt === 'number' ? raw.turnEndsAt : 0,
    lastPlay,
    reveal,
    nextRoundStarterId: raw.nextRoundStarterId ?? null,
    reactions,
    stats,
    winnerId: raw.winnerId ?? null,
  };
}

export function getAlivePlayerIds(state: LiarsTableState): string[] {
  return state.seatOrder.filter((id) => (state.lives[id] ?? 0) > 0);
}

export function validateLiarsLobbyReady(
  players: Record<string, Player> | undefined
): { ok: true; playerIds: string[] } | { ok: false; reason: string } {
  const connected = Object.values(players ?? {})
    .filter((p) => p && p.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt);

  if (connected.length < LIARS_MIN_PLAYERS) {
    return {
      ok: false,
      reason: `تحتاج إلى ${LIARS_MIN_PLAYERS} لاعبين متصلين على الأقل لبدء طاولة الكذابين.`,
    };
  }
  if (connected.length > LIARS_MAX_PLAYERS) {
    return {
      ok: false,
      reason: `طاولة الكذابين تدعم من ${LIARS_MIN_PLAYERS} إلى ${LIARS_MAX_PLAYERS} لاعبين كحد أقصى.`,
    };
  }

  return { ok: true, playerIds: connected.map((p) => p.id) };
}

export function dealHandsForAlive(
  aliveIds: ReadonlyArray<string>,
  seatOrder: ReadonlyArray<string>,
  rng: () => number = Math.random
): Record<string, LiarsCard[]> {
  const deck = shuffleCards(createFullLiarsDeck(), rng);
  const hands: Record<string, LiarsCard[]> = {};
  for (const id of seatOrder) {
    hands[id] = [];
  }
  let cursor = 0;
  for (const id of aliveIds) {
    hands[id] = deck.slice(cursor, cursor + LIARS_HAND_SIZE);
    cursor += LIARS_HAND_SIZE;
  }
  return hands;
}

export function createInitialLiarsTableState(
  seatOrder: ReadonlyArray<string>,
  startingLives: LiarsStartingLives,
  turnSeconds: LiarsTurnSeconds,
  nowMs: number,
  rng: () => number = Math.random
): LiarsTableState {
  const orderedSeats = [...seatOrder];
  const lives: Record<string, number> = {};
  const stats: Record<string, LiarsPlayerStats> = {};
  for (const id of orderedSeats) {
    lives[id] = startingLives;
    stats[id] = emptyStats();
  }

  const hands = dealHandsForAlive(orderedSeats, orderedSeats, rng);
  const targetCard = pickRandomTargetRank(rng);
  const starterId = orderedSeats[Math.floor(rng() * orderedSeats.length)] ?? orderedSeats[0];

  return {
    stage: 'playing',
    roundNumber: 1,
    turnId: 1,
    startingLives,
    turnSeconds,
    seatOrder: orderedSeats,
    lives,
    eliminatedIds: [],
    hands,
    pileCount: 0,
    targetCard,
    currentTurnPlayerId: starterId,
    turnEndsAt: nowMs + turnSeconds * 1000,
    lastPlay: null,
    reveal: null,
    nextRoundStarterId: null,
    reactions: {},
    stats,
    winnerId: null,
  };
}

/**
 * Finds the next alive player after `fromPlayerId` in seatOrder who still has cards.
 * Returns null if no alive player has cards.
 */
export function findNextAliveWithCards(
  state: LiarsTableState,
  fromPlayerId: string
): string | null {
  const seats = state.seatOrder;
  if (seats.length === 0) return null;
  const startIdx = seats.indexOf(fromPlayerId);
  const baseIdx = startIdx === -1 ? 0 : startIdx;

  for (let offset = 1; offset <= seats.length; offset++) {
    const candidateId = seats[(baseIdx + offset) % seats.length];
    const isAlive = (state.lives[candidateId] ?? 0) > 0;
    const cardCount = state.hands[candidateId]?.length ?? 0;
    if (isAlive && cardCount > 0) {
      return candidateId;
    }
  }
  return null;
}

/**
 * Finds the next alive player starting AT `preferredId` (inclusive), falling back clockwise.
 */
export function findAlivePlayerFrom(
  state: LiarsTableState,
  preferredId: string
): string | null {
  const seats = state.seatOrder;
  if (seats.length === 0) return null;
  const startIdx = seats.indexOf(preferredId);
  const baseIdx = startIdx === -1 ? 0 : startIdx;

  for (let offset = 0; offset < seats.length; offset++) {
    const candidateId = seats[(baseIdx + offset) % seats.length];
    if ((state.lives[candidateId] ?? 0) > 0) {
      return candidateId;
    }
  }
  return null;
}

/**
 * Anti-softlock Forced Challenge rule:
 * Returns true when it is `playerId`'s turn, `lastPlay` exists,
 * AND every other alive player has 0 cards remaining.
 */
export function isForcedChallenge(state: LiarsTableState, playerId: string): boolean {
  if (state.stage !== 'playing') return false;
  if (state.currentTurnPlayerId !== playerId) return false;
  if (!state.lastPlay) return false;
  const aliveOthers = state.seatOrder.filter(
    (id) => id !== playerId && (state.lives[id] ?? 0) > 0
  );
  return aliveOthers.every((id) => (state.hands[id]?.length ?? 0) === 0);
}

export function playLiarsCards(
  rawState: LiarsTableState,
  playerId: string,
  cardIds: ReadonlyArray<string>,
  nowMs: number
): { accepted: boolean; reason?: string; nextState: LiarsTableState } {
  const state = normalizeLiarsTableState(rawState);

  if (state.stage !== 'playing') {
    return { accepted: false, reason: 'الجولة ليست في مرحلة اللعب حالياً.', nextState: state };
  }
  if (state.currentTurnPlayerId !== playerId) {
    return { accepted: false, reason: 'ليس دورك الآن.', nextState: state };
  }
  if ((state.lives[playerId] ?? 0) <= 0) {
    return { accepted: false, reason: 'لقد خرجت من الطابلة.', nextState: state };
  }
  if (isForcedChallenge(state, playerId)) {
    return {
      accepted: false,
      reason: 'باقي اللاعبين خلّصوا أوراقهم! لازم تضغط «راك تخرط! 🚨».',
      nextState: state,
    };
  }

  const uniqueIds = Array.from(new Set(cardIds));
  if (uniqueIds.length < 1 || uniqueIds.length > LIARS_MAX_PLAY_CARDS) {
    return { accepted: false, reason: 'اختر من 1 إلى 3 أوراق فقط.', nextState: state };
  }

  const hand = state.hands[playerId] ?? [];
  const selectedCards: LiarsCard[] = [];
  for (const id of uniqueIds) {
    const found = hand.find((c) => c.id === id);
    if (!found) {
      return { accepted: false, reason: 'إحدى الأوراق المختارة غير موجودة في يدك.', nextState: state };
    }
    selectedCards.push(found);
  }

  const selectedSet = new Set(uniqueIds);
  const nextHand = hand.filter((c) => !selectedSet.has(c.id));
  const nextHands: Record<string, LiarsCard[]> = {
    ...state.hands,
    [playerId]: nextHand,
  };

  const prevStats = state.stats[playerId] ?? emptyStats();
  const nextStats: Record<string, LiarsPlayerStats> = {
    ...state.stats,
    [playerId]: {
      ...prevStats,
      cardsPlayed: prevStats.cardsPlayed + selectedCards.length,
    },
  };

  const lastPlay = {
    playerId,
    cards: selectedCards,
    count: selectedCards.length,
    declaredRank: state.targetCard,
    message: formatPlayedSpeechAr(selectedCards.length, state.targetCard),
    playedAt: nowMs,
  };

  const tempState: LiarsTableState = {
    ...state,
    hands: nextHands,
    pileCount: state.pileCount + selectedCards.length,
    lastPlay,
    stats: nextStats,
  };

  // Skip players who have 0 cards left; always land on the next alive player holding cards
  const nextTurnPlayerId = findNextAliveWithCards(tempState, playerId) ?? playerId;

  return {
    accepted: true,
    nextState: {
      ...tempState,
      turnId: state.turnId + 1,
      currentTurnPlayerId: nextTurnPlayerId,
      turnEndsAt: nowMs + state.turnSeconds * 1000,
    },
  };
}

export function challengeLiarsPlay(
  rawState: LiarsTableState,
  challengerId: string,
  players: Record<string, Player> | undefined,
  nowMs: number
): { accepted: boolean; reason?: string; nextState: LiarsTableState } {
  const state = normalizeLiarsTableState(rawState);

  if (state.stage !== 'playing') {
    return { accepted: false, reason: 'التحدي غير متاح حالياً.', nextState: state };
  }
  if (state.currentTurnPlayerId !== challengerId) {
    return { accepted: false, reason: 'التحدي متاح فقط في دورك.', nextState: state };
  }
  if ((state.lives[challengerId] ?? 0) <= 0) {
    return { accepted: false, reason: 'لقد خرجت من الطابلة.', nextState: state };
  }
  if (!state.lastPlay || state.lastPlay.cards.length === 0) {
    return { accepted: false, reason: 'لا توجد أوراق سابقة لتحديها.', nextState: state };
  }

  const accusedId = state.lastPlay.playerId;
  const truthful = isPlayTruthful(state.lastPlay.cards, state.targetCard);
  const wasLie = !truthful;
  const loserId = wasLie ? accusedId : challengerId;

  const loserName = players?.[loserId]?.name ?? 'اللاعب';
  const prevLives = state.lives[loserId] ?? 1;
  const nextLoserLives = Math.max(0, prevLives - 1);
  const eliminated = nextLoserLives === 0;

  const nextLives: Record<string, number> = {
    ...state.lives,
    [loserId]: nextLoserLives,
  };

  const eliminatedSet = new Set(state.eliminatedIds);
  if (eliminated) {
    eliminatedSet.add(loserId);
  }

  const nextStats: Record<string, LiarsPlayerStats> = { ...state.stats };
  const challengerStats = { ...(nextStats[challengerId] ?? emptyStats()) };
  const accusedStats = { ...(nextStats[accusedId] ?? emptyStats()) };

  if (wasLie) {
    challengerStats.bluffsCaught += 1;
    accusedStats.timesCaughtLying += 1;
  } else {
    challengerStats.falseAccusations += 1;
  }
  nextStats[challengerId] = challengerStats;
  nextStats[accusedId] = accusedStats;

  const bannerText = wasLie
    ? `حصلت يا الخراط! 😂🚨 ${loserName} خسر روح!`
    : `ظلمتو مسكين! طلع صادق 😇 ${loserName} خسر روح!`;

  const reveal: LiarsRevealResult = {
    challengerId,
    accusedId,
    cards: state.lastPlay.cards,
    targetRank: state.targetCard,
    wasLie,
    loserId,
    eliminated,
    bannerText,
    revealEndsAt: nowMs + LIARS_REVEAL_DURATION_MS,
  };

  return {
    accepted: true,
    nextState: {
      ...state,
      stage: 'reveal',
      turnId: state.turnId + 1,
      lives: nextLives,
      eliminatedIds: Array.from(eliminatedSet),
      reveal,
      nextRoundStarterId: loserId,
      stats: nextStats,
    },
  };
}

export function resolveLiarsTimeout(
  rawState: LiarsTableState,
  players: Record<string, Player> | undefined,
  nowMs: number,
  expectedTurnId: number,
  rng: () => number = Math.random
): { accepted: boolean; nextState: LiarsTableState } {
  const state = normalizeLiarsTableState(rawState);
  if (state.stage !== 'playing') {
    return { accepted: false, nextState: state };
  }
  if (state.turnId !== expectedTurnId) {
    return { accepted: false, nextState: state };
  }
  if (nowMs < state.turnEndsAt) {
    return { accepted: false, nextState: state };
  }

  const activeId = state.currentTurnPlayerId;
  const hand = state.hands[activeId] ?? [];

  if (isForcedChallenge(state, activeId) || (hand.length === 0 && Boolean(state.lastPlay))) {
    const res = challengeLiarsPlay(state, activeId, players, nowMs);
    return { accepted: res.accepted, nextState: res.nextState };
  }

  if (hand.length > 0) {
    const randomCard = hand[Math.floor(rng() * hand.length)];
    const res = playLiarsCards(state, activeId, [randomCard.id], nowMs);
    return { accepted: res.accepted, nextState: res.nextState };
  }

  return { accepted: false, nextState: state };
}

export function advanceLiarsAfterReveal(
  rawState: LiarsTableState,
  nowMs: number,
  rng: () => number = Math.random
): { nextState: LiarsTableState; completed: boolean } {
  const state = normalizeLiarsTableState(rawState);
  if (state.stage !== 'reveal') {
    return { nextState: state, completed: Boolean(state.winnerId) };
  }

  const aliveIds = getAlivePlayerIds(state);
  if (aliveIds.length <= 1) {
    const winnerId = aliveIds[0] ?? state.seatOrder[0] ?? null;
    return {
      completed: true,
      nextState: {
        ...state,
        winnerId,
        reveal: null,
      },
    };
  }

  const hands = dealHandsForAlive(aliveIds, state.seatOrder, rng);
  const targetCard = pickRandomTargetRank(rng);
  const preferredStarter = state.nextRoundStarterId ?? state.seatOrder[0];
  const nextStarter = findAlivePlayerFrom(state, preferredStarter) ?? aliveIds[0];

  return {
    completed: false,
    nextState: {
      ...state,
      stage: 'playing',
      roundNumber: state.roundNumber + 1,
      turnId: state.turnId + 1,
      hands,
      pileCount: 0,
      targetCard,
      currentTurnPlayerId: nextStarter,
      turnEndsAt: nowMs + state.turnSeconds * 1000,
      lastPlay: null,
      reveal: null,
      nextRoundStarterId: null,
    },
  };
}

export function setLiarsReaction(
  rawState: LiarsTableState,
  playerId: string,
  text: string,
  nowMs: number
): { accepted: boolean; nextState: LiarsTableState } {
  const state = normalizeLiarsTableState(rawState);
  if (!state.seatOrder.includes(playerId)) {
    return { accepted: false, nextState: state };
  }
  const trimmed = text.trim();
  if (!LIARS_QUICK_REACTIONS.includes(trimmed)) {
    return { accepted: false, nextState: state };
  }
  return {
    accepted: true,
    nextState: {
      ...state,
      reactions: {
        ...state.reactions,
        [playerId]: {
          id: `${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
          text: trimmed,
          createdAt: nowMs,
        },
      },
    },
  };
}

export interface LiarsAwardsSummary {
  winnerId: string | null;
  topDetectiveId: string | null;
  topDetectiveCount: number;
  biggestLiarId: string | null;
  biggestLiarCount: number;
}

export function computeLiarsAwards(rawState: LiarsTableState): LiarsAwardsSummary {
  const state = normalizeLiarsTableState(rawState);
  let topDetectiveId: string | null = null;
  let topDetectiveCount = 0;
  let biggestLiarId: string | null = null;
  let biggestLiarCount = 0;

  for (const id of state.seatOrder) {
    const stat = state.stats[id] ?? emptyStats();
    if (stat.bluffsCaught > topDetectiveCount) {
      topDetectiveCount = stat.bluffsCaught;
      topDetectiveId = id;
    }
    if (stat.timesCaughtLying > biggestLiarCount) {
      biggestLiarCount = stat.timesCaughtLying;
      biggestLiarId = id;
    }
  }

  return {
    winnerId: state.winnerId ?? getAlivePlayerIds(state)[0] ?? null,
    topDetectiveId,
    topDetectiveCount,
    biggestLiarId,
    biggestLiarCount,
  };
}
