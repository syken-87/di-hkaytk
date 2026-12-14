import { Crown, Mic, Trophy, WifiOff } from 'lucide-react';
import { getSortedLeaderboard } from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface PlayersSidebarProps {
  room: RoomData;
  myPlayerId: string;
}

export function PlayersSidebar({ room, myPlayerId }: PlayersSidebarProps) {
  const entries = getSortedLeaderboard(room.players, room.currentRound?.awardedPlayerIds);
  const storytellerId = room.currentRound?.storytellerId;
  const votes = room.currentRound?.votes ?? {};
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
          const isStoryteller = room.phase !== 'lobby' && player.id === storytellerId;
          const hasVoted =
            room.phase === 'voting' &&
            player.id !== storytellerId &&
            typeof votes[player.id] === 'number';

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
                    ) : hasVoted ? (
                      <span className="text-emerald-400">تم التصويت</span>
                    ) : room.phase === 'voting' ? (
                      <span>يفكر...</span>
                    ) : (
                      <span>{isHost ? 'المضيف' : 'جاهز'}</span>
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
