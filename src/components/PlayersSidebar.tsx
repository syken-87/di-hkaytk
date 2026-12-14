import { Crown, Mic, Trophy, WifiOff } from 'lucide-react';
import { getSortedLeaderboard } from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayersSidebarProps {
  room: RoomData;
  myPlayerId: string;
}

export function PlayersSidebar({ room, myPlayerId }: PlayersSidebarProps) {
  const entries = getSortedLeaderboard(
    room.players,
    room.currentRound?.awardedPlayerIds,
    room.currentRound
  );
  const storytellerId = room.currentRound?.storytellerId;
  const twoLiesVotes = room.currentRound?.votes ?? {};
  const imposterAnswers = room.currentRound?.answers ?? {};
  const imposterVotes = room.currentRound?.imposterVotes ?? {};
  const connectedCount = entries.filter((e) => e.player.connected).length;

  return (
    <aside
      aria-label="قائمة اللاعبين والنقاط"
      className="rounded-2xl border border-white/8 bg-[#121623] p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-[#F5F2EB]">
            اللاعبون والنقاط
          </h2>
        </div>
        <span className="text-xs font-medium text-slate-400 tabular-nums">
          {connectedCount} متصل
        </span>
      </div>

      <ul className="divide-y divide-white/6">
        {entries.map(({ player, rank }) => {
          const isMe = player.id === myPlayerId;
          const isHost = player.id === room.hostId;
          const isStoryteller =
            (room.phase === 'submission' || room.phase === 'voting') &&
            player.id === storytellerId;
          const hasVotedTwoLies =
            room.phase === 'voting' &&
            player.id !== storytellerId &&
            typeof twoLiesVotes[player.id] === 'number';
          const hasAnsweredImposter =
            room.phase === 'answering' &&
            typeof imposterAnswers[player.id] === 'string' &&
            imposterAnswers[player.id].trim().length > 0;
          const hasVotedImposter =
            room.phase === 'imposter_voting' &&
            typeof imposterVotes[player.id] === 'string' &&
            imposterVotes[player.id].length > 0;

          return (
            <li
              key={player.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-5 text-center font-mono text-xs font-bold text-slate-500 tabular-nums shrink-0">
                  {rank}
                </span>
                <PlayerAvatar
                  name={player.name}
                  avatarIndex={player.avatarIndex}
                  size="sm"
                  dimmed={!player.connected}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`truncate text-sm font-semibold ${
                        player.connected ? 'text-[#F5F2EB]' : 'text-slate-500 line-through'
                      }`}
                    >
                      {player.name}
                    </span>
                    {isMe && (
                      <span className="text-xs text-amber-400 shrink-0">(أنت)</span>
                    )}
                    {isHost && (
                      <Crown
                        className="w-3.5 h-3.5 text-amber-400 shrink-0"
                        aria-label="مضيف الغرفة"
                      />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    {!player.connected ? (
                      <span className="inline-flex items-center gap-1 text-rose-400/90">
                        <WifiOff className="w-3 h-3" aria-hidden="true" />
                        غير متصل
                      </span>
                    ) : isStoryteller ? (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Mic className="w-3 h-3" aria-hidden="true" />
                        الراوي الحالي
                      </span>
                    ) : hasAnsweredImposter ? (
                      <span className="text-emerald-400">أرسل إجابته</span>
                    ) : room.phase === 'answering' ? (
                      <span>يكتب الآن...</span>
                    ) : hasVotedTwoLies || hasVotedImposter ? (
                      <span className="text-emerald-400">تم التصويت</span>
                    ) : room.phase === 'voting' || room.phase === 'imposter_voting' ? (
                      <span>يفكر...</span>
                    ) : (
                      <span>{isHost ? 'الليدر' : 'جاهز'}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-left shrink-0">
                <span className="font-mono text-base font-bold text-[#F5F2EB] tabular-nums">
                  {player.score}
                </span>
                <span className="mr-1 text-xs text-slate-500">نقطة</span>
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
