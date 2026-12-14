import { useState } from 'react';
import { Check, Copy, Crown, Link2, Play, Users, WifiOff } from 'lucide-react';
import {
  formatConnectedPlayersAr,
  getAllPlayers,
  getConnectedPlayers,
  MIN_PLAYERS_TO_START,
} from '../game/rules';
import type { RoomData } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyScreenProps {
  room: RoomData;
  myPlayerId: string;
  isBusy: boolean;
  error: string | null;
  onStartGame: () => Promise<void>;
}

export function LobbyScreen({
  room,
  myPlayerId,
  isBusy,
  error,
  onStartGame,
}: LobbyScreenProps) {
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const allPlayers = getAllPlayers(room.players);
  const connectedPlayers = getConnectedPlayers(room.players);
  const isHost = room.hostId === myPlayerId;
  const hostName = room.players[room.hostId]?.name ?? 'المضيف';
  const canStart = connectedPlayers.length >= MIN_PLAYERS_TO_START;

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.code}`
      : room.code;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Room Code Showcase */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-medium text-amber-400">
              غرفة الانتظار · شارك الرمز مع أصدقائك
            </p>
            <h1 className="font-display text-2xl font-extrabold text-[#F5F2EB] sm:text-3xl">
              استعدوا للجولة الأولى
            </h1>
            <p className="text-sm text-slate-400">
              بمجرد انضمام الجميع، يضغط المضيف على زر بدء اللعبة لاختيار الراوي الأول عشوائياً.
            </p>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-amber-400/25 bg-[#0B0D14] px-6 py-4 shrink-0">
            <span className="text-xs font-medium text-slate-400">رمز الغرفة</span>
            <span
              dir="ltr"
              data-testid="lobby-room-code"
              className="mt-1 pl-[0.28em] font-mono text-4xl font-bold tracking-[0.28em] text-amber-300 tabular-nums select-all"
            >
              {room.code}
            </span>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyText(room.code, 'code')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:text-amber-300 whitespace-nowrap"
              >
                {copiedType === 'code' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    تم النسخ
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    نسخ الرمز
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => copyText(shareUrl, 'link')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/40 hover:text-amber-300 whitespace-nowrap"
              >
                {copiedType === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    تم نسخ الرابط
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    نسخ رابط الدعوة
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Live Joined Players Grid */}
      <section className="rounded-3xl border border-white/10 bg-[#121623] p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-[#F5F2EB]">
              اللاعبون المنضمون
            </h2>
          </div>
          <span
            data-testid="lobby-player-count"
            data-count={connectedPlayers.length}
            className="text-sm font-medium text-slate-400 tabular-nums"
          >
            {formatConnectedPlayersAr(connectedPlayers.length)}
          </span>
        </div>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {allPlayers.map((player) => {
            const isPlayerHost = player.id === room.hostId;
            const isMe = player.id === myPlayerId;
            return (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#171C2C] px-4 py-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar
                    name={player.name}
                    avatarIndex={player.avatarIndex}
                    dimmed={!player.connected}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`truncate font-semibold ${
                          player.connected ? 'text-[#F5F2EB]' : 'text-slate-500 line-through'
                        }`}
                      >
                        {player.name}
                      </span>
                      {isMe && (
                        <span className="text-xs font-medium text-amber-400 shrink-0">
                          (أنت)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">
                      {!player.connected ? (
                        <span className="inline-flex items-center gap-1 text-rose-400">
                          <WifiOff className="w-3 h-3" aria-hidden="true" />
                          انقطع اتصاله
                        </span>
                      ) : isPlayerHost ? (
                        'مضيف الغرفة'
                      ) : (
                        'جاهز للعب'
                      )}
                    </p>
                  </div>
                </div>
                {isPlayerHost && (
                  <Crown
                    className="w-4 h-4 text-amber-400 shrink-0"
                    aria-label="المضيف"
                  />
                )}
              </li>
            );
          })}
        </ul>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="border-t border-white/8 pt-5">
          {isHost ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-400">
                {canStart
                  ? 'الجميع مستعد! اضغط لبدء الجولة الأولى.'
                  : 'تحتاج إلى انضمام لاعب واحد آخر على الأقل لبدء اللعبة.'}
              </p>
              <button
                type="button"
                disabled={!canStart || isBusy}
                onClick={onStartGame}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-8 py-3 font-display text-base font-extrabold text-[#0B0D14] transition-transform hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current shrink-0" aria-hidden="true" />
                <span>{isBusy ? 'جاري البدء...' : 'ابدأ اللعبة'}</span>
              </button>
            </div>
          ) : (
            <p className="text-center text-sm font-medium text-slate-300 py-1">
              بانتظار المضيف <span className="font-bold text-amber-300">{hostName}</span> لبدء اللعبة...
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
