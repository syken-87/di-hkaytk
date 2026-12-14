const AVATAR_STYLES = [
  'bg-amber-500/20 text-amber-300 border-amber-400/35',
  'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  'bg-sky-500/20 text-sky-300 border-sky-400/35',
  'bg-rose-500/20 text-rose-300 border-rose-400/35',
  'bg-orange-500/20 text-orange-300 border-orange-400/35',
  'bg-teal-500/20 text-teal-300 border-teal-400/35',
  'bg-indigo-500/20 text-indigo-300 border-indigo-400/35',
  'bg-yellow-500/20 text-yellow-200 border-yellow-400/35',
];

interface PlayerAvatarProps {
  name: string;
  avatarIndex?: number;
  size?: 'sm' | 'md' | 'lg';
  dimmed?: boolean;
}

export function PlayerAvatar({
  name,
  avatarIndex = 0,
  size = 'md',
  dimmed = false,
}: PlayerAvatarProps) {
  const initial = (name.trim().charAt(0) || '؟').toUpperCase();
  const palette = AVATAR_STYLES[Math.abs(avatarIndex) % AVATAR_STYLES.length];
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-12 h-12 text-lg'
        : 'w-10 h-10 text-sm';

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border font-display font-bold select-none ${sizeClass} ${palette} ${
        dimmed ? 'opacity-45 grayscale' : ''
      }`}
    >
      {initial}
    </span>
  );
}
