import React, { useId } from 'react';

/**
 * KampusKash Official Mascot Icon (<KashLogoIcon />)
 * Pure transparent SVG vector recreation of the KampusKash mascot:
 * - Pure white (#FFFFFF) smooth rounded silhouette with gentle wave base
 * - True transparent 4-point sparkle cutout on the top-right edge (via SVG mask)
 * - Two thick, smooth, upward-curving dark (#09090B) happy arc eyes
 * - Optional subtle violet radial glow (#7C3AED) via CSS drop-shadow
 */
export default function KashLogoIcon({
  size = 36,
  square = false,
  glow = true,
  bodyColor = '#FFFFFF',
  eyeColor = '#09090B',
  className = '',
  style = {},
  ariaLabel = 'KampusKash',
  decorative = false
}) {
  const maskId = useId();
  const numericSize = typeof size === 'number' ? size : parseFloat(size) || 36;
  const width = square ? numericSize : Math.round((numericSize * 100) / 112);
  const viewBox = square ? '-6 0 112 112' : '0 0 100 112';

  return (
    <svg
      width={width}
      height={numericSize}
      viewBox={viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ariaLabel}
      aria-hidden={decorative ? 'true' : undefined}
      className={`kash-logo-icon ${glow ? 'kash-logo-icon--glow' : ''} ${className}`.trim()}
      style={{
        display: 'block',
        flexShrink: 0,
        overflow: 'visible',
        ...style
      }}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="112">
          <rect x="0" y="0" width="100" height="112" fill="#FFFFFF" />
          <path
            d="M72.5 5 C74 16.5 78.8 21.5 90 23 C78.8 24.5 74 29.5 72.5 41 C71 29.5 66.2 24.5 55 23 C66.2 21.5 71 16.5 72.5 5 Z"
            fill="#000000"
            stroke="#000000"
            strokeWidth="6.2"
            strokeLinejoin="round"
          />
        </mask>
      </defs>

      {/* Smooth rounded mascot silhouette with gentle wave base & transparent sparkle cutout */}
      <path
        mask={`url(#${maskId})`}
        d="M47 14 C64 14 76.5 24 82.8 41.5 C88 56 89.8 74 87 88.5 C85.2 98 78.6 104.5 69.2 104.5 C61.8 104.5 56.4 100.6 48.5 100.6 C40.6 100.6 35.2 104.5 27.8 104.5 C18.4 104.5 12 98 10.2 88.5 C7.5 73.5 9.8 54 15.8 39 C22 23 32.5 14 47 14 Z"
        fill={bodyColor}
      />

      {/* 4-point sparkle perched on top-right edge */}
      <path
        d="M72.5 5 C74 16.5 78.8 21.5 90 23 C78.8 24.5 74 29.5 72.5 41 C71 29.5 66.2 24.5 55 23 C66.2 21.5 71 16.5 72.5 5 Z"
        fill={bodyColor}
      />

      {/* Two thick, smooth, upward-curving happy arc eyes */}
      <path
        d="M25.5 57.5 C27.6 49.4 37.5 48.4 40.8 54.6"
        stroke={eyeColor}
        strokeWidth="5.2"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M51.2 52.8 C53.3 44.7 63.2 43.7 66.5 49.9"
        stroke={eyeColor}
        strokeWidth="5.2"
        strokeLinecap="round"
        fill="none"
      />

      <style>{`
        .kash-logo-icon--glow {
          filter: drop-shadow(0 0 12px rgba(124, 58, 237, 0.65)) drop-shadow(0 0 4px rgba(139, 92, 246, 0.38));
        }

        [data-theme="light"] .kash-logo-icon {
          filter: drop-shadow(0 2px 6px rgba(15, 23, 42, 0.22)) drop-shadow(0 0 1px rgba(15, 23, 42, 0.42));
        }

        [data-theme="light"] .sidebar .kash-logo-icon,
        [data-theme="light"] .kash-chat-surface .kash-logo-icon {
          filter: drop-shadow(0 0 12px rgba(124, 58, 237, 0.6)) drop-shadow(0 0 4px rgba(139, 92, 246, 0.35));
        }
      `}</style>
    </svg>
  );
}
