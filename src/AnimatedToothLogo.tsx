import React, { useId } from 'react';
import { cn } from './utils';

export interface AnimatedToothLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showGlow?: boolean;
}

/**
 * Frameless 3D sculpted & embossed MinaDental tooth emblem.
 * No square box or frame around the logo — floating sculptural depth with
 * volumetric enamel shading, 3D extrusion bevel, living specular sweep, and soft cast shadow.
 */
export function AnimatedToothLogo({
  className = '',
  size = 'md',
  showGlow = true,
}: AnimatedToothLogoProps) {
  const uid = useId().replace(/:/g, '');
  const sizeClasses = {
    sm: 'w-8 h-8',
    md: 'w-11 h-11',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24',
  }[size];

  const extrudeId = `mina-extrude-${uid}`;
  const bodyId = `mina-body-${uid}`;
  const innerBevelId = `mina-bevel-${uid}`;
  const sheenId = `mina-sheen-${uid}`;
  const rimId = `mina-rim-${uid}`;
  const gemId = `mina-gem-${uid}`;
  const shadowId = `mina-shadow-${uid}`;

  return (
    <div
      data-testid="brand-3d-logo"
      data-frameless-logo="true"
      className={cn(
        'relative inline-flex items-center justify-center select-none group shrink-0 bg-transparent border-0 shadow-none [perspective:520px]',
        sizeClasses,
        className
      )}
    >
      {showGlow && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-[68%] h-[18%] rounded-full bg-violet-900/30 dark:bg-violet-400/25 blur-[4px] transition-transform duration-300 group-hover:scale-110"
        />
      )}

      <svg
        viewBox="0 0 128 128"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="لوگوی سه‌بعدی مینادنتال"
        className="w-full h-full overflow-visible logo-3d-float transition-transform duration-300 ease-out group-hover:scale-105 group-hover:-rotate-y-6"
      >
        <defs>
          {/* Deep 3D extruded back/side wall */}
          <linearGradient id={extrudeId} x1="15%" y1="10%" x2="90%" y2="95%">
            <stop offset="0%" stopColor="#6d28d9" />
            <stop offset="55%" stopColor="#4c1d95" />
            <stop offset="100%" stopColor="#0f766e" />
          </linearGradient>

          {/* Main sculptural 3D pearlescent enamel surface */}
          <radialGradient id={bodyId} cx="32%" cy="24%" r="78%" fx="26%" fy="20%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="28%" stopColor="#f5f3ff" />
            <stop offset="62%" stopColor="#ddd6fe" />
            <stop offset="86%" stopColor="#a78bfa" />
            <stop offset="100%" stopColor="#5eead4" />
          </radialGradient>

          {/* Raised inner occlusal relief bevel */}
          <linearGradient id={innerBevelId} x1="18%" y1="12%" x2="85%" y2="88%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#ede9fe" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.25" />
          </linearGradient>

          {/* Moving specular light sweep */}
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.88" />
            <stop offset="62%" stopColor="#ccfbf1" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Embossed metallic rim highlight */}
          <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#c4b5fd" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.9" />
          </linearGradient>

          {/* 3D prism diamond glint */}
          <linearGradient id={gemId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="55%" stopColor="#fde047" />
            <stop offset="100%" stopColor="#f59e0b" />
          </linearGradient>

          {/* Soft 3D elevation drop shadow */}
          <filter id={shadowId} x="-25%" y="-20%" width="150%" height="150%">
            <feDropShadow dx="2" dy="6" stdDeviation="4" floodColor="#4c1d95" floodOpacity="0.28" />
          </filter>
        </defs>

        <g filter={`url(#${shadowId})`}>
          {/* 1. Extruded 3D thickness layer (offset down-right for true embossed relief) */}
          <path
            d="M44 24c-14 0-24 11.5-24 27.5 0 18 8 32 13 50.5 2.8 10.5 6.8 16.5 13 16.5 6 0 9-5.8 11.4-14.5l4.2-15.5c1.5-5.2 4.8-8.5 9.4-8.5s7.9 3.3 9.4 8.5l4.2 15.5c2.4 8.7 5.4 14.5 11.4 14.5 6.2 0 10.2-6 13-16.5 5-18.5 13-32.5 13-50.5 0-16-10-27.5-24-27.5-10.5 0-19 5-27 10.2C63 29 54.5 24 44 24z"
            transform="translate(3.5, 4.5)"
            fill={`url(#${extrudeId})`}
            opacity="0.92"
          />

          {/* 2. Primary sculpted 3D enamel tooth */}
          <path
            d="M40 20c-14 0-24 11.5-24 27.5 0 18 8 32 13 50.5 2.8 10.5 6.8 16.5 13 16.5 6 0 9-5.8 11.4-14.5l4.2-15.5c1.5-5.2 4.8-8.5 9.4-8.5s7.9 3.3 9.4 8.5l4.2 15.5c2.4 8.7 5.4 14.5 11.4 14.5 6.2 0 10.2-6 13-16.5 5-18.5 13-32.5 13-50.5 0-16-10-27.5-24-27.5-10.5 0-19 5-27 10.2C59 25 50.5 20 40 20z"
            fill={`url(#${bodyId})`}
            stroke={`url(#${rimId})`}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />

          {/* 3. Embossed inner crown pillow contour */}
          <path
            d="M41.5 26.5c-10 0-17.5 8.5-17.5 20.5 0 12.5 4.8 22.8 8.8 36.2 3.2-12.5 11-23.5 31.2-26.2 17-2.2 26.5 4.5 31.5 14 2.8-8.2 4.5-16.2 4.5-24 0-12-7.5-20.5-17.5-20.5-8.2 0-15 4-20.5 8.2-5.5-4.2-12.3-8.2-20.5-8.2z"
            fill={`url(#${innerBevelId})`}
            opacity="0.72"
          />

          {/* 4. Living 3D occlusal smile / cusp highlight & glossy enamel reflection */}
          <path
            d="M31 44c2.2-8.2 8.2-12.5 14.8-12.2 5.2.3 9.6 3.5 14.2 7.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.8"
            strokeLinecap="round"
            opacity="0.92"
            className="logo-3d-sheen"
          />
          <path
            d="M48 56c5.8 4.8 14.2 7.2 24.5 4.5 5.4-1.4 9.8-4.4 13-8.5"
            fill="none"
            stroke="#7c3aed"
            strokeOpacity="0.32"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <ellipse
            cx="37"
            cy="37"
            rx="7.5"
            ry="3.6"
            transform="rotate(-28 37 37)"
            fill="#ffffff"
            opacity="0.88"
          />
          {/* Root specular rim accents */}
          <path
            d="M36 86c1.5 6.8 3.8 14.5 6.5 18.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.1"
            strokeLinecap="round"
            opacity="0.68"
          />
          <path
            d="M91 84c-1.4 6.5-3.4 13.5-5.6 17.8"
            fill="none"
            stroke="#5eead4"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />

          {/* 5. Floating 3D four-point diamond dental spark on upper-right cusp */}
          <g transform="translate(88 26)">
            <path
              d="M0 -10 C1.6 -2.6, 2.6 -1.6, 10 0 C2.6 1.6, 1.6 2.6, 0 10 C-1.6 2.6, -2.6 1.6, -10 0 C-2.6 -1.6, -1.6 -2.6, 0 -10 Z"
              fill={`url(#${gemId})`}
              stroke="#ffffff"
              strokeWidth="1.1"
            />
          </g>
        </g>
      </svg>
    </div>
  );
}
