interface LogoProps {
  compact?: boolean;
}

export function YellowBridgethLogo({ compact = false }: LogoProps) {
  return (
    <div className="inline-flex flex-col items-start select-none">
      <svg
        viewBox="0 0 420 150"
        className={compact ? 'w-52 h-auto' : 'w-80 md:w-96 h-auto'}
        role="img"
        aria-label="Yellow Bridgeth"
      >
        {/* Luanda Skyline & Palm Silhouette behind title */}
        <g fill="#17191F" opacity="0.92">
          <rect x="148" y="22" width="16" height="44" rx="1" />
          <rect x="167" y="12" width="22" height="54" rx="1" />
          <polygon points="167,12 189,4 189,12" />
          <rect x="193" y="26" width="14" height="40" rx="1" />
          <rect x="210" y="18" width="18" height="48" rx="1" />
          <rect x="232" y="30" width="14" height="36" rx="1" />
          {/* Palm tree silhouette */}
          <path d="M266 64 Q270 38 274 20 L278 21 Q274 40 271 64 Z" />
          <path d="M276 21 Q260 12 248 22 Q262 20 274 24 Z" />
          <path d="M277 20 Q294 10 304 22 Q290 19 277 23 Z" />
          <path d="M276 19 Q280 5 294 7 Q284 13 277 21 Z" />
        </g>

        {/* Bold Tilted "Yellow" */}
        <g transform="rotate(-4 120 55)">
          <text
            x="22"
            y="64"
            fontFamily="Outfit, sans-serif"
            fontWeight="900"
            fontSize="56"
            letterSpacing="-1.5"
            fill="#F4C430"
            stroke="#17191F"
            strokeWidth="8"
            paintOrder="stroke fill"
          >
            Yellow
          </text>
        </g>

        {/* Bold Tilted "Bridgeth" */}
        <g transform="rotate(-3.5 200 105)">
          <text
            x="46"
            y="110"
            fontFamily="Outfit, sans-serif"
            fontWeight="900"
            fontSize="54"
            letterSpacing="-1.2"
            fill="#E8E5DC"
            stroke="#17191F"
            strokeWidth="8"
            paintOrder="stroke fill"
          >
            Bridgeth
          </text>
        </g>

        {/* Angolan red/yellow brush accent */}
        <path
          d="M36 122 Q155 112 292 121 L276 128 Q152 120 42 128 Z"
          fill="#C93A2B"
        />
        <path
          d="M96 132 Q185 127 268 132"
          stroke="#F4C430"
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </div>
  );
}
