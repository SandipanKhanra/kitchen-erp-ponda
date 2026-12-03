import React, { useId } from 'react';

interface AppLogoProps {
  className?: string;
  /**
   * 'badge': Complete rounded-square saffron-amber emblem matching the PWA icon.
   * 'mark': Foreground white & gold Tilak + Prasadam vessel mark for gradient icon containers.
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
  const leafId = `logoLeaf_${uid}`;
  const bowlId = `logoBowl_${uid}`;

  if (variant === 'mark') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="88 76 336 376"
        className={className}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={leafId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
          <linearGradient id={bowlId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ffedd5" />
          </linearGradient>
        </defs>
        <path
          d="M188 98 C198 98 206 105 208 118 L215 170 C219 198 235 213 256 218 C277 213 293 198 297 170 L304 118 C306 105 314 98 324 98 C332 98 336 105 334 118 L323 180 C317 215 294 235 270 242 C264 252 256 266 256 266 C256 266 248 252 242 242 C218 235 195 215 189 180 L178 118 C176 105 180 98 188 98 Z"
          fill="#ffffff"
        />
        <path
          d="M256 108 C272 134 275 168 256 196 C237 168 240 134 256 108 Z"
          fill={`url(#${leafId})`}
        />
        <rect x="128" y="280" width="256" height="22" rx="11" fill="#ffffff" />
        <path
          d="M142 312 H370 C366 370 320 404 256 404 C192 404 146 370 142 312 Z"
          fill={`url(#${bowlId})`}
        />
        <path
          d="M168 328 C172 352 184 372 204 384"
          fill="none"
          stroke="#fed7aa"
          strokeWidth="10"
          strokeLinecap="round"
          opacity="0.65"
        />
        <path
          d="M204 412 H308 C302 426 284 432 256 432 C228 432 210 426 204 412 Z"
          fill="#ffedd5"
        />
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
        <linearGradient id={leafId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="100%" stopColor="#fde047" />
        </linearGradient>
        <linearGradient id={bowlId} x1="0%" y1="0%" x2="0%" y2="100%">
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
      <circle cx="256" cy="256" r="168" fill="#ffffff" fillOpacity="0.08" />
      <path
        d="M188 98 C198 98 206 105 208 118 L215 170 C219 198 235 213 256 218 C277 213 293 198 297 170 L304 118 C306 105 314 98 324 98 C332 98 336 105 334 118 L323 180 C317 215 294 235 270 242 C264 252 256 266 256 266 C256 266 248 252 242 242 C218 235 195 215 189 180 L178 118 C176 105 180 98 188 98 Z"
        fill="#ffffff"
      />
      <path
        d="M256 108 C272 134 275 168 256 196 C237 168 240 134 256 108 Z"
        fill={`url(#${leafId})`}
      />
      <rect x="128" y="280" width="256" height="22" rx="11" fill="#ffffff" />
      <path
        d="M142 312 H370 C366 370 320 404 256 404 C192 404 146 370 142 312 Z"
        fill={`url(#${bowlId})`}
      />
      <path
        d="M168 328 C172 352 184 372 204 384"
        fill="none"
        stroke="#fed7aa"
        strokeWidth="10"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M204 412 H308 C302 426 284 432 256 432 C228 432 210 426 204 412 Z"
        fill="#ffedd5"
      />
    </svg>
  );
};
