import { motion } from 'motion/react';
import { Award, Crown, RotateCcw, Shield, Trophy } from 'lucide-react';
import { CARD_BATTLE_TOTAL_ROUNDS } from '../game/cardBattleRules';
import {
  getAllPlayers,
  getEffectiveSettings,
  getGameModeLabel,
  getSortedLeaderboard,
} from '../game/rules';
import {
  SEEN_JEEM_TOTAL_QUESTIONS,
  normalizeSeenJeemState,
} from '../game/seenJeemRules';
import {
  computeLiarsAwards,
  normalizeLiarsTableState,
} from '../game/liarsTableRules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface PodiumScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onReturnToLobby: () => Promise<void>;
}

export function PodiumScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onReturnToLobby,
}: PodiumScreenProps) {
  const settings = getEffectiveSettings(room);
  const cb = room.cardBattle;
  const sj = room.seenJeem ? normalizeSeenJeemState(room.seenJeem) : null;
  const lt = room.liarsTable ? normalizeLiarsTableState(room.liarsTable) : null;
  const isSeenJeem = Boolean(sj);
  const isLiarsTable = Boolean(lt) && !isSeenJeem;
  const isCardBattle = Boolean(cb) && !isSeenJeem && !isLiarsTable;
  const isCard2v2 = isCardBattle && cb?.subMode === '2v2';
  const isTeamPodium = isCard2v2 || isSeenJeem;

  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';

  if (isLiarsTable && lt) {
    const awards = computeLiarsAwards(lt);
    const winner = awards.winnerId ? room.players[awards.winnerId] : null;
    const detective = awards.topDetectiveId ? room.players[awards.topDetectiveId] : null;
    const liar = awards.biggestLiarId ? room.players[awards.biggestLiarId] : null;

    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <section className="relative overflow-hidden rounded-3xl border-2 border-amber-400/45 bg-gradient-to-b from-[#0E4636] via-[#0B2C24] to-[#0E131D] p-6 sm:p-10 text-center space-y-6 shadow-2xl shadow-black/60">
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.22 }}
            className="space-y-3"
          >
            <div className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-amber-400/60 bg-amber-400/20 text-amber-300 shadow-lg shadow-amber-400/20">
              <Crown className="w-10 h-10" aria-hidden="true" />
            </div>

            <p className="text-sm font-bold text-amber-300">
              النتيجة النهائية · طاولة الكذابين · {lt.roundNumber} جولات
            </p>

            <h1
              data-testid="podium-winner-headline"
              className="font-display text-3xl sm:text-5xl font-black text-[#F5F2EB]"
            >
              ملك الطابلة 🏆 {winner?.name ?? 'البطل'}!
            </h1>

            {winner && (
              <div className="mx-auto flex w-fit items-center gap-3 rounded-2xl border border-amber-400/35 bg-black/35 px-5 py-3">
                <PlayerAvatar name={winner.name} avatarIndex={winner.avatarIndex} size="md" />
                <div className="text-right">
                  <p className="font-display text-lg font-extrabold text-amber-200">{winner.name}</p>
                  <p className="text-xs font-semibold text-emerald-200 tabular-nums">
                    بقي بـ {lt.lives[winner.id] ?? 0} من {lt.startingLives} أرواح ❤️
                  </p>
                </div>
              </div>
            )}
          </motion.div>

          {/* Match Awards */}
          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-emerald-400/30 bg-black/35 p-5 text-right space-y-2">
              <p className="text-xs font-bold text-emerald-300">أقوى كاشف للخرطي 🚨</p>
              <p className="font-display text-xl font-black text-[#F5F2EB]">
                {detective ? detective.name : 'لا يوجد'}
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                {awards.topDetectiveCount > 0
                  ? `كشف ${awards.topDetectiveCount} ${awards.topDetectiveCount === 1 ? 'كذبة' : 'كذبات'} بنجاح`
                  : 'لم تُكشف أي كذبة في هذه المباراة'}
              </p>
            </div>

            <div className="rounded-2xl border border-rose-400/30 bg-black/35 p-5 text-right space-y-2">
              <p className="text-xs font-bold text-rose-300">أكبر خراط في الطابلة 😂</p>
              <p className="font-display text-xl font-black text-[#F5F2EB]">
                {liar ? liar.name : 'الجميع صادق!'}
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                {awards.biggestLiarCount > 0
                  ? `انمسك وهو يكذب ${awards.biggestLiarCount} ${awards.biggestLiarCount === 1 ? 'مرة' : 'مرات'}`
                  : 'ما حصل حتى واحد في الكذب'}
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

          <div className="border-t border-white/10 pt-6">
            {isHost ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={onReturnToLobby}
                data-testid="return-to-lobby-btn"
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-8 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>{isBusy ? 'جاري العودة...' : 'العودة للوبي'}</span>
              </button>
            ) : (
              <p className="text-sm font-medium text-slate-300">
                بانتظار المضيف <span className="font-bold text-amber-300">{hostName}</span> للعودة إلى اللوبي...
              </p>
            )}
          </div>
        </section>
      </div>
    );
  }

  const leaderboard = getSortedLeaderboard(room.players);

  const topScore = leaderboard[0]?.player.score ?? 0;
  const winners = leaderboard.filter((entry) => entry.player.score === topScore);
  const topThree = leaderboard.slice(0, 3);
  const restPlayers = leaderboard.slice(3);

  const first = topThree[0];
  const second = topThree[1];
  const third = topThree[2];

  const allPlayers = getAllPlayers(room.players);
  const team1Label = isSeenJeem && sj ? sj.team1Name : 'الفريق الأحمر';
  const team2Label = isSeenJeem && sj ? sj.team2Name : 'الفريق الأزرق';
  const team1Score = isSeenJeem && sj ? sj.team1Score : (cb?.teamScores?.red ?? 0);
  const team2Score = isSeenJeem && sj ? sj.team2Score : (cb?.teamScores?.blue ?? 0);

  const team1Players = isSeenJeem
    ? allPlayers.filter((p) => p.team === 'red')
    : (cb?.fighterIds ?? [])
        .map((id) => room.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.team === 'red'));
  const team2Players = isSeenJeem
    ? allPlayers.filter((p) => p.team === 'blue')
    : (cb?.fighterIds ?? [])
        .map((id) => room.players[id])
        .filter((p): p is NonNullable<typeof p> => Boolean(p && p.team === 'blue'));

  const teamHeadline =
    team1Score > team2Score
      ? `فاز ${team1Label} بالمركز الأول!`
      : team2Score > team1Score
        ? `فاز ${team2Label} بالمركز الأول!`
        : `تعادل مثير بين ${team1Label} و ${team2Label}!`;

  const totalRoundsCount = isCardBattle ? CARD_BATTLE_TOTAL_ROUNDS : settings.maxRounds;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Celebratory Winner Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-[#121623] p-6 sm:p-10 text-center space-y-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-amber-400/12 to-transparent"
        />

        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative space-y-3"
        >
          <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-amber-300">
            <Trophy className="w-8 h-8" aria-hidden="true" />
          </div>

          <p className="text-sm font-medium text-amber-400">
            <span>النتيجة النهائية</span>
            {' · '}
            <bdi>
              {getGameModeLabel(
                isSeenJeem ? 'seen_jeem' : isCardBattle ? 'card_battle' : settings.gameMode
              )}
            </bdi>
            {isCardBattle && cb && (
              <>
                {' '}
                <span dir="ltr" className="inline-block font-mono">
                  ({cb.subMode})
                </span>
              </>
            )}
            {' · '}
            {isSeenJeem && sj ? (
              <span className="tabular-nums">
                {sj.answeredQuestionIds.length} / {SEEN_JEEM_TOTAL_QUESTIONS} سؤال
              </span>
            ) : (
              <span className="tabular-nums">
                {totalRoundsCount}{' '}
                {totalRoundsCount === 1 ? 'جولة' : totalRoundsCount === 2 ? 'جولتان' : 'جولات'}
              </span>
            )}
          </p>

          <h1
            data-testid="podium-winner-headline"
            className="font-display text-3xl font-black text-[#F5F2EB] sm:text-4xl"
          >
            {isTeamPodium
              ? teamHeadline
              : winners.length > 1
                ? `تعادل في الصدارة: ${winners.map((w) => w.player.name).join(' و ')}`
                : `الفائز بالمركز الأول: ${first?.player.name ?? 'البطل'}!`}
          </h1>

          {isTeamPodium ? (
            <p className="text-sm sm:text-base text-slate-300">
              {isSeenJeem ? 'انتهت مباراة سين جيم DZ بنتيجة ' : 'انتهت جميع جولات معركة البطاقات DZ الست بنتيجة '}
              <strong className="font-mono font-bold text-rose-300 tabular-nums">{team1Score}</strong>{' '}
              مقابل{' '}
              <strong className="font-mono font-bold text-sky-300 tabular-nums">{team2Score}</strong>.
            </p>
          ) : (
            <p className="text-sm sm:text-base text-slate-300">
              مباراة رائعة! أعلى رصيد في هذه الجلسة{' '}
              <strong className="font-mono font-bold text-amber-300 tabular-nums">{topScore}</strong>{' '}
              {topScore === 1 ? 'نقطة' : topScore === 2 ? 'نقطتان' : 'نقاط'}.
            </p>
          )}
        </motion.div>

        {isTeamPodium ? (
          /* Team Victory Cards (Seen Jeem DZ & Card Battle 2v2) */
          <div className="relative grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2">
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.05, duration: 0.3 }}
              className={`rounded-2xl border p-5 space-y-4 text-right ${
                team1Score > team2Score
                  ? 'border-amber-400/60 bg-rose-500/14 shadow-xl shadow-rose-500/10'
                  : 'border-rose-500/25 bg-[#171C2C]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-lg font-extrabold text-rose-200 truncate">
                    {team1Label}
                  </h2>
                </div>
                {team1Score > team2Score && (
                  <Crown className="w-5 h-5 text-amber-300 shrink-0" aria-label="الفريق الفائز" />
                )}
              </div>
              <p className="font-mono text-4xl font-black text-rose-300 tabular-nums">
                {team1Score}{' '}
                <span className="font-sans text-sm font-semibold text-slate-300">نقطة</span>
              </p>
              {team1Players.length > 0 && (
                <ul className="space-y-2 border-t border-white/10 pt-3">
                  {team1Players.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5">
                      <PlayerAvatar name={p.name} avatarIndex={p.avatarIndex} size="sm" />
                      <span className="text-sm font-bold text-[#F5F2EB] truncate">
                        {p.name}
                        {p.id === myPlayerId && (
                          <span className="mr-1 text-xs text-amber-400">(أنت)</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>

            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.3 }}
              className={`rounded-2xl border p-5 space-y-4 text-right ${
                team2Score > team1Score
                  ? 'border-amber-400/60 bg-sky-500/14 shadow-xl shadow-sky-500/10'
                  : 'border-sky-500/25 bg-[#171C2C]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-lg font-extrabold text-sky-200 truncate">
                    {team2Label}
                  </h2>
                </div>
                {team2Score > team1Score && (
                  <Crown className="w-5 h-5 text-amber-300 shrink-0" aria-label="الفريق الفائز" />
                )}
              </div>
              <p className="font-mono text-4xl font-black text-sky-300 tabular-nums">
                {team2Score}{' '}
                <span className="font-sans text-sm font-semibold text-slate-300">نقطة</span>
              </p>
              {team2Players.length > 0 && (
                <ul className="space-y-2 border-t border-white/10 pt-3">
                  {team2Players.map((p) => (
                    <li key={p.id} className="flex items-center gap-2.5">
                      <PlayerAvatar name={p.name} avatarIndex={p.avatarIndex} size="sm" />
                      <span className="text-sm font-bold text-[#F5F2EB] truncate">
                        {p.name}
                        {p.id === myPlayerId && (
                          <span className="mr-1 text-xs text-amber-400">(أنت)</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          </div>
        ) : (
          /* Classic Top 3 Individual Podium (centered 2-column layout when 2 players) */
          <div
            className={`relative grid grid-cols-1 items-end gap-4 pt-4 ${
              third ? 'sm:grid-cols-3' : 'mx-auto max-w-xl sm:grid-cols-2'
            }`}
          >
            {/* 2nd Place */}
            {second ? (
              <motion.div
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.12, duration: 0.3 }}
                className={`flex flex-col items-center gap-3 rounded-2xl border border-slate-400/25 bg-[#171C2C] p-5 sm:min-h-[188px] sm:justify-end ${
                  third ? 'order-2 sm:order-1' : 'order-2'
                }`}
              >
                <Award className="w-5 h-5 text-slate-300" aria-hidden="true" />
                <PlayerAvatar
                  name={second.player.name}
                  avatarIndex={second.player.avatarIndex}
                  size="md"
                />
                <div className="space-y-0.5 text-center">
                  <p className="font-mono text-xs font-bold text-slate-400">المركز #{second.rank}</p>
                  <p className="font-display text-lg font-bold text-[#F5F2EB] truncate max-w-[180px]">
                    {second.player.name}
                  </p>
                  <p className="font-mono text-xl font-bold text-slate-200 tabular-nums">
                    {second.player.score}{' '}
                    <span className="text-xs font-sans text-slate-400">نقطة</span>
                  </p>
                </div>
              </motion.div>
            ) : third ? (
              <div className="hidden sm:block sm:order-1" />
            ) : null}

            {/* 1st Place (Center Elevated on 3-player, Prominent First on 2-player) */}
            {first && (
              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.04, duration: 0.32 }}
                className={`flex flex-col items-center gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/12 p-6 sm:min-h-[224px] sm:justify-end shadow-xl shadow-amber-500/10 ${
                  third ? 'order-1 sm:order-2' : 'order-1'
                }`}
              >
                <Crown className="w-6 h-6 text-amber-300" aria-hidden="true" />
                <PlayerAvatar
                  name={first.player.name}
                  avatarIndex={first.player.avatarIndex}
                  size="lg"
                />
                <div className="space-y-0.5 text-center">
                  <p className="font-mono text-xs font-bold text-amber-300">المركز #{first.rank}</p>
                  <p className="font-display text-xl font-black text-[#F5F2EB] truncate max-w-[200px]">
                    {first.player.name}
                  </p>
                  <p className="font-mono text-2xl font-bold text-amber-300 tabular-nums">
                    {first.player.score}{' '}
                    <span className="text-xs font-sans text-amber-200/80">نقطة</span>
                  </p>
                </div>
              </motion.div>
            )}

            {/* 3rd Place */}
            {third && (
              <motion.div
                initial={{ y: 16, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2, duration: 0.3 }}
                className="order-3 flex flex-col items-center gap-3 rounded-2xl border border-orange-400/25 bg-[#171C2C] p-5 sm:min-h-[164px] sm:justify-end"
              >
                <Award className="w-5 h-5 text-orange-300" aria-hidden="true" />
                <PlayerAvatar
                  name={third.player.name}
                  avatarIndex={third.player.avatarIndex}
                  size="md"
                />
                <div className="space-y-0.5 text-center">
                  <p className="font-mono text-xs font-bold text-orange-300/90">
                    المركز #{third.rank}
                  </p>
                  <p className="font-display text-lg font-bold text-[#F5F2EB] truncate max-w-[180px]">
                    {third.player.name}
                  </p>
                  <p className="font-mono text-xl font-bold text-slate-200 tabular-nums">
                    {third.player.score}{' '}
                    <span className="text-xs font-sans text-slate-400">نقطة</span>
                  </p>
                </div>
              </motion.div>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="border-t border-white/8 pt-6">
          {isHost ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={onReturnToLobby}
              data-testid="return-to-lobby-btn"
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-8 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{isBusy ? 'جاري العودة...' : 'العودة للوبي'}</span>
            </button>
          ) : (
            <p className="text-sm font-medium text-slate-300">
              بانتظار المضيف <span className="font-bold text-amber-300">{hostName}</span> للعودة إلى
              اللوبي وبدء مباراة جديدة...
            </p>
          )}
        </div>
      </section>

      {/* Remaining Ranked Players (4th+) for individual podiums */}
      {!isTeamPodium && restPlayers.length > 0 && (
        <section
          aria-label="بقية الترتيب"
          className="rounded-3xl border border-white/10 bg-[#121623] p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#F5F2EB]">بقية الترتيب</h2>
          <ol className="divide-y divide-white/8">
            {restPlayers.map(({ player, rank }) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-center font-mono text-sm font-bold text-slate-400 tabular-nums shrink-0">
                    #{rank}
                  </span>
                  <PlayerAvatar
                    name={player.name}
                    avatarIndex={player.avatarIndex}
                    size="sm"
                    dimmed={!player.connected}
                  />
                  <span className="truncate font-semibold text-[#F5F2EB]">
                    {player.name}
                    {player.id === myPlayerId && (
                      <span className="mr-1 text-xs text-amber-400">(أنت)</span>
                    )}
                  </span>
                </div>
                <div className="shrink-0">
                  <span className="font-mono text-lg font-bold text-[#F5F2EB] tabular-nums">
                    {player.score}
                  </span>
                  <span className="mr-1 text-xs text-slate-400">نقطة</span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
