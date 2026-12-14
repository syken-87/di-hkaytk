import {
  ArrowLeft,
  Crown,
  Drama,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  getAllPlayers,
  getConnectedPlayers,
  getEffectiveSettings,
  getSortedLeaderboard,
  isFinalRound,
  MIN_PLAYERS_TO_START,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface ImposterResultsScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onNextRound: () => Promise<void>;
  onShowPodium: () => Promise<void>;
}

export function ImposterResultsScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onNextRound,
  onShowPodium,
}: ImposterResultsScreenProps) {
  const round = room.currentRound;
  if (!round || !round.imposterId) return null;

  const settings = getEffectiveSettings(room);
  const finalRound = isFinalRound(room);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';
  const imposter = room.players[round.imposterId];
  const imposterEscaped = Boolean(round.imposterEscaped);
  const correctVoterIds = round.correctVoterIds ?? [];
  const votes = round.imposterVotes ?? {};
  const answers = round.answers ?? {};

  const leaderboard = getSortedLeaderboard(room.players, round.awardedPlayerIds, round);
  const allPlayers = getAllPlayers(room.players);
  const connectedCount = getConnectedPlayers(room.players).length;
  const canContinue = connectedCount >= MIN_PLAYERS_TO_START;

  // Map targetPlayerId -> array of voter names
  const votersByTarget: Record<string, string[]> = {};
  for (const [voterId, targetId] of Object.entries(votes)) {
    const voter = room.players[voterId];
    if (!voter || !targetId) continue;
    if (!votersByTarget[targetId]) votersByTarget[targetId] = [];
    votersByTarget[targetId].push(voter.name);
  }

  return (
    <div className="space-y-6">
      {/* Dramatic Imposter Reveal Banner + Host CTA */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              نتائج الجولة <span className="tabular-nums">{round.roundNumber}</span> من{' '}
              <span className="tabular-nums">{settings.maxRounds}</span> · كشف الإمبوستر
              {round.endedReason === 'timeout' && ' · انتهى الوقت'}
            </p>

            <div className="flex items-center gap-3">
              {imposterEscaped ? (
                <ShieldAlert className="w-8 h-8 text-rose-400 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-8 h-8 text-emerald-400 shrink-0" aria-hidden="true" />
              )}
              <h1
                data-testid="imposter-reveal-headline"
                className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl"
              >
                الإمبوستر كان{' '}
                <span className={imposterEscaped ? 'text-rose-400' : 'text-amber-300'}>
                  {imposter?.name ?? 'اللاعب'}
                </span>
                !
              </h1>
            </div>

            <p className="text-sm sm:text-base font-medium text-slate-300">
              {imposterEscaped
                ? `نجا ${imposter?.name ?? 'الإمبوستر'} من أعلى الأصوات وحصل على +2 نقطة!`
                : `أحسنتم! تم كشف ${imposter?.name ?? 'الإمبوستر'} بأعلى عدد من الأصوات.`}
              {correctVoterIds.length > 0 && ' · +1 نقطة لكل من صوّت له بنجاح.'}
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

        {/* Secret Imposter Question vs Normal Question Reveal */}
        <div className="grid grid-cols-1 gap-4 border-t border-white/8 pt-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/8 bg-[#0B0D14] p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-400">
              <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>سؤال الجميع</span>
            </div>
            <p className="font-display text-base sm:text-lg font-bold text-[#F5F2EB]">
              {round.normalQuestion}
            </p>
          </div>

          <div
            data-testid="imposter-secret-question-reveal"
            className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 space-y-1.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
              <Drama className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>سؤال الإمبوستر السري ({imposter?.name})</span>
            </div>
            <p className="font-display text-base sm:text-lg font-bold text-rose-100">
              {round.imposterQuestion}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}
      </section>

      {/* Answers + Votes Breakdown (7 cols) alongside Live Leaderboard (5 cols) */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section aria-label="الإجابات وتوزيع الأصوات" className="space-y-3.5 lg:col-span-7">
          {allPlayers.map((player) => {
            const isTheImposter = player.id === round.imposterId;
            const voters = votersByTarget[player.id] ?? [];
            const answerText = answers[player.id];

            return (
              <article
                key={player.id}
                className={`rounded-2xl border p-5 space-y-3 ${
                  isTheImposter
                    ? 'border-rose-400/45 bg-rose-500/10'
                    : 'border-white/8 bg-[#121623]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                    {isTheImposter && (
                      <span className="text-xs font-extrabold text-rose-300 shrink-0">
                        · الإمبوستر {imposterEscaped ? '(+2 نقطة)' : ''}
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-xs font-bold text-slate-400 tabular-nums shrink-0">
                    {voters.length} {voters.length === 1 ? 'صوت' : 'أصوات'}
                  </span>
                </div>

                <p className="text-base font-medium leading-relaxed text-[#F5F2EB]">
                  {answerText ? `«${answerText}»` : 'لم يُرسل إجابة'}
                </p>

                <div className="border-t border-white/8 pt-2.5 text-xs sm:text-sm text-slate-300">
                  <span className="font-semibold text-slate-400">صوّتوا ضده: </span>
                  {voters.length > 0 ? (
                    <span className={isTheImposter ? 'font-semibold text-emerald-300' : 'text-slate-300'}>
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
            {leaderboard.map(({ player, rank, pointsDeltaThisRound }) => (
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
                    {pointsDeltaThisRound > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        +{pointsDeltaThisRound} {pointsDeltaThisRound === 1 ? 'نقطة' : 'نقطتان'} في هذه الجولة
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

          {!finalRound && !canContinue && isHost && (
            <p className="border-t border-white/8 pt-4 text-xs text-rose-300">
              تحتاج إلى لاعبين متصلين على الأقل لبدء الجولة التالية.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
