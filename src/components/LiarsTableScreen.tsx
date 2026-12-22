import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Clock, Eye, Heart, Layers, Play, Send, Skull } from 'lucide-react';
import {
  LIARS_CARD_META,
  LIARS_MAX_PLAY_CARDS,
  LIARS_QUICK_REACTIONS,
  LIARS_REACTION_DURATION_MS,
  LIARS_REVEAL_DURATION_MS,
  isCardValidForTarget,
  isForcedChallenge,
  normalizeLiarsTableState,
} from '../game/liarsTableRules';
import type { RoomData } from '../game/types';
import { LiarsPlayingCard } from './LiarsPlayingCard';
import { PlayerAvatar } from './PlayerAvatar';

interface LiarsTableScreenProps {
  room: RoomData;
  myPlayerId: string;
  serverTimeOffset: number;
  isBusy: boolean;
  error: string | null;
  onPlayCards: (cardIds: string[]) => Promise<void>;
  onCallBluff: () => Promise<void>;
  onTimeout: (expectedTurnId: number) => Promise<void>;
  onAdvanceAfterReveal: (forceByHost: boolean) => Promise<void>;
  onSendReaction: (text: string) => Promise<void>;
}

function HeartsRow({ current, max }: { current: number; max: number }) {
  return (
    <div
      className="flex items-center justify-center gap-1"
      aria-label={`${current} من ${max} أرواح`}
    >
      {Array.from({ length: max }).map((_, idx) => {
        const alive = idx < current;
        return (
          <Heart
            key={idx}
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              alive
                ? 'fill-rose-500 text-rose-500'
                : 'fill-slate-800 text-slate-700 opacity-55'
            }`}
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export function LiarsTableScreen({
  room,
  myPlayerId,
  serverTimeOffset,
  isBusy,
  error,
  onPlayCards,
  onCallBluff,
  onTimeout,
  onAdvanceAfterReveal,
  onSendReaction,
}: LiarsTableScreenProps) {
  const state = useMemo(
    () => (room.liarsTable ? normalizeLiarsTableState(room.liarsTable) : null),
    [room.liarsTable]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now() + serverTimeOffset);
  const firedTimeoutTurnRef = useRef<number | null>(null);
  const firedRevealEndRef = useRef<number | null>(null);

  const isHost = room.hostId === myPlayerId;

  // Live ticker synchronized to Firebase server offset (1s cadence avoids excessive re-renders)
  useEffect(() => {
    setNowMs(Date.now() + serverTimeOffset);
    const id = window.setInterval(() => {
      setNowMs(Date.now() + serverTimeOffset);
    }, 1000);
    return () => window.clearInterval(id);
  }, [serverTimeOffset, state?.turnId, state?.stage, state?.roundNumber]);

  // Clear local card selection whenever the turn or round changes
  useEffect(() => {
    setSelectedIds([]);
  }, [state?.turnId, state?.roundNumber, state?.stage]);

  // Automatic turn timeout trigger (guard prevents duplicate calls)
  useEffect(() => {
    if (!state || state.stage !== 'playing') return;
    if (nowMs < state.turnEndsAt) return;
    if (firedTimeoutTurnRef.current === state.turnId) return;
    firedTimeoutTurnRef.current = state.turnId;
    onTimeout(state.turnId).catch(() => {});
  }, [nowMs, state, onTimeout]);

  // Automatic reveal-phase advance after 5s
  useEffect(() => {
    if (!state || state.stage !== 'reveal' || !state.reveal) return;
    if (nowMs < state.reveal.revealEndsAt) return;
    if (firedRevealEndRef.current === state.reveal.revealEndsAt) return;
    firedRevealEndRef.current = state.reveal.revealEndsAt;
    onAdvanceAfterReveal(false).catch(() => {});
  }, [nowMs, state, onAdvanceAfterReveal]);

  if (!state) {
    return (
      <div className="rounded-3xl border border-white/10 bg-[#121623] p-8 text-center">
        <p className="font-display text-lg font-bold text-[#F5F2EB]">
          جاري تجهيز طاولة الكذابين...
        </p>
      </div>
    );
  }

  const myLives = state.lives[myPlayerId] ?? 0;
  const isPlayerInGame = state.seatOrder.includes(myPlayerId);
  const isEliminated = isPlayerInGame && myLives <= 0;
  const isSpectator = !isPlayerInGame || isEliminated;
  const myHand = state.hands[myPlayerId] ?? [];
  const isMyTurn = state.stage === 'playing' && !isSpectator && state.currentTurnPlayerId === myPlayerId;
  const forcedChallenge = isMyTurn && isForcedChallenge(state, myPlayerId);
  const canCallBluff = isMyTurn && Boolean(state.lastPlay && state.lastPlay.cards.length > 0);
  const canPlaySelected =
    isMyTurn &&
    !forcedChallenge &&
    selectedIds.length >= 1 &&
    selectedIds.length <= LIARS_MAX_PLAY_CARDS;

  const targetMeta = LIARS_CARD_META[state.targetCard];
  const turnRemainingMs = Math.max(0, state.turnEndsAt - nowMs);
  const turnRemainingSec = Math.ceil(turnRemainingMs / 1000);
  const turnPct = Math.min(100, (turnRemainingMs / (state.turnSeconds * 1000)) * 100);
  const isUrgent = state.stage === 'playing' && turnRemainingSec <= 8;

  const revealRemainingMs = state.reveal ? Math.max(0, state.reveal.revealEndsAt - nowMs) : 0;
  const revealPct = Math.min(100, (revealRemainingMs / LIARS_REVEAL_DURATION_MS) * 100);

  // Order opponents around the top/sides clockwise from my seat
  const mySeatIdx = state.seatOrder.indexOf(myPlayerId);
  const opponents = state.seatOrder
    .map((id, idx) => ({ id, offset: mySeatIdx >= 0 ? (idx - mySeatIdx + state.seatOrder.length) % state.seatOrder.length : idx }))
    .filter((entry) => entry.id !== myPlayerId)
    .sort((a, b) => a.offset - b.offset)
    .map((entry) => entry.id);

  const activeTurnName = room.players[state.currentTurnPlayerId]?.name ?? 'اللاعب';

  const getActiveReaction = (playerId: string): string | null => {
    const r = state.reactions[playerId];
    if (!r) return null;
    if (nowMs - r.createdAt > LIARS_REACTION_DURATION_MS) return null;
    return r.text;
  };

  const handleToggleCard = (cardId: string) => {
    if (!isMyTurn || forcedChallenge || isBusy) return;
    setSelectedIds((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (prev.length >= LIARS_MAX_PLAY_CARDS) return prev;
      return [...prev, cardId];
    });
  };

  const handlePlay = async () => {
    if (!canPlaySelected || isBusy) return;
    await onPlayCards(selectedIds);
  };

  return (
    <div
      data-testid="liars-table-screen"
      className="mx-auto max-w-6xl space-y-4 pb-4"
    >
      {/* Lounge Felt Table */}
      <div className="relative overflow-hidden rounded-[2rem] border-2 border-amber-500/35 bg-gradient-to-b from-[#0E4636] via-[#092C23] to-[#061A15] shadow-2xl shadow-black/70">
        {/* Subtle overhead café lamp vignette & felt inner rim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(245,185,66,0.14),transparent_62%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 sm:inset-3 rounded-[1.5rem] border border-amber-300/18"
        />

        <div className="relative flex flex-col gap-5 p-4 sm:p-6">
          {/* Top Status Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-display font-bold text-amber-200">
              <span>الجولة</span>
              <span className="font-mono text-base tabular-nums text-amber-300">
                {state.roundNumber}
              </span>
              <span className="text-emerald-200/50">·</span>
              <span className="text-emerald-100/90">
                دور:{' '}
                <strong className="text-amber-300">
                  {isMyTurn ? 'أنت!' : activeTurnName}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isSpectator && (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-500/40 bg-slate-900/75 px-3 py-1 text-xs font-bold text-slate-200">
                  <Eye className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  {isEliminated ? '💀 خرجت من الطابلة · مشاهدة' : 'وضع المشاهدة'}
                </span>
              )}
              <span
                data-testid="liars-pile-count"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-black/35 px-3 py-1 text-xs font-bold text-amber-100 tabular-nums"
              >
                <Layers className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                الوسط: {state.pileCount} أوراق
              </span>
            </div>
          </div>

          {/* Opponent Seats Row */}
          <div
            data-testid="liars-opponents-row"
            className={`grid gap-3 pt-6 ${
              opponents.length === 1
                ? 'mx-auto w-full max-w-sm grid-cols-1'
                : opponents.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-3'
            }`}
          >
            {opponents.map((oppId) => {
              const opp = room.players[oppId];
              const oppLives = state.lives[oppId] ?? 0;
              const oppElim = oppLives <= 0;
              const oppCardsCount = state.hands[oppId]?.length ?? 0;
              const isOppTurn = state.stage === 'playing' && state.currentTurnPlayerId === oppId;
              const lastPlayBubble =
                state.stage === 'playing' && state.lastPlay?.playerId === oppId
                  ? state.lastPlay.message
                  : null;
              const reaction = getActiveReaction(oppId);

              return (
                <div
                  key={oppId}
                  data-testid={`liars-opponent-${oppId}`}
                  className={`relative flex flex-col items-center gap-2 rounded-2xl border p-3 transition-colors ${
                    oppElim
                      ? 'border-slate-700/60 bg-black/45 opacity-65'
                      : isOppTurn
                        ? 'border-amber-400 bg-black/45 shadow-lg shadow-amber-400/15'
                        : 'border-white/12 bg-black/30'
                  }`}
                >
                  {/* Floating Speech Bubble (reaction overrides lastPlay briefly) */}
                  <AnimatePresence mode="wait">
                    {(reaction || lastPlayBubble) && (
                      <motion.div
                        key={reaction ?? lastPlayBubble}
                        initial={{ opacity: 0, y: 6, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4, scale: 0.92 }}
                        transition={{ duration: 0.18 }}
                        data-testid={reaction ? `liars-reaction-bubble-${oppId}` : `liars-play-bubble-${oppId}`}
                        className={`-mt-7 mb-0.5 max-w-full rounded-xl px-2.5 py-1 text-center text-[11px] sm:text-xs font-extrabold shadow-lg ${
                          reaction
                            ? 'bg-amber-300 text-[#0B0D14]'
                            : 'border border-amber-300/40 bg-[#121623] text-amber-200'
                        }`}
                      >
                        <span className="line-clamp-1">{reaction ?? lastPlayBubble}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="flex items-center gap-2 min-w-0">
                    <div className="relative">
                      <PlayerAvatar
                        name={opp?.name ?? 'لاعب'}
                        avatarIndex={opp?.avatarIndex ?? 0}
                        size="sm"
                        dimmed={oppElim || !opp?.connected}
                      />
                      {oppElim && (
                        <span
                          aria-hidden="true"
                          className="absolute -bottom-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full bg-rose-950 border border-rose-500/60 text-[10px]"
                        >
                          💀
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="truncate font-display text-xs sm:text-sm font-extrabold text-[#F5F2EB]">
                        {opp?.name ?? 'لاعب'}
                      </p>
                      <HeartsRow current={oppLives} max={state.startingLives} />
                    </div>
                  </div>

                  {/* Opponent face-down card backs count */}
                  {oppElim ? (
                    <span className="text-[11px] font-bold text-rose-300">
                      💀 خرج من الطابلة
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5" aria-label={`يملك ${oppCardsCount} أوراق`}>
                      <div className="flex items-center -space-x-2 space-x-reverse">
                        {Array.from({ length: Math.min(oppCardsCount, 5) }).map((_, i) => (
                          <LiarsPlayingCard key={i} faceDown size="xs" />
                        ))}
                      </div>
                      <span
                        data-testid={`liars-card-count-${oppId}`}
                        className="font-mono text-xs font-extrabold text-amber-200 tabular-nums"
                      >
                        {oppCardsCount} {oppCardsCount === 0 ? '(آمن)' : ''}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Center Table: Target Plaque + Timer + Center Pile */}
          <div className="relative mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-4 rounded-3xl border border-amber-400/20 bg-black/25 px-4 py-5 sm:py-6">
            {/* Target Card Plaque */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div
                data-testid="liars-target-card"
                className="flex items-center gap-2.5 rounded-2xl border-2 border-amber-400/65 bg-gradient-to-b from-[#17211E] to-[#0D1412] px-5 py-2.5 shadow-lg shadow-black/45"
              >
                <span className="text-2xl sm:text-3xl" aria-hidden="true">
                  {targetMeta.symbol}
                </span>
                <div className="text-right leading-tight">
                  <p className="text-[11px] font-semibold text-amber-300/80">الورقة المطلوبة</p>
                  <p className="font-display text-lg sm:text-2xl font-black text-[#F5F2EB]">
                    {targetMeta.tableTitleAr}
                  </p>
                </div>
              </div>

              {/* Synchronized Countdown Timer */}
              {state.stage === 'playing' && (
                <div
                  data-testid="liars-turn-timer"
                  className={`flex min-w-[96px] flex-col items-center rounded-2xl border px-4 py-2 ${
                    isUrgent
                      ? 'border-rose-500 bg-rose-950/75 text-rose-200'
                      : 'border-white/15 bg-[#0C1210]/85 text-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-mono text-xl sm:text-2xl font-black tabular-nums">
                    <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{turnRemainingSec}s</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full transition-transform duration-300 origin-right ${
                        isUrgent ? 'bg-rose-500' : 'bg-amber-400'
                      }`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, turnPct / 100))})` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Center Pile (Playing Stage) OR Dramatic Flip Reveal (Reveal Stage) */}
            {state.stage === 'reveal' && state.reveal ? (
              <motion.div
                key={`reveal-${state.turnId}`}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18 }}
                data-testid="liars-reveal-panel"
                className={`w-full space-y-4 rounded-2xl border-2 p-4 sm:p-5 text-center ${
                  state.reveal.wasLie
                    ? 'border-rose-500 bg-rose-950/75'
                    : 'border-emerald-400 bg-emerald-950/75'
                }`}
              >
                  <h2
                    data-testid="liars-reveal-banner"
                    className="font-display text-lg sm:text-2xl font-black text-[#F5F2EB]"
                  >
                    {state.reveal.bannerText}
                  </h2>

                  <div className="flex flex-wrap items-center justify-center gap-3 py-1">
                    {state.reveal.cards.map((card, i) => {
                      const valid = isCardValidForTarget(card, state.reveal!.targetRank);
                      return (
                        <motion.div
                          key={card.id}
                          initial={{ rotateY: 90, opacity: 0, y: -12 }}
                          animate={{ rotateY: 0, opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.12, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <LiarsPlayingCard
                            card={card}
                            size="md"
                            revealStatus={valid ? 'valid' : 'lie'}
                          />
                        </motion.div>
                      );
                    })}
                  </div>

                  {state.reveal.eliminated && (
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs sm:text-sm font-extrabold text-rose-300">
                      <Skull className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {room.players[state.reveal.loserId]?.name ?? 'اللاعب'} خرج من الطابلة!
                      </span>
                    </p>
                  )}

                  <div className="mx-auto max-w-xs space-y-2">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-black/40">
                      <div
                        className="h-full bg-amber-400 transition-transform duration-300 origin-right"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, revealPct / 100))})` }}
                      />
                    </div>
                    <p className="text-xs font-semibold text-slate-200 tabular-nums">
                      الجولة التالية خلال {Math.max(1, Math.ceil(revealRemainingMs / 1000))} ثوانٍ...
                    </p>
                    {isHost && (
                      <button
                        type="button"
                        data-testid="liars-next-round-btn"
                        disabled={isBusy}
                        onClick={() => onAdvanceAfterReveal(true)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-5 py-2 font-display text-sm font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-95 disabled:opacity-50"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        <span>الجولة التالية</span>
                      </button>
                    )}
                  </div>
              </motion.div>
            ) : (
              <div
                key={`pile-${state.roundNumber}`}
                className="flex flex-col items-center gap-2.5 text-center"
              >
                {state.lastPlay ? (
                  <>
                    <div className="flex items-center justify-center -space-x-4 space-x-reverse py-1">
                      {state.lastPlay.cards.map((_, idx) => (
                        <LiarsPlayingCard key={idx} faceDown size="sm" />
                      ))}
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-emerald-100">
                      <strong className="text-amber-300">
                        {room.players[state.lastPlay.playerId]?.name ?? 'لاعب'}
                      </strong>
                      : «{state.lastPlay.message}»
                    </p>
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 py-2 text-emerald-200/75">
                    <LiarsPlayingCard faceDown size="sm" />
                    <p className="text-xs sm:text-sm font-semibold">
                      بداية الجولة — بانتظار أول رمية على الطاولة
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="mx-auto w-full max-w-xl rounded-xl border border-rose-500/45 bg-rose-950/75 px-4 py-2.5 text-center text-sm font-bold text-rose-100"
            >
              {error}
            </div>
          )}

          {/* My Seat Info + Own Floating Reaction Bubble */}
          {isPlayerInGame && (
            <div className="flex flex-col items-center gap-2">
              <AnimatePresence mode="wait">
                {getActiveReaction(myPlayerId) && (
                  <motion.div
                    key={getActiveReaction(myPlayerId)}
                    initial={{ opacity: 0, y: 8, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.92 }}
                    data-testid={`liars-reaction-bubble-${myPlayerId}`}
                    className="rounded-xl bg-amber-300 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-[#0B0D14] shadow-lg"
                  >
                    {getActiveReaction(myPlayerId)}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/35 px-4 py-2">
                <PlayerAvatar
                  name={room.players[myPlayerId]?.name ?? 'أنت'}
                  avatarIndex={room.players[myPlayerId]?.avatarIndex ?? 0}
                  size="sm"
                  dimmed={isEliminated}
                />
                <span className="font-display text-sm font-extrabold text-[#F5F2EB]">
                  {room.players[myPlayerId]?.name ?? 'أنت'} (أنت)
                </span>
                <HeartsRow current={myLives} max={state.startingLives} />
              </div>
            </div>
          )}

          {/* Forced Challenge Notice */}
          {forcedChallenge && (
            <div
              data-testid="liars-forced-notice"
              className="mx-auto flex max-w-lg items-center justify-center gap-2 rounded-2xl border border-rose-400/60 bg-rose-950/80 px-4 py-2.5 text-center text-xs sm:text-sm font-extrabold text-rose-100"
            >
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" aria-hidden="true" />
              <span>كل اللاعبين خلّصوا أوراقهم! لازم تضغط «راك تخرط! 🚨» لحسم الجولة.</span>
            </div>
          )}

          {/* Player Interactive Fanned Hand */}
          {!isSpectator && (
            <div className="space-y-4">
              {myHand.length > 0 ? (
                <div
                  data-testid="liars-my-hand"
                  className="flex flex-wrap items-end justify-center gap-2 sm:gap-3 pt-4 pb-2 min-h-[138px] sm:min-h-[168px]"
                >
                  {myHand.map((card, idx) => {
                    const isSelected = selectedIds.includes(card.id);
                    const spread = myHand.length > 1 ? (idx - (myHand.length - 1) / 2) * 3.5 : 0;
                    const isMatch = isCardValidForTarget(card, state.targetCard);

                    return (
                      <div
                        key={card.id}
                        style={{
                          transform: isSelected ? 'rotate(0deg)' : `rotate(${spread}deg)`,
                          zIndex: isSelected ? 20 : idx + 1,
                        }}
                        className="transition-transform duration-150"
                      >
                        <LiarsPlayingCard
                          card={card}
                          selected={isSelected}
                          disabled={!isMyTurn || forcedChallenge || isBusy}
                          isTargetHighlight={isMyTurn && !forcedChallenge && isMatch && !isSelected}
                          onClick={() => handleToggleCard(card.id)}
                          testId={`liars-hand-card-${card.id}`}
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/45 py-5 text-center">
                  <p className="font-display text-base font-extrabold text-emerald-200">
                    خلصت أوراقك! أنت الآن في أمان إلا إذا تحدّاك اللاعب اللي بعدك.
                  </p>
                </div>
              )}

              {/* Primary Action Controls */}
              <div className="mx-auto flex max-w-xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-center">
                <button
                  type="button"
                  data-testid="liars-play-btn"
                  disabled={!canPlaySelected || isBusy}
                  onClick={handlePlay}
                  className="inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-amber-400 px-6 py-3 font-display text-base font-black text-[#0B0D14] shadow-lg shadow-amber-500/20 transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                >
                  <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {selectedIds.length > 0
                      ? `حط الأوراق (${selectedIds.length}/${LIARS_MAX_PLAY_CARDS})`
                      : 'حط الأوراق'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="liars-bluff-btn"
                  disabled={!canCallBluff || isBusy}
                  onClick={onCallBluff}
                  className={`inline-flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-6 py-3 font-display text-base font-black text-white shadow-lg transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap ${
                    forcedChallenge
                      ? 'border-rose-300 bg-rose-600 shadow-rose-600/50 ring-4 ring-rose-400/50 animate-pulse'
                      : 'border-rose-400/80 bg-gradient-to-b from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 shadow-rose-900/40'
                  }`}
                >
                  <span>راك تخرط! 🚨</span>
                </button>
              </div>
              {isMyTurn && !forcedChallenge && (
                <p className="text-center text-xs text-emerald-100/80">
                  اختر من 1 إلى 3 أوراق من يدك وضعها مقلوبة، أو اضغط «راك تخرط! 🚨» إذا شككت في اللاعب السابق. الجوكر 🃏 يُحسب أي ورقة!
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Algerian Quick-Chat Reaction Pills (available to players & spectators) */}
      <div
        aria-label="تفاعلات سريعة"
        className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/10 bg-[#121623] p-3"
      >
        {LIARS_QUICK_REACTIONS.map((text, idx) => (
          <button
            key={text}
            type="button"
            data-testid={`liars-reaction-btn-${idx}`}
            onClick={() => onSendReaction(text)}
            className="min-h-[40px] rounded-full border border-amber-400/25 bg-[#0B0D14] px-3.5 py-1.5 text-xs sm:text-sm font-bold text-slate-100 transition-colors hover:border-amber-400 hover:bg-amber-400/15 hover:text-amber-200 active:scale-95 whitespace-nowrap"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
