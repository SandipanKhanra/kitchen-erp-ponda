import React, { useId } from 'react';

interface AppLogoProps {
  className?: string;
  /**
   * 'badge': Complete rounded-square saffron-amber kitchen emblem matching the PWA icon.
   * 'mark': Foreground covered cooking pot & steam mark for gradient icon containers.
   */
  variant?: 'badge' | 'mark';
}

export const AppLogo: React.FC<AppLogoProps> = ({
  className = 'w-8 h-8',
  variant = 'badge',
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `logoBg_${uid}`;
  const glowId = `logoGlow_${uid}`;
  const steamId = `logoSteam_${uid}`;
  const potId = `logoPot_${uid}`;

  const renderArtwork = (steamRef: string, potRef: string) => (
    <>
      <path
        d="M204 172 C190 152 218 130 202 106"
        fill="none"
        stroke="#ffffff"
        strokeWidth="16"
        strokeLinecap="round"
        opacity="0.92"
      />
      <path
        d="M256 166 C240 140 274 114 254 84"
        fill="none"
        stroke={`url(#${steamRef})`}
        strokeWidth="18"
        strokeLinecap="round"
      />
      <path
        d="M308 172 C294 152 322 130 306 106"
        fill="none"
        stroke="#ffffff"
        strokeWidth="16"
        strokeLinecap="round"
        opacity="0.92"
      />
      <rect x="230" y="186" width="52" height="18" rx="9" fill={`url(#${steamRef})`} />
      <path d="M136 238 C142 208 188 198 256 198 C324 198 370 208 376 238 Z" fill="#ffffff" />
      <path
        d="M104 286 C104 273 114 265 126 265 H144 V307 H126 C114 307 104 299 104 286 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="14"
        strokeLinejoin="round"
      />
      <path
        d="M408 286 C408 273 398 265 386 265 H368 V307 H386 C398 307 408 299 408 286 Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="14"
        strokeLinejoin="round"
      />
      <path
        d="M138 252 H374 V334 C374 382 336 412 256 412 C176 412 138 382 138 334 Z"
        fill={`url(#${potRef})`}
      />
      <path
        d="M168 284 V332 C168 354 182 372 204 382"
        fill="none"
        stroke="#fed7aa"
        strokeWidth="12"
        strokeLinecap="round"
        opacity="0.7"
      />
    </>
  );

  if (variant === 'mark') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="86 68 340 364"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={steamId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
          <linearGradient id={potId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ffedd5" />
          </linearGradient>
        </defs>
        {renderArtwork(steamId, potId)}
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      aria-label="Ponda Kitchen ERP Logo"
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffb020" />
          <stop offset="52%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#c2410c" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="22%" r="62%">
          <stop offset="0%" stopColor="#fef08a" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={steamId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="100%" stopColor="#fde047" />
        </linearGradient>
        <linearGradient id={potId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ffedd5" />
        </linearGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="116" fill={`url(#${bgId})`} />
      <rect x="16" y="16" width="480" height="480" rx="116" fill={`url(#${glowId})`} />
      <rect
        x="18"
        y="18"
        width="476"
        height="476"
        rx="114"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="4"
      />
      <circle cx="256" cy="256" r="172" fill="#ffffff" fillOpacity="0.08" />
      {renderArtwork(steamId, potId)}
    </svg>
  );
};
