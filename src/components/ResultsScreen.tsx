import { ArrowLeft, CheckCircle2, Crown, Sparkles, Trophy, XCircle } from 'lucide-react';
import {
  formatStorytellerRevealedAr,
  getConnectedPlayers,
  getEffectiveSettings,
  getSortedLeaderboard,
  isFinalRound,
  MIN_PLAYERS_TO_START,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface ResultsScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onNextRound: () => Promise<void>;
  onShowPodium: () => Promise<void>;
}

const OPTION_LABELS = ['القصة الأولى', 'القصة الثانية', 'القصة الثالثة'];

export function ResultsScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onNextRound,
  onShowPodium,
}: ResultsScreenProps) {
  const round = room.currentRound;
  if (!round || !round.stories || typeof round.trueStoryIndex !== 'number' || !round.storytellerId) {
    return null;
  }

  const settings = getEffectiveSettings(room);
  const finalRound = isFinalRound(room);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';
  const storyteller = room.players[round.storytellerId];
  const votes = round.votes ?? {};
  const awardedIds = round.awardedPlayerIds ?? [];
  const myGuessCorrect = awardedIds.includes(myPlayerId);
  const isStoryteller = round.storytellerId === myPlayerId;

  const leaderboard = getSortedLeaderboard(room.players, awardedIds, round);
  const connectedCount = getConnectedPlayers(room.players).length;
  const canContinue = connectedCount >= MIN_PLAYERS_TO_START;

  const votersByStory: [string[], string[], string[]] = [[], [], []];
  for (const [playerId, choiceIdx] of Object.entries(votes)) {
    if (choiceIdx >= 0 && choiceIdx <= 2 && room.players[playerId]) {
      votersByStory[choiceIdx].push(room.players[playerId].name);
    }
  }

  return (
    <div className="space-y-6">
      {/* Round Outcome Banner + Host Next Round / Final Winner CTA above the fold */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              نتائج الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
              <span className="tabular-nums">{settings.maxRounds}</span> · الراوي:{' '}
              <span className="font-bold text-[#F5F2EB]">{storyteller?.name ?? 'الراوي'}</span>
              {round.endedReason === 'timeout' && ' · انتهى الوقت'}
            </p>

            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              {isStoryteller
                ? formatStorytellerRevealedAr(awardedIds.length)
                : myGuessCorrect
                  ? 'أحسنت! اكتشفت القصة الحقيقية (+1 نقطة)'
                  : 'للأسف! وقعت في فخ الكذبة هذه المرة'}
            </h1>

            <p className="text-sm text-slate-400">
              {awardedIds.length > 0
                ? 'تمت إضافة +1 نقطة لكل من اختار القصة الحقيقية.'
                : 'لم يحصل أي لاعب على نقاط في هذه الجولة.'}
            </p>
          </div>

          <div className="shrink-0">
            {isHost ? (
              <button
                type="button"
                disabled={(!finalRound && !canContinue) || isBusy}
                onClick={finalRound ? onShowPodium : onNextRound}
                className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-amber-400 px-7 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <span>
                  {isBusy
                    ? 'جاري التحضير...'
                    : finalRound
                      ? 'عرض الفائز النهائي'
                      : 'الجولة التالية'}
                </span>
                <ArrowLeft className="w-5 h-5 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <p className="text-sm font-medium text-slate-300">
                بانتظار <span className="font-bold text-amber-300">{hostName}</span>{' '}
                {finalRound ? 'لعرض الفائز النهائي...' : 'للجولة التالية...'}
              </p>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}
      </section>

      {/* Side-by-side on desktop: Revealed Stories (7 cols) + Live Sorted Leaderboard (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section aria-label="كشف القصص والأصوات" className="space-y-4 lg:col-span-7">
          {round.stories.map((storyText, idx) => {
            const isTruth = idx === round.trueStoryIndex;
            const voters = votersByStory[idx];
            const myVoteMatches = votes[myPlayerId] === idx;

            return (
              <article
                key={idx}
                data-testid={isTruth ? 'revealed-truth-card' : `revealed-lie-card-${idx}`}
                className={`rounded-2xl border p-5 sm:p-6 space-y-3.5 ${
                  isTruth
                    ? 'border-emerald-400/50 bg-emerald-500/10'
                    : 'border-white/8 bg-[#121623]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isTruth ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />
                    )}
                    <span
                      className={`font-display text-sm font-extrabold ${
                        isTruth ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isTruth ? 'الحقيقة' : 'كذبة'} · {OPTION_LABELS[idx]}
                    </span>
                  </div>

                  {myVoteMatches && (
                    <span
                      className={`text-xs font-bold ${
                        isTruth ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isTruth ? 'اختيارك (+1 نقطة)' : 'اختيارك'}
                    </span>
                  )}
                </div>

                <p className="text-base sm:text-lg font-medium leading-relaxed text-[#F5F2EB]">
                  {storyText}
                </p>

                <div className="border-t border-white/8 pt-3 text-xs sm:text-sm text-slate-300">
                  <span className="font-semibold text-slate-400">المصوّتون: </span>
                  {voters.length > 0 ? (
                    <span className={isTruth ? 'font-semibold text-emerald-200' : 'text-slate-300'}>
                      {voters.join(' · ')}
                    </span>
                  ) : (
                    <span className="text-slate-500">لا أحد</span>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        {/* Live Sorted Leaderboard */}
        <section
          aria-label="لوحة الصدارة"
          className="rounded-3xl border border-white/10 bg-[#121623] p-6 space-y-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-400" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
                لوحة الصدارة
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              مرتبة حسب النقاط
            </span>
          </div>

          <ol className="divide-y divide-white/8">
            {leaderboard.map(({ player, rank, gainedThisRound }) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-7 text-center font-mono text-sm font-bold tabular-nums shrink-0 ${
                      rank === 1 ? 'text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    #{rank}
                  </span>
                  <PlayerAvatar
                    name={player.name}
                    avatarIndex={player.avatarIndex}
                    size="sm"
                    dimmed={!player.connected}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate font-semibold text-[#F5F2EB]">
                        {player.name}
                      </span>
                      {player.id === myPlayerId && (
                        <span className="text-xs text-amber-400 shrink-0">(أنت)</span>
                      )}
                      {player.id === room.hostId && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="المضيف" />
                      )}
                    </div>
                    {gainedThisRound && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        +1 نقطة في هذه الجولة
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-left shrink-0">
                  <span className="font-mono text-xl font-bold text-[#F5F2EB] tabular-nums">
                    {player.score}
                  </span>
                  <span className="mr-1 text-xs text-slate-400">نقطة</span>
                </div>
              </li>
            ))}
          </ol>

          {!canContinue && isHost && (
            <p className="border-t border-white/8 pt-4 text-xs text-rose-300">
              تحتاج إلى لاعبين متصلين على الأقل لبدء الجولة التالية.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
