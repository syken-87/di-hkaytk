import {
  SEEN_JEEM_CATEGORIES,
  SEEN_JEEM_CATEGORY_BY_ID,
  SEEN_JEEM_QUESTION_BY_ID,
} from './seenJeemData';
import type {
  SeenJeemActiveQuestion,
  SeenJeemLifelineKey,
  SeenJeemState,
  SeenJeemTeamId,
  SeenJeemTeamLifelines,
} from './types';

export const SEEN_JEEM_REQUIRED_CATEGORIES = 6;
export const SEEN_JEEM_TOTAL_QUESTIONS = 36;
export const SEEN_JEEM_QUESTION_TIMER_SECONDS = 60;
export const SEEN_JEEM_CALL_FRIEND_BONUS_SECONDS = 30;
export const SEEN_JEEM_MANUAL_SCORE_STEP = 100;
export const DEFAULT_SEEN_JEEM_TEAM1_NAME = 'الفريق الأول';
export const DEFAULT_SEEN_JEEM_TEAM2_NAME = 'الفريق الثاني';

export function sanitizeSeenJeemTeamName(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeSeenJeemCategoryIds(ids: string[] | undefined): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && SEEN_JEEM_CATEGORY_BY_ID[id] && !seen.has(id)) {
      seen.add(id);
      valid.push(id);
      if (valid.length === SEEN_JEEM_REQUIRED_CATEGORIES) break;
    }
  }
  return valid;
}

export function pickRandomSeenJeemCategories(
  rng: () => number = Math.random
): string[] {
  const pool = SEEN_JEEM_CATEGORIES.map((c) => c.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, SEEN_JEEM_REQUIRED_CATEGORIES);
}

export function normalizeLifelines(
  raw: Partial<SeenJeemTeamLifelines> | undefined
): SeenJeemTeamLifelines {
  return {
    double: Boolean(raw?.double),
    pit: Boolean(raw?.pit),
    callFriend: Boolean(raw?.callFriend),
  };
}

/**
 * Defensive RTDB normalizer (Firebase drops empty arrays/objects).
 */
export function normalizeSeenJeemState(
  raw: Partial<SeenJeemState> | null | undefined
): SeenJeemState {
  return {
    team1Name: sanitizeSeenJeemTeamName(raw?.team1Name, DEFAULT_SEEN_JEEM_TEAM1_NAME),
    team2Name: sanitizeSeenJeemTeamName(raw?.team2Name, DEFAULT_SEEN_JEEM_TEAM2_NAME),
    team1Score: typeof raw?.team1Score === 'number' && Number.isFinite(raw.team1Score) ? raw.team1Score : 0,
    team2Score: typeof raw?.team2Score === 'number' && Number.isFinite(raw.team2Score) ? raw.team2Score : 0,
    currentTurn: raw?.currentTurn === 'team2' ? 'team2' : 'team1',
    selectedCategoryIds: sanitizeSeenJeemCategoryIds(raw?.selectedCategoryIds),
    answeredQuestionIds: Array.isArray(raw?.answeredQuestionIds)
      ? raw.answeredQuestionIds.filter((id): id is string => typeof id === 'string')
      : [],
    lifelines: {
      team1: normalizeLifelines(raw?.lifelines?.team1),
      team2: normalizeLifelines(raw?.lifelines?.team2),
    },
    activeQuestion: raw?.activeQuestion ?? null,
    lastAwardSummary: raw?.lastAwardSummary,
  };
}

export function validateSeenJeemSetup(
  selectedCategoryIds: string[] | undefined
): { ok: true; categoryIds: string[] } | { ok: false; reason: string } {
  const valid = sanitizeSeenJeemCategoryIds(selectedCategoryIds);
  if (valid.length !== SEEN_JEEM_REQUIRED_CATEGORIES) {
    const remaining = SEEN_JEEM_REQUIRED_CATEGORIES - valid.length;
    return {
      ok: false,
      reason: `يرجى اختيار 6 فئات بالضبط لبدء «سين جيم DZ» (متبقي ${remaining}).`,
    };
  }
  return { ok: true, categoryIds: valid };
}

