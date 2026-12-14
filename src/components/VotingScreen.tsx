import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Eye, Vote } from 'lucide-react';
import {
  formatCountdown,
  getEffectiveSettings,
  getEligibleVoterIds,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { playTickSound } from '../utils/sound';

interface VotingScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onCastVote: (storyIndex: number) => Promise<void>;
  onTimerExpired: () => Promise<void>;
}

const OPTION_LABELS = ['القصة الأولى', 'القصة الثانية', 'القصة الثالثة'];

export function VotingScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onCastVote,
  onTimerExpired,
}: VotingScreenProps) {
  const round = room.currentRound;
  const settings = getEffectiveSettings(room);
  const durationMs = (round?.timerDurationSeconds ?? settings.timerDurationSeconds) * 1000;
  const timerEndTime = round?.timerEndTime ?? round?.votingEndsAt ?? 0;

  const computeRemaining = () => {
    if (!timerEndTime) return durationMs;
    return Math.max(0, timerEndTime - (Date.now() + serverTimeOffset));
  };

  const [remainingMs, setRemainingMs] = useState<number>(computeRemaining);
  const expiredTriggeredRef = useRef(false);
  const lastTickSecondRef = useRef<number | null>(null);

  useEffect(() => {
    expiredTriggeredRef.current = false;
    lastTickSecondRef.current = null;
    setRemainingMs(computeRemaining());

    const interval = window.setInterval(() => {
      const next = computeRemaining();
      setRemainingMs(next);

      const secs = Math.ceil(next / 1000);
      if (secs > 0 && secs <= 5 && lastTickSecondRef.current !== secs) {
        lastTickSecondRef.current = secs;
        playTickSound();
      }

      if (next <= 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onTimerExpired().catch(() => {});
      }
    }, 200);

    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerEndTime, serverTimeOffset, round?.roundNumber]);

  if (!round || !round.stories || !round.storytellerId) return null;

  const storyteller = room.players[round.storytellerId];
  const isStoryteller = round.storytellerId === myPlayerId;
  const votes = round.votes ?? {};
  const myVote = votes[myPlayerId];
  const hasVoted = typeof myVote === 'number';
  const eligibleVoterIds = getEligibleVoterIds(room.players, round.storytellerId);
  const votedEligibleCount = eligibleVoterIds.filter((id) => typeof votes[id] === 'number').length;

  const progressRatio = Math.max(0, Math.min(1, durationMs > 0 ? remainingMs / durationMs : 0));
  const isUrgent = remainingMs <= 10_000;

  return (
    <div className="space-y-6">
      {/* Header & Synchronized Countdown */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-amber-400">
              الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
              <span className="tabular-nums">{settings.maxRounds}</span> · قصص{' '}
              <span className="font-bold text-[#F5F2EB]">{storyteller?.name ?? 'الراوي'}</span>
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              {isStoryteller
                ? 'راقب اللاعبين وهم يحاولون كشف حقيقتك'
                : hasVoted
                  ? 'تم تسجيل صوتك! بانتظار البقية'
                  : 'أي قصة من هذه القصص هي الحقيقة؟'}
            </h1>
          </div>

          <div
            data-testid="voting-timer"
            className={`flex items-center gap-2.5 self-start rounded-2xl border px-4 py-2.5 sm:self-center shrink-0 ${
              isUrgent
                ? 'border-rose-500/45 bg-rose-500/12 text-rose-300'
                : 'border-white/10 bg-[#0B0D14] text-amber-300'
            }`}
          >
            <Clock className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span dir="ltr" className="font-mono text-2xl font-bold tabular-nums">
              {formatCountdown(remainingMs)}
            </span>
          </div>
        </div>

        {/* Smooth GPU-composited progress bar */}
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
          <div
            className={`h-full origin-right transition-transform duration-200 ${
              isUrgent ? 'bg-rose-500' : 'bg-amber-400'
            }`}
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            {isStoryteller ? (
              <>
                <Eye className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>أنت الراوي ولا يمكنك التصويت في هذه الجولة</span>
              </>
            ) : hasVoted ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">
                  اخترت {OPTION_LABELS[myVote]} — لا يمكن تغيير التصويت
                </span>
              </>
            ) : (
              <>
                <Vote className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>اضغط مرة واحدة على القصة التي تعتقد أنها حقيقية</span>
              </>
            )}
          </span>
          <span data-testid="vote-progress" className="font-medium text-slate-300 tabular-nums">
            صوّت {votedEligibleCount} من {eligibleVoterIds.length}
          </span>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {/* 3 Shuffled Story Cards */}
      <section aria-label="القصص الثلاث للتصويت" className="space-y-4">
        {round.stories.map((storyText, idx) => {
          const isMyChoice = hasVoted && myVote === idx;
          const canClick = !isStoryteller && !hasVoted && !isBusy && remainingMs > 0;

          return (
            <button
              key={idx}
              type="button"
              disabled={!canClick}
              onClick={() => onCastVote(idx)}
              aria-pressed={isMyChoice}
              data-testid={`story-option-${idx}`}
              className={`group flex w-full flex-col gap-3 rounded-2xl border p-5 sm:p-6 text-right transition-all ${
                isMyChoice
                  ? 'border-amber-400 bg-amber-400/12 shadow-lg shadow-amber-500/10'
                  : canClick
                    ? 'border-white/10 bg-[#121623] hover:border-amber-400/50 hover:bg-[#171C2E] active:scale-[0.99]'
                    : 'border-white/8 bg-[#121623]/80 opacity-85 cursor-default'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className={`font-display text-sm font-bold ${
                    isMyChoice ? 'text-amber-300' : 'text-slate-400 group-hover:text-amber-300'
                  }`}
                >
                  {OPTION_LABELS[idx]}
                </span>
                {isMyChoice ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    اختيارك
                  </span>
                ) : canClick ? (
                  <span className="text-xs font-medium text-slate-400 group-hover:text-amber-300">
                    اختر كحقيقة
                  </span>
                ) : null}
              </div>
              <p className="text-base sm:text-lg font-medium leading-relaxed text-[#F5F2EB]">
                {storyText}
              </p>
            </button>
          );
        })}
      </section>
    </div>
  );
}
