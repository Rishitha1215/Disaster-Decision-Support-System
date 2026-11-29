interface DssapLogoProps {
  variant?: 'light' | 'dark';
  showSubtitle?: boolean;
  compact?: boolean;
}

/**
 * Institutional DSSAP emblem combining a protective resilience shield,
 * coastal Andhra Pradesh contour arc, and meridian grid mark.
 */
export function DssapLogo({
  variant = 'dark',
  showSubtitle = false,
  compact = false,
}: DssapLogoProps) {
  const isLight = variant === 'light';
  const shieldFill = isLight ? '#F7F7F2' : '#173D35';
  const innerStroke = isLight ? '#173D35' : '#F7F7F2';
  const accentStroke = '#31877D';

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <svg
        width={compact ? 28 : 34}
        height={compact ? 28 : 34}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M18 2.5L31 7.2V17.4C31 24.8 25.4 30.8 18 33.5C10.6 30.8 5 24.8 5 17.4V7.2L18 2.5Z"
          fill={shieldFill}
          stroke={isLight ? '#D9DFD8' : '#173D35'}
          strokeWidth="1.2"
        />
        {/* Geographical coastline arc + coordinate meridians */}
        <path
          d="M11 23.5C14.8 21.8 16.5 18.2 19.6 15.2C21.6 13.3 23.8 11.8 26 11"
          stroke={accentStroke}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M10.5 15H25.5M18 8.5V27"
          stroke={innerStroke}
          strokeOpacity="0.32"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle cx="19.6" cy="15.2" r="2.1" fill={innerStroke} />
        <circle cx="13.5" cy="21.9" r="1.5" fill={accentStroke} />
      </svg>

      <div className="min-w-0">
        <span
          className={`font-display block font-bold tracking-tight whitespace-nowrap ${
            compact ? 'text-base' : 'text-lg'
          } ${isLight ? 'text-[#F7F7F2]' : 'text-[#173D35]'}`}
        >
          DSSAP
        </span>
        {showSubtitle && (
          <span
            className={`block truncate text-[11px] leading-tight ${
              isLight ? 'text-[#C6D4CF]' : 'text-[#64716D]'
            }`}
          >
            Disaster Decision Support System
          </span>
        )}
      </div>
    </div>
  );
}