export function createInitialSeenJeemState(
  team1Name: string | undefined,
  team2Name: string | undefined,
  selectedCategoryIds: string[]
): SeenJeemState {
  return {
    team1Name: sanitizeSeenJeemTeamName(team1Name, DEFAULT_SEEN_JEEM_TEAM1_NAME),
    team2Name: sanitizeSeenJeemTeamName(team2Name, DEFAULT_SEEN_JEEM_TEAM2_NAME),
    team1Score: 0,
    team2Score: 0,
    currentTurn: 'team1',
    selectedCategoryIds: sanitizeSeenJeemCategoryIds(selectedCategoryIds),
    answeredQuestionIds: [],
    lifelines: {
      team1: { double: false, pit: false, callFriend: false },
      team2: { double: false, pit: false, callFriend: false },
    },
    activeQuestion: null,
  };
}

export function getOppositeTeam(team: SeenJeemTeamId): SeenJeemTeamId {
  return team === 'team1' ? 'team2' : 'team1';
}

export function openSeenJeemQuestion(
  rawState: SeenJeemState,
  categoryId: string,
  questionId: string,
  nowMs: number
): { nextState: SeenJeemState; accepted: boolean; reason?: string } {
  const state = normalizeSeenJeemState(rawState);

  if (state.activeQuestion) {
    return { nextState: state, accepted: false, reason: 'يوجد سؤال مفتوح حالياً.' };
  }
  if (!state.selectedCategoryIds.includes(categoryId)) {
    return { nextState: state, accepted: false, reason: 'هذه الفئة غير موجودة في المباراة.' };
  }
  if (state.answeredQuestionIds.includes(questionId)) {
    return { nextState: state, accepted: false, reason: 'تمت الإجابة على هذا السؤال مسبقاً.' };
  }

  const entry = SEEN_JEEM_QUESTION_BY_ID[questionId];
  if (!entry || entry.category.id !== categoryId) {
    return { nextState: state, accepted: false, reason: 'السؤال المطلوب غير موجود.' };
  }

  const activeQuestion: SeenJeemActiveQuestion = {
    categoryId,
    questionId,
    points: entry.question.points,
    side: entry.question.side,
    openedByTeam: state.currentTurn,
    timerEndTime: nowMs + SEEN_JEEM_QUESTION_TIMER_SECONDS * 1000,
    revealed: false,
    doubleActive: false,
    pitActive: false,
    callFriendUsed: false,
  };

  return {
    accepted: true,
    nextState: {
      ...state,
      activeQuestion,
    },
  };
}

export function activateSeenJeemLifeline(
  rawState: SeenJeemState,
  team: SeenJeemTeamId,
  lifeline: SeenJeemLifelineKey,
  nowMs: number
): { nextState: SeenJeemState; accepted: boolean; reason?: string } {
  const state = normalizeSeenJeemState(rawState);
  const active = state.activeQuestion;

  if (!active) {
    return {
      nextState: state,
      accepted: false,
      reason: 'افتح سؤالاً أولاً لتفعيل وسيلة المساعدة.',
    };
  }
  if (active.revealed) {
    return {
      nextState: state,
      accepted: false,
      reason: 'لا يمكن تفعيل وسائل المساعدة بعد إظهار الإجابة.',
    };
  }
  if (state.currentTurn !== team) {
    return {
      nextState: state,
      accepted: false,
      reason: 'وسائل المساعدة متاحة فقط للفريق صاحب الدور الحالي.',
    };
  }

  const teamLifelines = state.lifelines[team];
  if (teamLifelines[lifeline]) {
    return {
      nextState: state,
      accepted: false,
      reason: 'تم استخدام وسيلة المساعدة هذه مسبقاً في المباراة.',
    };
  }

  const updatedTeamLifelines: SeenJeemTeamLifelines = {
    ...teamLifelines,
    [lifeline]: true,
  };

  let updatedActive: SeenJeemActiveQuestion = { ...active };
  if (lifeline === 'double') {
    updatedActive = { ...updatedActive, doubleActive: true };
  } else if (lifeline === 'pit') {
    updatedActive = { ...updatedActive, pitActive: true };
  } else if (lifeline === 'callFriend') {
    const baseEnd = Math.max(active.timerEndTime, nowMs);
    updatedActive = {
      ...updatedActive,
      callFriendUsed: true,
      timerEndTime: baseEnd + SEEN_JEEM_CALL_FRIEND_BONUS_SECONDS * 1000,
    };
  }

  return {
    accepted: true,
    nextState: {
      ...state,
      lifelines: {
        ...state.lifelines,
        [team]: updatedTeamLifelines,
      },
      activeQuestion: updatedActive,
    },
  };
}

