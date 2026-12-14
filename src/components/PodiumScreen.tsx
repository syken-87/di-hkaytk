import { motion } from 'motion/react';
import { Award, Crown, RotateCcw, Trophy } from 'lucide-react';
import {
  getEffectiveSettings,
  getGameModeLabel,
  getSortedLeaderboard,
} from '../game/rules';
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
  const leaderboard = getSortedLeaderboard(room.players);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';

  const topScore = leaderboard[0]?.player.score ?? 0;
  const winners = leaderboard.filter((entry) => entry.player.score === topScore);
  const topThree = leaderboard.slice(0, 3);
  const restPlayers = leaderboard.slice(3);

  // Order podium slots visually: [2nd, 1st, 3rd] on desktop for classic elevated center podium
  const first = topThree[0];
  const second = topThree[1];
  const third = topThree[2];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Celebratory Winner Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-[#121623] p-6 sm:p-10 text-center space-y-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-amber-400/12 to-transparent"
        />

        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative space-y-3"
        >
          <div className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-amber-300">
            <Trophy className="w-8 h-8" aria-hidden="true" />
          </div>

          <p className="text-sm font-medium text-amber-400">
            النتيجة النهائية · {getGameModeLabel(settings.gameMode)} ·{' '}
            <span className="tabular-nums">{settings.maxRounds}</span>{' '}
            {settings.maxRounds === 1 ? 'جولة' : settings.maxRounds === 2 ? 'جولتان' : 'جولات'}
          </p>

          <h1
            data-testid="podium-winner-headline"
            className="font-display text-3xl font-black text-[#F5F2EB] sm:text-4xl"
          >
            {winners.length > 1
              ? `تعادل في الصدارة: ${winners.map((w) => w.player.name).join(' و ')}`
              : `الفائز بالمركز الأول: ${first?.player.name ?? 'البطل'}!`}
          </h1>

          <p className="text-sm sm:text-base text-slate-300">
            مباراة رائعة! أعلى رصيد في هذه الجلسة{' '}
            <strong className="font-mono font-bold text-amber-300 tabular-nums">{topScore}</strong>{' '}
            {topScore === 1 ? 'نقطة' : topScore === 2 ? 'نقطتان' : 'نقاط'}.
          </p>
        </motion.div>

        {/* Classic Top 3 Podium */}
        <div className="relative grid grid-cols-1 items-end gap-4 pt-4 sm:grid-cols-3">
          {/* 2nd Place */}
          {second ? (
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.3 }}
              className="order-2 sm:order-1 flex flex-col items-center gap-3 rounded-2xl border border-slate-400/25 bg-[#171C2C] p-5 sm:min-h-[188px] sm:justify-end"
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
                  {second.player.score} <span className="text-xs font-sans text-slate-400">نقطة</span>
                </p>
              </div>
            </motion.div>
          ) : (
            <div className="hidden sm:block sm:order-1" />
          )}

          {/* 1st Place (Center Elevated) */}
          {first && (
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.04, duration: 0.32 }}
              className="order-1 sm:order-2 flex flex-col items-center gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/12 p-6 sm:min-h-[224px] sm:justify-end shadow-xl shadow-amber-500/10"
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
                  {first.player.score} <span className="text-xs font-sans text-amber-200/80">نقطة</span>
                </p>
              </div>
            </motion.div>
          )}

          {/* 3rd Place */}
          {third ? (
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
                <p className="font-mono text-xs font-bold text-orange-300/90">المركز #{third.rank}</p>
                <p className="font-display text-lg font-bold text-[#F5F2EB] truncate max-w-[180px]">
                  {third.player.name}
                </p>
                <p className="font-mono text-xl font-bold text-slate-200 tabular-nums">
                  {third.player.score} <span className="text-xs font-sans text-slate-400">نقطة</span>
                </p>
              </div>
            </motion.div>
          ) : (
            <div className="hidden sm:block sm:order-3" />
          )}
        </div>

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
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-8 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{isBusy ? 'جاري العودة...' : 'العودة للوبي'}</span>
            </button>
          ) : (
            <p className="text-sm font-medium text-slate-300">
              بانتظار المضيف <span className="font-bold text-amber-300">{hostName}</span> للعودة إلى اللوبي وبدء مباراة جديدة...
            </p>
          )}
        </div>
      </section>

      {/* Remaining Ranked Players (4th+) */}
      {restPlayers.length > 0 && (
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
