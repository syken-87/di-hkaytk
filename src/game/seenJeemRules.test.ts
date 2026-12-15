import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEEN_JEEM_CATEGORIES,
  SEEN_JEEM_CATEGORY_BY_ID,
  SEEN_JEEM_QUESTION_BY_ID,
} from './seenJeemData';
import {
  SEEN_JEEM_CALL_FRIEND_BONUS_SECONDS,
  SEEN_JEEM_QUESTION_TIMER_SECONDS,
  SEEN_JEEM_REQUIRED_CATEGORIES,
  SEEN_JEEM_TOTAL_QUESTIONS,
  activateSeenJeemLifeline,
  adjustSeenJeemScore,
  awardSeenJeemQuestion,
  createInitialSeenJeemState,
  normalizeSeenJeemState,
  openSeenJeemQuestion,
  revealSeenJeemAnswer,
  validateSeenJeemSetup,
} from './seenJeemRules';

test('Seen Jeem dataset has 18 categories and 6 balanced questions (200/400/600 x right/left) each', () => {
  assert.equal(SEEN_JEEM_CATEGORIES.length, 18);
  assert.equal(Object.keys(SEEN_JEEM_CATEGORY_BY_ID).length, 18);
  assert.equal(Object.keys(SEEN_JEEM_QUESTION_BY_ID).length, 108);

  for (const cat of SEEN_JEEM_CATEGORIES) {
    assert.ok(cat.cover.startsWith('/assets/aistudio/'), `cover path valid for ${cat.id}`);
    assert.equal(cat.questions.length, 6, `${cat.id} has 6 questions`);

    const rightPoints = cat.questions
      .filter((q) => q.side === 'right')
      .map((q) => q.points)
      .sort((a, b) => a - b);
    const leftPoints = cat.questions
      .filter((q) => q.side === 'left')
      .map((q) => q.points)
      .sort((a, b) => a - b);

    assert.deepEqual(rightPoints, [200, 400, 600], `${cat.id} right column points`);
    assert.deepEqual(leftPoints, [200, 400, 600], `${cat.id} left column points`);
  }
});

test('validateSeenJeemSetup enforces exactly 6 unique valid categories', () => {
  assert.equal(validateSeenJeemSetup([]).ok, false);
  assert.equal(validateSeenJeemSetup(['aklat_dz', 'actors', 'anime']).ok, false);
  assert.equal(
    validateSeenJeemSetup(['aklat_dz', 'aklat_dz', 'actors', 'anime', 'geo', 'movies']).ok,
    false
  );

  const validSix = SEEN_JEEM_CATEGORIES.slice(0, SEEN_JEEM_REQUIRED_CATEGORIES).map((c) => c.id);
  const check = validateSeenJeemSetup(validSix);
  assert.equal(check.ok, true);
  if (check.ok) {
    assert.equal(check.categoryIds.length, 6);
  }
});

test('opening a question sets 60s timer and blocks double-opening or re-answering', () => {
  const six = SEEN_JEEM_CATEGORIES.slice(0, 6).map((c) => c.id);
  const initial = createInitialSeenJeemState('صقور الجزائر', 'نجوم الصحراء', six);
  const firstCat = SEEN_JEEM_CATEGORY_BY_ID[six[0]];
  const firstQ = firstCat.questions[0];

  const opened = openSeenJeemQuestion(initial, firstCat.id, firstQ.id, 10_000);
  assert.equal(opened.accepted, true);
  assert.equal(opened.nextState.activeQuestion?.questionId, firstQ.id);
  assert.equal(
    opened.nextState.activeQuestion?.timerEndTime,
    10_000 + SEEN_JEEM_QUESTION_TIMER_SECONDS * 1000
  );

  const secondOpen = openSeenJeemQuestion(opened.nextState, firstCat.id, firstCat.questions[1].id, 12_000);
  assert.equal(secondOpen.accepted, false);
});

