interface BrandEmblemProps {
  className?: string;
}

/**
 * Custom geometric emblem symbolizing Two Lies and a Truth:
 * Three overlapping diamond cards — two shadowed slate facets and one radiant amber-gold truth facet.
 */
export function BrandEmblem({ className = 'w-12 h-12' }: BrandEmblemProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="8"
        y="16"
        width="26"
        height="34"
        rx="6"
        transform="rotate(-12 8 16)"
        fill="#1E2438"
        stroke="#475569"
        strokeWidth="2"
      />
      <rect
        x="30"
        y="12"
        width="26"
        height="34"
        rx="6"
        transform="rotate(12 30 12)"
        fill="#1E2438"
        stroke="#475569"
        strokeWidth="2"
      />
      <rect
        x="19"
        y="11"
        width="26"
        height="38"
        rx="7"
        fill="#131622"
        stroke="#F59E0B"
        strokeWidth="2.5"
      />
      <path
        d="M32 21L35.2 27.6L42 30.5L35.2 33.4L32 40L28.8 33.4L22 30.5L28.8 27.6L32 21Z"
        fill="#FBBF24"
      />
    </svg>
  );
}
