import { Check, X } from 'lucide-react';
import { LIARS_CARD_META } from '../game/liarsTableRules';
import type { LiarsCard, LiarsCardRank } from '../game/types';

interface LiarsPlayingCardProps {
  card?: LiarsCard;
  faceDown?: boolean;
  selected?: boolean;
  disabled?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  revealStatus?: 'valid' | 'lie' | null;
  isTargetHighlight?: boolean;
  onClick?: () => void;
  testId?: string;
}

const RANK_ACCENTS: Record<
  LiarsCardRank,
  {
    border: string;
    bg: string;
    corner: string;
    badgeBg: string;
  }
> = {
  A: {
    border: 'border-slate-300',
    bg: 'bg-gradient-to-b from-[#FFFEFA] via-[#F7F3E8] to-[#EDE6D6]',
    corner: 'text-slate-900',
    badgeBg: 'bg-slate-900/8 text-slate-900',
  },
  K: {
    border: 'border-amber-400/80',
    bg: 'bg-gradient-to-b from-[#FFFDF4] via-[#FBF1D6] to-[#F3E2B5]',
    corner: 'text-amber-800',
    badgeBg: 'bg-amber-600/12 text-amber-900',
  },
  Q: {
    border: 'border-rose-300',
    bg: 'bg-gradient-to-b from-[#FFFCFD] via-[#FDECEF] to-[#F9DCE2]',
    corner: 'text-rose-800',
    badgeBg: 'bg-rose-600/10 text-rose-800',
  },
  JOKER: {
    border: 'border-emerald-400',
    bg: 'bg-gradient-to-b from-[#F2FFF9] via-[#D6F7E8] to-[#B7EBD3]',
    corner: 'text-emerald-900',
    badgeBg: 'bg-emerald-700/15 text-emerald-900',
  },
};

export function LiarsPlayingCard({
  card,
  faceDown = false,
  selected = false,
  disabled = false,
  size = 'md',
  revealStatus = null,
  isTargetHighlight = false,
  onClick,
  testId,
}: LiarsPlayingCardProps) {
  const sizeClass =
    size === 'xs'
      ? 'w-7 h-10 rounded-md'
      : size === 'sm'
        ? 'w-12 h-16 rounded-lg'
        : size === 'lg'
          ? 'w-24 h-36 sm:w-28 sm:h-40 rounded-2xl'
          : 'w-20 h-28 sm:w-24 sm:h-36 rounded-2xl';

  if (faceDown || !card) {
    return (
      <div
        aria-hidden="true"
        className={`${sizeClass} relative shrink-0 overflow-hidden border border-amber-300/50 bg-gradient-to-br from-[#1B4332] via-[#0F2A20] to-[#081711] shadow-md shadow-black/50`}
      >
        <div className="absolute inset-1 rounded-[inherit] border border-amber-400/35 bg-[radial-gradient(circle_at_center,rgba(245,185,66,0.16),transparent_70%)] flex items-center justify-center">
          <span className="text-amber-300/75 text-xs sm:text-sm font-black select-none">
            {size === 'xs' ? '◆' : '✦'}
          </span>
        </div>
      </div>
    );
  }

  const meta = LIARS_CARD_META[card.rank];
  const accent = RANK_ACCENTS[card.rank];
  const isJoker = card.rank === 'JOKER';

  const revealRing =
    revealStatus === 'valid'
      ? 'ring-4 ring-emerald-400 shadow-lg shadow-emerald-500/35'
      : revealStatus === 'lie'
        ? 'ring-4 ring-rose-500 shadow-lg shadow-rose-600/45'
        : selected
          ? 'ring-4 ring-amber-400 shadow-xl shadow-amber-400/30 -translate-y-4 sm:-translate-y-5'
          : isTargetHighlight
            ? 'ring-2 ring-amber-400/70 shadow-lg shadow-amber-400/20'
            : 'shadow-lg shadow-black/45';

  const interactiveClass = onClick
    ? disabled
      ? 'cursor-not-allowed opacity-70'
      : 'cursor-pointer hover:-translate-y-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 active:scale-95'
    : '';

  const content = (
    <>
      {/* Subtle ornate inner frame */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-1.5 rounded-xl border ${
          isJoker ? 'border-emerald-600/30' : 'border-black/10'
        }`}
      />

      {/* Top-right corner index */}
      <div className={`absolute top-1.5 right-2 flex flex-col items-center leading-none ${accent.corner}`}>
        <span className="font-mono text-xs sm:text-sm font-black">{meta.code}</span>
        <span className="text-[10px] sm:text-xs leading-none">{meta.symbol}</span>
      </div>

      {/* Center emblem */}
      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-1 pt-2">
        <span className={size === 'lg' ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'}>
          {meta.symbol}
        </span>
        <span
          className={`rounded-md px-1.5 py-0.5 font-display text-[11px] sm:text-xs font-black ${accent.badgeBg}`}
        >
          {isJoker ? 'جوكر ★' : meta.nameAr}
        </span>
      </div>

      {/* Bottom-left corner index (mirrored) */}
      <div
        aria-hidden="true"
        className={`absolute bottom-1.5 left-2 flex flex-col items-center leading-none rotate-180 ${accent.corner}`}
      >
        <span className="font-mono text-xs sm:text-sm font-black">{meta.code}</span>
      </div>

      {/* Selected check badge */}
      {selected && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -left-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-[#0B0D14] shadow-md"
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      )}

      {/* Reveal verdict badge */}
      {revealStatus && (
        <span
          aria-hidden="true"
          className={`absolute -top-2.5 -left-2.5 flex h-7 w-7 items-center justify-center rounded-full text-white shadow-lg ${
            revealStatus === 'valid' ? 'bg-emerald-500' : 'bg-rose-600'
          }`}
        >
          {revealStatus === 'valid' ? (
            <Check className="w-4 h-4 stroke-[3]" />
          ) : (
            <X className="w-4 h-4 stroke-[3]" />
          )}
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        data-testid={testId}
        aria-pressed={selected}
        aria-label={isJoker ? 'بطاقة الجوكر (تُحسب أي ورقة)' : `بطاقة ${meta.nameAr}`}
        disabled={disabled}
        onClick={onClick}
        className={`${sizeClass} relative flex shrink-0 flex-col border-2 ${accent.border} ${accent.bg} ${revealRing} ${interactiveClass} transition-transform duration-150 ease-out select-none`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      data-testid={testId}
      className={`${sizeClass} relative flex shrink-0 flex-col border-2 ${accent.border} ${accent.bg} ${revealRing} select-none`}
    >
      {content}
    </div>
  );
}
