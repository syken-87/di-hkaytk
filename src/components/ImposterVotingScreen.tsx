import { useEffect, useRef, useState } from 'react';
import { Check, Clock, MessageSquareQuote, Vote } from 'lucide-react';
import {
  formatCountdown,
  getAllPlayers,
  getConnectedPlayers,
  getEffectiveSettings,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { playTickSound } from '../utils/sound';
import { PlayerAvatar } from './PlayerAvatar';

interface ImposterVotingScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onCastImposterVote: (targetPlayerId: string) => Promise<void>;
  onTimerExpired: () => Promise<void>;
}

export function ImposterVotingScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onCastImposterVote,
  onTimerExpired,
}: ImposterVotingScreenProps) {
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

  if (!round) return null;

  const allPlayers = getAllPlayers(room.players);
  const connectedPlayers = getConnectedPlayers(room.players);
  const answers = round.answers ?? {};
  const votes = round.imposterVotes ?? {};
  const myVote = votes[myPlayerId];
  const hasVoted = typeof myVote === 'string' && myVote.length > 0;
  const votedConnectedCount = connectedPlayers.filter(
    (p) => typeof votes[p.id] === 'string' && votes[p.id].length > 0
  ).length;

  const progressRatio = Math.max(0, Math.min(1, durationMs > 0 ? remainingMs / durationMs : 0));
  const isUrgent = remainingMs <= 10_000;

  return (
    <div className="space-y-6">
      {/* Revealed Normal Question & Synchronized Countdown */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-400">
              <MessageSquareQuote className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
                <span className="tabular-nums">{settings.maxRounds}</span> · السؤال الأصلي
              </span>
            </p>
            <h1
              data-testid="imposter-revealed-normal-question"
              className="font-display text-2xl font-extrabold leading-snug text-[#F5F2EB] sm:text-3xl"
            >
              {round.normalQuestion}
            </h1>
          </div>

          <div
            data-testid="voting-timer"
            className={`flex items-center gap-2.5 self-start rounded-2xl border px-4 py-2.5 shrink-0 ${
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

        {/* GPU-composited countdown bar */}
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
            {hasVoted ? (
              <>
                <Check className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="text-emerald-300">
                  صوّتّ ضد <strong className="font-bold">{room.players[myVote]?.name ?? 'لاعب'}</strong> — بانتظار البقية
                </span>
              </>
            ) : (
              <>
                <Vote className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>ناقشوا الإجابات واضغط على اللاعب الذي تظن أنه الإمبوستر</span>
              </>
            )}
          </span>
          <span data-testid="vote-progress" className="font-medium text-slate-300 tabular-nums">
            صوّت {votedConnectedCount} من {connectedPlayers.length}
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

      {/* Player Answers Grid & Suspect Voting */}
      <section aria-label="إجابات اللاعبين والتصويت" className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {allPlayers.map((player) => {
          const isMe = player.id === myPlayerId;
          const answerText = answers[player.id];
          const isMySuspect = hasVoted && myVote === player.id;
          const canVoteForPlayer = !isMe && !hasVoted && !isBusy && remainingMs > 0;

          if (isMe) {
            return (
              <div
                key={player.id}
                data-testid={`imposter-answer-card-${player.id}`}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-white/8 bg-[#121623]/80 p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar
                      name={player.name}
                      avatarIndex={player.avatarIndex}
                      size="sm"
                    />
                    <span className="truncate font-display text-base font-bold text-[#F5F2EB]">
                      {player.name}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-slate-400 shrink-0">إجابتك</span>
                </div>
                <p className="text-base font-medium leading-relaxed text-slate-200">
                  {answerText ? `«${answerText}»` : 'لم يُرسل إجابة'}
                </p>
              </div>
            );
          }

          return (
            <button
              key={player.id}
              type="button"
              disabled={!canVoteForPlayer}
              onClick={() => onCastImposterVote(player.id)}
              aria-pressed={isMySuspect}
              data-testid={`imposter-vote-option-${player.id}`}
              className={`group flex flex-col justify-between gap-4 rounded-2xl border p-5 text-right transition-all ${
                isMySuspect
                  ? 'border-amber-400 bg-amber-400/12 shadow-lg shadow-amber-500/10'
                  : canVoteForPlayer
                    ? 'border-white/10 bg-[#121623] hover:border-amber-400/50 hover:bg-[#171C2E] active:scale-[0.99]'
                    : 'border-white/8 bg-[#121623]/80 opacity-85 cursor-default'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar
                    name={player.name}
                    avatarIndex={player.avatarIndex}
                    size="sm"
                    dimmed={!player.connected}
                  />
                  <span className="truncate font-display text-base font-bold text-[#F5F2EB]">
                    {player.name}
                  </span>
                </div>

                {isMySuspect ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 shrink-0">
                    <Check className="w-4 h-4" aria-hidden="true" />
                    صوتك
                  </span>
                ) : canVoteForPlayer ? (
                  <span className="text-xs font-semibold text-slate-400 group-hover:text-amber-300 shrink-0">
                    تصويت كإمبوستر
                  </span>
                ) : null}
              </div>

              <p className="text-base sm:text-lg font-medium leading-relaxed text-[#F5F2EB]">
                {answerText ? `«${answerText}»` : 'لم يُرسل إجابة'}
              </p>
            </button>
          );
        })}
      </section>
    </div>
  );
}
