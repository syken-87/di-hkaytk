import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Eye,
  ImageOff,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { formatCountdown } from '../game/rules';
import { SEEN_JEEM_QUESTION_BY_ID } from '../game/seenJeemData';
import type {
  SeenJeemLifelineKey,
  SeenJeemState,
  SeenJeemTeamId,
} from '../game/types';

interface SeenJeemQuestionModalProps {
  seenJeem: SeenJeemState;
  isHost: boolean;
  hostName: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onActivateLifeline: (team: SeenJeemTeamId, lifeline: SeenJeemLifelineKey) => Promise<void>;
  onRevealAnswer: () => Promise<void>;
  onAwardQuestion: (winner: SeenJeemTeamId | 'none') => Promise<void>;
}

export function SeenJeemQuestionModal({
  seenJeem,
  isHost,
  hostName,
  serverTimeOffset,
  isBusy,
  error,
  onActivateLifeline,
  onRevealAnswer,
  onAwardQuestion,
}: SeenJeemQuestionModalProps) {
  const active = seenJeem.activeQuestion;
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + serverTimeOffset);
  const [imgBroken, setImgBroken] = useState<boolean>(false);

  useEffect(() => {
    setImgBroken(false);
  }, [active?.questionId]);

  useEffect(() => {
    if (!active) return;
    const updateNow = () => setNowMs(Date.now() + serverTimeOffset);
    updateNow();
    const id = window.setInterval(updateNow, 250);
    return () => window.clearInterval(id);
  }, [active, serverTimeOffset]);

  if (!active) return null;

  const entry = SEEN_JEEM_QUESTION_BY_ID[active.questionId];
  if (!entry) return null;

  const { category, question } = entry;
  const remainingMs = Math.max(0, active.timerEndTime - nowMs);
  const isUrgent = remainingMs > 0 && remainingMs <= 10_000 && !active.revealed;
  const isExpired = remainingMs === 0 && !active.revealed;

  const activeTeam: SeenJeemTeamId = active.openedByTeam;
  const activeTeamName =
    activeTeam === 'team1' ? seenJeem.team1Name : seenJeem.team2Name;
  const teamLifelines = seenJeem.lifelines[activeTeam];
  const displayPoints = active.doubleActive ? active.points * 2 : active.points;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seen-jeem-modal-question"
      data-testid="seen-jeem-question-modal"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#070910]/92 backdrop-blur-md p-3 sm:p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="my-auto w-full max-w-3xl overflow-hidden rounded-3xl border border-white/12 bg-[#121623] shadow-2xl shadow-black/70"
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0D111C] px-5 py-4 sm:px-7">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-amber-400">
              <span>{category.title}</span>
              <span aria-hidden="true"> · </span>
              <span>دور {activeTeamName}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                data-testid="sj-modal-points"
                className="font-mono text-2xl font-black text-[#F5F2EB] tabular-nums"
              >
                {displayPoints} نقطة
              </span>
              {active.doubleActive && (
                <span className="text-xs font-extrabold text-amber-300">
                  (مضاعفة ×2)
                </span>
              )}
              {active.pitActive && (
                <span className="text-xs font-extrabold text-rose-300">
                  · 🕳️ الحفرة مفعّلة (-{active.points} للخصم)
                </span>
              )}
              {active.callFriendUsed && (
                <span className="text-xs font-extrabold text-emerald-300">
                  · 📞 +30 ثانية
                </span>
              )}
            </div>
          </div>

          {/* Synchronized Countdown Timer */}
          <div
            data-testid="sj-modal-timer"
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 font-mono text-xl font-black tabular-nums transition-colors ${
              isUrgent || isExpired
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                : 'border-amber-400/35 bg-[#141A2B] text-amber-300'
            }`}
          >
            <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{isExpired ? 'انتهى الوقت' : formatCountdown(remainingMs)}</span>
          </div>
        </div>

        {/* Question Body */}
        <div className="p-5 sm:p-7 space-y-6">
          <h2
            id="seen-jeem-modal-question"
            data-testid="sj-modal-question-text"
            className="font-display text-center text-2xl font-black leading-snug text-[#F5F2EB] sm:text-3xl text-balance"
          >
            {question.q}
          </h2>

          {question.image && (
            <div className="flex justify-center">
              {!imgBroken ? (
                <img
                  src={question.image}
                  alt={question.q}
                  referrerPolicy="no-referrer"
                  onError={() => setImgBroken(true)}
                  className="max-h-[290px] sm:max-h-[340px] w-auto max-w-full rounded-2xl border border-white/12 bg-[#0B0D14] object-contain shadow-lg"
                />
              ) : (
                <div className="flex h-48 w-full max-w-md flex-col items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#0B0D14] px-4 text-center text-slate-400">
                  <ImageOff className="w-8 h-8 text-slate-500" aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-300">{category.title}</p>
                </div>
              )}
            </div>
          )}

          {/* Active Team Lifelines (Host controls before revealing answer) */}
          {!active.revealed && (
            <div className="rounded-2xl border border-white/8 bg-[#0B0D14] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-300">
                  وسائل مساعدة {activeTeamName} (تُفعّل قبل إظهار الإجابة)
                </span>
                {!isHost && (
                  <span className="text-[11px] text-slate-400">بتحكم الليدر</span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  data-testid="sj-lifeline-double"
                  disabled={!isHost || isBusy || teamLifelines.double}
                  onClick={() => onActivateLifeline(activeTeam, 'double')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap ${
                    active.doubleActive
                      ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                      : teamLifelines.double
                        ? 'border-white/5 bg-[#121623]/60 text-slate-500 line-through opacity-45 cursor-not-allowed'
                        : 'border-amber-400/35 bg-[#161C2E] text-amber-200 hover:bg-amber-400/15 disabled:opacity-60'
                  }`}
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>×2 دبل النقاط</span>
                  {active.doubleActive && <span className="text-[11px]">(مفعّل)</span>}
                </button>

                <button
                  type="button"
                  data-testid="sj-lifeline-pit"
                  disabled={!isHost || isBusy || teamLifelines.pit}
                  onClick={() => onActivateLifeline(activeTeam, 'pit')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap ${
                    active.pitActive
                      ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                      : teamLifelines.pit
                        ? 'border-white/5 bg-[#121623]/60 text-slate-500 line-through opacity-45 cursor-not-allowed'
                        : 'border-rose-500/35 bg-[#161C2E] text-rose-200 hover:bg-rose-500/15 disabled:opacity-60'
                  }`}
                >
                  <span>🕳️ الحفرة</span>
                  {active.pitActive && <span className="text-[11px]">(مفعّل)</span>}
                </button>

                <button
                  type="button"
                  data-testid="sj-lifeline-callFriend"
                  disabled={!isHost || isBusy || teamLifelines.callFriend}
                  onClick={() => onActivateLifeline(activeTeam, 'callFriend')}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm font-extrabold transition-colors whitespace-nowrap ${
                    active.callFriendUsed
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : teamLifelines.callFriend
                        ? 'border-white/5 bg-[#121623]/60 text-slate-500 line-through opacity-45 cursor-not-allowed'
                        : 'border-emerald-500/35 bg-[#161C2E] text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-60'
                  }`}
                >
                  <span>📞 اتصال بصديق (+30ث)</span>
                </button>
              </div>
            </div>
          )}

          {/* Revealed Answer Box */}
          {active.revealed && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              data-testid="sj-answer-box"
              className="rounded-2xl border border-emerald-400/45 bg-emerald-500/12 px-5 py-4 text-center space-y-1.5"
            >
              <p className="text-xs font-bold text-emerald-300">الإجابة الصحيحة</p>
              <p className="font-display text-2xl font-black text-[#F5F2EB] sm:text-3xl">
                {question.answer}
              </p>
            </motion.div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          {/* Action Controls */}
          <div className="border-t border-white/10 pt-5">
            {!active.revealed ? (
              isHost ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onRevealAnswer}
                  data-testid="sj-reveal-btn"
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50"
                >
                  <Eye className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>إظهار الإجابة</span>
                </button>
              ) : (
                <p className="text-center text-sm font-medium text-slate-300">
                  بانتظار الليدر <span className="font-bold text-amber-300">{hostName}</span> لإظهار الإجابة...
                </p>
              )
            ) : isHost ? (
              <div className="space-y-2.5">
                <p className="text-center text-xs font-semibold text-slate-400">
                  اختر الفريق الذي أجاب بشكل صحيح لاحتساب النقاط والانتقال للدور التالي
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAwardQuestion('team1')}
                    data-testid="sj-award-team1"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-rose-400/50 bg-rose-600 px-4 py-3 font-display text-sm sm:text-base font-extrabold text-white transition-transform hover:bg-rose-500 active:scale-[0.98] disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">نقاط {seenJeem.team1Name}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAwardQuestion('team2')}
                    data-testid="sj-award-team2"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-sky-600 px-4 py-3 font-display text-sm sm:text-base font-extrabold text-white transition-transform hover:bg-sky-500 active:scale-[0.98] disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">نقاط {seenJeem.team2Name}</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onAwardQuestion('none')}
                    data-testid="sj-award-none"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1B2236] px-4 py-3 font-display text-sm sm:text-base font-extrabold text-slate-200 transition-colors hover:bg-[#232B42] disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>لا أحد جاوب</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-center text-sm font-medium text-slate-300">
                بانتظار الليدر <span className="font-bold text-amber-300">{hostName}</span> لاحتساب النقاط...
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