test('lifelines enforce one-time use, active turn, double points, pit deduction, and +30s call friend', () => {
  const six = SEEN_JEEM_CATEGORIES.slice(0, 6).map((c) => c.id);
  let state = createInitialSeenJeemState('الفريق أ', 'الفريق ب', six);
  const cat = SEEN_JEEM_CATEGORY_BY_ID[six[0]];
  const q200 = cat.questions.find((q) => q.points === 200 && q.side === 'right')!;
  const q400 = cat.questions.find((q) => q.points === 400 && q.side === 'right')!;

  // Team 1 opens 200 question
  state = openSeenJeemQuestion(state, cat.id, q200.id, 100_000).nextState;

  // Team 2 cannot use lifeline on Team 1's turn
  const wrongTurn = activateSeenJeemLifeline(state, 'team2', 'double', 105_000);
  assert.equal(wrongTurn.accepted, false);

  // Team 1 activates Double (x2) and Call Friend (+30s)
  const withDouble = activateSeenJeemLifeline(state, 'team1', 'double', 105_000);
  assert.equal(withDouble.accepted, true);
  assert.equal(withDouble.nextState.activeQuestion?.doubleActive, true);
  assert.equal(withDouble.nextState.lifelines.team1.double, true);

  const withCall = activateSeenJeemLifeline(withDouble.nextState, 'team1', 'callFriend', 106_000);
  assert.equal(withCall.accepted, true);
  assert.equal(
    withCall.nextState.activeQuestion?.timerEndTime,
    100_000 + (SEEN_JEEM_QUESTION_TIMER_SECONDS + SEEN_JEEM_CALL_FRIEND_BONUS_SECONDS) * 1000
  );

  // Reveal answer — after reveal, lifelines are locked
  const revealed = revealSeenJeemAnswer(withCall.nextState).nextState;
  const latePit = activateSeenJeemLifeline(revealed, 'team1', 'pit', 110_000);
  assert.equal(latePit.accepted, false);

  // Award Team 1 -> gets 200 * 2 = 400, turn switches to Team 2
  const afterQ1 = awardSeenJeemQuestion(revealed, 'team1');
  assert.equal(afterQ1.accepted, true);
  assert.equal(afterQ1.nextState.team1Score, 400);
  assert.equal(afterQ1.nextState.team2Score, 0);
  assert.equal(afterQ1.nextState.currentTurn, 'team2');
  assert.equal(afterQ1.nextState.activeQuestion, null);
  assert.ok(afterQ1.nextState.answeredQuestionIds.includes(q200.id));

  // Team 2 opens 400 question and activates Pit ("الحفرة")
  state = openSeenJeemQuestion(afterQ1.nextState, cat.id, q400.id, 200_000).nextState;
  const withPit = activateSeenJeemLifeline(state, 'team2', 'pit', 205_000);
  assert.equal(withPit.accepted, true);
  assert.equal(withPit.nextState.activeQuestion?.pitActive, true);

  // Team 2 wins -> Team 2 +400, Team 1 -400 (from 400 down to 0)
  const afterQ2 = awardSeenJeemQuestion(withPit.nextState, 'team2');
  assert.equal(afterQ2.nextState.team2Score, 400);
  assert.equal(afterQ2.nextState.team1Score, 0);
  assert.equal(afterQ2.nextState.currentTurn, 'team1');

  // Team 1 cannot reuse Double lifeline on next turn
  const q600 = cat.questions.find((q) => q.points === 600 && q.side === 'right')!;
  const openQ3 = openSeenJeemQuestion(afterQ2.nextState, cat.id, q600.id, 300_000).nextState;
  const reuseDouble = activateSeenJeemLifeline(openQ3, 'team1', 'double', 301_000);
  assert.equal(reuseDouble.accepted, false);
});

test('manual score adjustment and 36-question completion transition cleanly', () => {
  const six = SEEN_JEEM_CATEGORIES.slice(0, 6).map((c) => c.id);
  let state = createInitialSeenJeemState('', '', six);

  // Default fallback team names
  assert.equal(state.team1Name, 'الفريق الأول');
  assert.equal(state.team2Name, 'الفريق الثاني');

  // RTDB empty-array/object normalization safety
  const normalized = normalizeSeenJeemState({
    team1Score: 200,
    selectedCategoryIds: six,
    answeredQuestionIds: undefined,
    lifelines: undefined,
  });
  assert.deepEqual(normalized.answeredQuestionIds, []);
  assert.equal(normalized.lifelines.team1.double, false);

  // Manual +/- adjustments
  state = adjustSeenJeemScore(state, 'team1', 100);
  state = adjustSeenJeemScore(state, 'team1', -100);
  state = adjustSeenJeemScore(state, 'team2', 200);
  assert.equal(state.team1Score, 0);
  assert.equal(state.team2Score, 200);

  // Simulate 35 answered questions and finish the 36th
  const all36 = six.flatMap((cid) => SEEN_JEEM_CATEGORY_BY_ID[cid].questions.map((q) => ({ cid, q })));
  assert.equal(all36.length, SEEN_JEEM_TOTAL_QUESTIONS);

  const preFinal: typeof state = {
    ...state,
    answeredQuestionIds: all36.slice(0, 35).map((item) => item.q.id),
  };
  const last = all36[35];
  const openedLast = openSeenJeemQuestion(preFinal, last.cid, last.q.id, 500_000).nextState;
  const finished = awardSeenJeemQuestion(openedLast, 'none');
  assert.equal(finished.accepted, true);
  assert.equal(finished.completed, true);
  assert.equal(finished.nextState.answeredQuestionIds.length, 36);
});
