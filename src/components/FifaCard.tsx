import {
  computeCardOvr,
  getCardTier,
  type BattleWeapon,
  type MemeCard,
} from '../game/cardBattleData';

interface FifaCardProps {
  card: MemeCard;
  equippedWeapon?: BattleWeapon | null;
  showPrice?: boolean;
  selected?: boolean;
  dimmed?: boolean;
  compact?: boolean;
  badgeText?: string;
}

const TIER_STYLES = {
  gold: {
    outer:
      'bg-gradient-to-b from-[#FDE68A] via-[#D97706] to-[#78350F] shadow-lg shadow-amber-500/15',
    inner: 'bg-gradient-to-b from-[#2A1F0A] via-[#1B1408] to-[#120D05]',
    ovr: 'text-[#FDE68A]',
    wilaya: 'text-amber-300/90 border-amber-400/35 bg-amber-400/10',
    ring: 'border-amber-400/45 bg-amber-400/10',
    divider: 'border-amber-400/20',
    statLabel: 'text-amber-200/70',
  },
  silver: {
    outer:
      'bg-gradient-to-b from-[#E2E8F0] via-[#94A3B8] to-[#334155] shadow-lg shadow-slate-500/10',
    inner: 'bg-gradient-to-b from-[#1E2636] via-[#151B28] to-[#0E121C]',
    ovr: 'text-slate-100',
    wilaya: 'text-slate-200 border-slate-300/30 bg-slate-300/10',
    ring: 'border-slate-300/35 bg-slate-300/10',
    divider: 'border-slate-400/20',
    statLabel: 'text-slate-400',
  },
  bronze: {
    outer:
      'bg-gradient-to-b from-[#FDBA74] via-[#B45309] to-[#451A03] shadow-lg shadow-orange-900/20',
    inner: 'bg-gradient-to-b from-[#26160D] via-[#1B100A] to-[#120A06]',
    ovr: 'text-orange-200',
    wilaya: 'text-orange-200/90 border-orange-400/30 bg-orange-400/10',
    ring: 'border-orange-400/35 bg-orange-400/10',
    divider: 'border-orange-400/20',
    statLabel: 'text-orange-200/65',
  },
};

export function FifaCard({
  card,
  equippedWeapon = null,
  showPrice = true,
  selected = false,
  dimmed = false,
  compact = false,
  badgeText,
}: FifaCardProps) {
  const ovr = computeCardOvr(card);
  const tier = getCardTier(ovr);
  const styles = TIER_STYLES[tier];

  return (
    <div
      className={`relative p-[2px] rounded-t-2xl rounded-b-[2rem] transition-transform ${styles.outer} ${
        selected ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-[#0B0D14]' : ''
      } ${dimmed ? 'opacity-45 grayscale-[45%]' : ''}`}
    >
      <div
        className={`relative flex flex-col justify-between rounded-t-[14px] rounded-b-[30px] ${styles.inner} ${
          compact ? 'p-3 gap-2' : 'p-3.5 gap-2.5'
        }`}
      >
        {/* Top Row: OVR + Wilaya on Left, Price or Weapon on Right */}
        <div className="flex items-start justify-between gap-2">
          {/* Right side in RTL: Equipped Weapon or Price */}
          <div className="flex flex-col items-start gap-1 min-w-0">
            {showPrice && (
              <span className="font-mono text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
                {card.price} دج
              </span>
            )}
            {equippedWeapon && (
              <span
                title={equippedWeapon.name}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300 whitespace-nowrap"
              >
                <span aria-hidden="true">{equippedWeapon.emoji}</span>
                <span>+{equippedWeapon.bonus}</span>
              </span>
            )}
            {badgeText && (
              <span className="text-[11px] font-bold text-amber-200 whitespace-nowrap">
                {badgeText}
              </span>
            )}
          </div>

          {/* Top-Left in RTL (end): Large OVR + Wilaya */}
          <div className="flex flex-col items-center leading-none shrink-0">
            <span
              className={`font-mono font-black tracking-tight tabular-nums ${styles.ovr} ${
                compact ? 'text-2xl' : 'text-3xl'
              }`}
            >
              {ovr}
            </span>
            <span
              className={`mt-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${styles.wilaya}`}
            >
              {card.wilaya}
            </span>
          </div>
        </div>

        {/* Center Medallion Avatar + Name */}
        <div className="flex flex-col items-center text-center gap-1.5 py-0.5">
          <div
            className={`flex items-center justify-center rounded-full border ${styles.ring} ${
              compact ? 'h-12 w-12 text-2xl' : 'h-14 w-14 text-3xl'
            }`}
            aria-hidden="true"
          >
            {card.emoji}
          </div>
          <h3
            className={`font-display font-extrabold text-[#F5F2EB] leading-tight line-clamp-1 ${
              compact ? 'text-sm' : 'text-base'
            }`}
          >
            {card.name}
          </h3>
        </div>

        {/* Bottom 3 Mini-Stats: قوة | برد ❄️ | سخانة ☀️ */}
        <div
          className={`grid grid-cols-3 border-t pt-2 text-center ${styles.divider}`}
        >
          <div className="space-y-0.5">
            <div className={`text-[10px] font-semibold ${styles.statLabel}`}>قوة</div>
            <div className="font-mono text-xs sm:text-sm font-extrabold text-[#F5F2EB] tabular-nums">
              {card.power}
            </div>
          </div>
          <div className={`space-y-0.5 border-x ${styles.divider}`}>
            <div className={`text-[10px] font-semibold ${styles.statLabel}`}>برد ❄️</div>
            <div className="font-mono text-xs sm:text-sm font-extrabold text-sky-200 tabular-nums">
              {card.cold}
            </div>
          </div>
          <div className="space-y-0.5">
            <div className={`text-[10px] font-semibold ${styles.statLabel}`}>سخانة ☀️</div>
            <div className="font-mono text-xs sm:text-sm font-extrabold text-amber-200 tabular-nums">
              {card.heat}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FifaCardBackProps {
  playerName: string;
  locked: boolean;
  teamLabel?: string;
  teamColor?: 'red' | 'blue';
}

export function FifaCardBack({ playerName, locked, teamLabel, teamColor }: FifaCardBackProps) {
  return (
    <div
      className={`p-[2px] rounded-t-2xl rounded-b-[2rem] ${
        locked
          ? 'bg-gradient-to-b from-emerald-400/70 via-emerald-600/50 to-emerald-950'
          : 'bg-gradient-to-b from-white/15 via-white/8 to-white/5'
      }`}
    >
      <div className="flex min-h-[210px] flex-col items-center justify-center gap-3 rounded-t-[14px] rounded-b-[30px] bg-[#121623] p-5 text-center">
        {teamLabel && (
          <span
            className={`text-xs font-bold ${
              teamColor === 'red' ? 'text-rose-400' : 'text-sky-400'
            }`}
          >
            {teamLabel}
          </span>
        )}
        <div
          className={`flex h-14 w-14 items-center justify-center rounded-full border text-2xl ${
            locked
              ? 'border-emerald-400/45 bg-emerald-500/15'
              : 'border-white/10 bg-white/5'
          }`}
          aria-hidden="true"
        >
          {locked ? '✅' : '🛡️'}
        </div>
        <div className="space-y-1">
          <p className="font-display text-base font-extrabold text-[#F5F2EB]">{playerName}</p>
          <p className={`text-xs font-bold ${locked ? 'text-emerald-300' : 'text-slate-400'}`}>
            {locked ? 'جاهز ✅' : 'يختار بطاقته...'}
          </p>
        </div>
      </div>
    </div>
  );
}