export function revealSeenJeemAnswer(
  rawState: SeenJeemState
): { nextState: SeenJeemState; accepted: boolean; reason?: string } {
  const state = normalizeSeenJeemState(rawState);
  if (!state.activeQuestion) {
    return { nextState: state, accepted: false, reason: 'لا يوجد سؤال مفتوح.' };
  }
  if (state.activeQuestion.revealed) {
    return { nextState: state, accepted: true };
  }
  return {
    accepted: true,
    nextState: {
      ...state,
      activeQuestion: {
        ...state.activeQuestion,
        revealed: true,
      },
    },
  };
}

export function awardSeenJeemQuestion(
  rawState: SeenJeemState,
  winner: SeenJeemTeamId | 'none'
): { nextState: SeenJeemState; completed: boolean; accepted: boolean; reason?: string } {
  const state = normalizeSeenJeemState(rawState);
  const active = state.activeQuestion;
  if (!active) {
    return {
      nextState: state,
      completed: false,
      accepted: false,
      reason: 'لا يوجد سؤال نشط لاحتساب نقاطه.',
    };
  }

  const activeTeam = active.openedByTeam;
  const opponentTeam = getOppositeTeam(activeTeam);
  const basePoints = active.points;

  let team1Score = state.team1Score;
  let team2Score = state.team2Score;
  let lastAwardSummary = 'لم يحصل أي فريق على نقاط هذا السؤال.';

  if (winner !== 'none') {
    const isActiveTeamWinner = winner === activeTeam;
    const gained = isActiveTeamWinner && active.doubleActive ? basePoints * 2 : basePoints;

    if (winner === 'team1') {
      team1Score += gained;
    } else {
      team2Score += gained;
    }

    const winnerName = winner === 'team1' ? state.team1Name : state.team2Name;

    // Pit lifeline ("الحفرة"): if the active team answers correctly, also deduct basePoints from opposing team!
    if (isActiveTeamWinner && active.pitActive) {
      if (opponentTeam === 'team1') {
        team1Score -= basePoints;
      } else {
        team2Score -= basePoints;
      }
      const loserName = opponentTeam === 'team1' ? state.team1Name : state.team2Name;
      lastAwardSummary = `${winnerName} +${gained} نقطة · الحفرة خصمت -${basePoints} من ${loserName}`;
    } else {
      lastAwardSummary = `${winnerName} +${gained} نقطة`;
    }
  }

  const answeredQuestionIds = state.answeredQuestionIds.includes(active.questionId)
    ? state.answeredQuestionIds
    : [...state.answeredQuestionIds, active.questionId];

  const completed = answeredQuestionIds.length >= SEEN_JEEM_TOTAL_QUESTIONS;

  return {
    accepted: true,
    completed,
    nextState: {
      ...state,
      team1Score,
      team2Score,
      currentTurn: getOppositeTeam(state.currentTurn),
      answeredQuestionIds,
      activeQuestion: null,
      lastAwardSummary,
    },
  };
}

export function adjustSeenJeemScore(
  rawState: SeenJeemState,
  team: SeenJeemTeamId,
  delta: number
): SeenJeemState {
  const state = normalizeSeenJeemState(rawState);
  if (!Number.isFinite(delta) || delta === 0) return state;

  return {
    ...state,
    team1Score: team === 'team1' ? state.team1Score + delta : state.team1Score,
    team2Score: team === 'team2' ? state.team2Score + delta : state.team2Score,
  };
}
