import { useState } from 'react';
import { Check, Copy, LogOut, Volume2, VolumeX } from 'lucide-react';
import { getGameModeLabel } from '../game/rules';
import type { GameMode } from '../game/types';
import { BrandEmblem } from './BrandEmblem';

interface RoomHeaderProps {
  roomCode: string;
  gameMode: GameMode;
  roundNumber?: number;
  maxRounds?: number;
  isMuted: boolean;
  isConnected: boolean;
  onToggleMute: () => void;
  onLeaveRoom: () => void;
}

export function RoomHeader({
  roomCode,
  gameMode,
  roundNumber,
  maxRounds,
  isMuted,
  isConnected,
  onToggleMute,
  onLeaveRoom,
}: RoomHeaderProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some non-HTTPS contexts
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0B0D14]/92 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandEmblem className="w-8 h-8 shrink-0" />
          <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#F5F2EB] whitespace-nowrap truncate">
            {getGameModeLabel(gameMode)}
          </span>
          {typeof roundNumber === 'number' && roundNumber > 0 && (
            <span className="hidden sm:inline text-xs font-medium text-slate-400 whitespace-nowrap">
              · الجولة <span className="tabular-nums">{roundNumber}</span>
              {typeof maxRounds === 'number' && (
                <>
                  {' '}
                  / <span className="tabular-nums">{maxRounds}</span>
                </>
              )}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isConnected && (
            <span className="text-xs font-medium text-rose-400 whitespace-nowrap">
              جاري إعادة الاتصال...
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={`نسخ رمز الغرفة ${roomCode}`}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-sm font-medium text-amber-300 transition-colors hover:border-amber-400/40 hover:bg-[#1A2034] whitespace-nowrap shrink-0"
          >
            <span className="text-xs text-slate-400 hidden sm:inline">الرمز</span>
            <span dir="ltr" className="font-mono font-bold tracking-widest tabular-nums">
              {roomCode}
            </span>
            {copied ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'تشغيل المؤثرات الصوتية' : 'كتم المؤثرات الصوتية'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#141827] text-slate-300 transition-colors hover:border-white/20 hover:text-white shrink-0"
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            aria-label="مغادرة الغرفة"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#141827] px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-300 transition-colors hover:border-rose-400/40 hover:text-rose-300 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">مغادرة</span>
          </button>
        </div>
      </div>
    </header>
  );
}
