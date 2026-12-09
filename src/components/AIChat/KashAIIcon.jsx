import React, { useId } from 'react';

/**
 * Kash AI Official Emblem (<KashAIIcon />)
 * Pure transparent SVG recreation of the Kash AI orb emblem:
 * - Sculpted satin-white circular disc with soft beveled hexagon recess
 * - Deep Onyx (#09090B) rounded hexagon core with 5 luminous ascending violet bars
 * - 3D tilted lavender-violet orbital ring wrapping behind and in front of the disc
 * - Optional violet ambient glow (`glow`) and gentle thinking pulse (`animated`)
 */
export default function KashAIIcon({
  size = 24,
  glow = false,
  animated = false,
  className = '',
  style = {},
  decorative = true,
  ariaLabel = 'Kash AI'
}) {
  const uid = useId();
  const numericSize = typeof size === 'number' ? size : parseFloat(size) || 24;
  const showHalo = glow && numericSize >= 36;

  return (
    <span
      className={`kash-ai-icon ${glow ? 'kash-ai-icon--glow' : ''} ${animated ? 'kash-ai-icon--animated' : ''} ${className}`.trim()}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : ariaLabel}
      aria-hidden={decorative ? 'true' : undefined}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: numericSize,
        height: numericSize,
        flexShrink: 0,
        lineHeight: 0,
        ...style
      }}
    >
      {showHalo && (
        <span
          className="kash-ai-icon__halo"
          style={{
            position: 'absolute',
            inset: -Math.round(numericSize * 0.36),
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(124, 58, 237, 0.42) 0%, rgba(139, 92, 246, 0.16) 46%, transparent 72%)',
            filter: 'blur(10px)',
            pointerEvents: 'none'
          }}
        />
      )}

      <svg
        width={numericSize}
        height={numericSize}
        viewBox="4 4 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="kash-ai-icon__svg"
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'block',
          overflow: 'visible'
        }}
      >
        <defs>
          <linearGradient id={`${uid}-disc`} x1="26" y1="24" x2="104" y2="106" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F4F4F8" />
            <stop offset="100%" stopColor="#E2E2EC" />
          </linearGradient>

          <linearGradient id={`${uid}-bevel`} x1="34" y1="28" x2="94" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D4D4E0" />
            <stop offset="45%" stopColor="#F6F6FA" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>

          <radialGradient id={`${uid}-barGlow`} cx="54%" cy="54%" r="48%">
            <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.48" />
            <stop offset="55%" stopColor="#7C3AED" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#09090B" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={`${uid}-bars`} x1="64" y1="48" x2="64" y2="76" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C4B5FD" />
            <stop offset="45%" stopColor="#9F7AEA" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>

          <linearGradient id={`${uid}-ringBack`} x1="7" y1="64" x2="121" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.72" />
            <stop offset="50%" stopColor="#6D28D9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#A78BFA" stopOpacity="0.82" />
          </linearGradient>

          <linearGradient id={`${uid}-ringFront`} x1="7" y1="64" x2="121" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A78BFA" />
            <stop offset="35%" stopColor="#C4B5FD" />
            <stop offset="72%" stopColor="#DDD6FE" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>

        {/* Back arc of 3D tilted orbital ring */}
        <g transform="rotate(-27 64 64)">
          <path
            d="M 7 64 A 57 22 0 0 1 121 64"
            stroke={`url(#${uid}-ringBack)`}
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* Outer sculpted white circular disc */}
        <circle cx="64" cy="64" r="40" fill={`url(#${uid}-disc)`} />

        {/* Inner soft-beveled white rounded hexagon */}
        <path
          d="M 59.24 31.25 Q 64 28.5 68.76 31.25 L 89.98 43.50 Q 94.74 46.25 94.74 51.75 L 94.74 76.25 Q 94.74 81.75 89.98 84.50 L 68.76 96.75 Q 64 99.5 59.24 96.75 L 38.02 84.50 Q 33.26 81.75 33.26 76.25 L 33.26 51.75 Q 33.26 46.25 38.02 43.50 Z"
          fill={`url(#${uid}-bevel)`}
          stroke="#DCDCE8"
          strokeWidth="1.2"
        />

        {/* Deep Onyx inner rounded hexagon core */}
        <path
          d="M 60.19 40.2 Q 64 38 67.81 40.2 L 82.71 48.8 Q 86.52 51 86.52 55.4 L 86.52 72.6 Q 86.52 77 82.71 79.2 L 67.81 87.8 Q 64 90 60.19 87.8 L 45.29 79.2 Q 41.48 77 41.48 72.6 L 41.48 55.4 Q 41.48 51 45.29 48.8 Z"
          fill="#09090B"
        />

        {/* Soft inner violet glow behind signal bars */}
        <circle cx="65" cy="64" r="22" fill={`url(#${uid}-barGlow)`} />

        {/* 5 luminous ascending lavender-violet signal bars */}
        <rect className="kash-ai-bar kash-ai-bar--1" x="48.0" y="67.0" width="4.4" height="8.5" rx="2.2" fill={`url(#${uid}-bars)`} />
        <rect className="kash-ai-bar kash-ai-bar--2" x="54.9" y="62.5" width="4.4" height="13.0" rx="2.2" fill={`url(#${uid}-bars)`} />
        <rect className="kash-ai-bar kash-ai-bar--3" x="61.8" y="58.0" width="4.4" height="17.5" rx="2.2" fill={`url(#${uid}-bars)`} />
        <rect className="kash-ai-bar kash-ai-bar--4" x="68.7" y="53.5" width="4.4" height="22.0" rx="2.2" fill={`url(#${uid}-bars)`} />
        <rect className="kash-ai-bar kash-ai-bar--5" x="75.6" y="49.0" width="4.4" height="26.5" rx="2.2" fill={`url(#${uid}-bars)`} />

        {/* Front arc of 3D tilted orbital ring */}
        <g transform="rotate(-27 64 64)">
          <path
            d="M 7 64 A 57 22 0 0 0 121 64"
            stroke={`url(#${uid}-ringFront)`}
            strokeWidth="3.9"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      </svg>

      <style>{`
        .kash-ai-icon--glow .kash-ai-icon__svg {
          filter: drop-shadow(0 0 12px rgba(124, 58, 237, 0.65)) drop-shadow(0 0 4px rgba(139, 92, 246, 0.42));
        }

        [data-theme="light"] .kash-ai-icon .kash-ai-icon__svg {
          filter: drop-shadow(0 2px 6px rgba(15, 23, 42, 0.2)) drop-shadow(0 0 1px rgba(15, 23, 42, 0.3));
        }

        [data-theme="light"] .kash-chat-surface .kash-ai-icon--glow .kash-ai-icon__svg,
        [data-theme="light"] .kash-page-shell .kash-ai-icon--glow .kash-ai-icon__svg,
        [data-theme="light"] .kampuskash-ai-fab .kash-ai-icon--glow .kash-ai-icon__svg {
          filter: drop-shadow(0 0 12px rgba(124, 58, 237, 0.65)) drop-shadow(0 0 4px rgba(139, 92, 246, 0.42));
        }

        .kash-ai-icon--animated .kash-ai-icon__svg {
          animation: kashAiOrbPulse 1.8s ease-in-out infinite;
        }

        .kash-ai-icon--animated .kash-ai-icon__halo {
          animation: kashAiHaloPulse 1.8s ease-in-out infinite;
        }

        .kash-ai-icon--animated .kash-ai-bar {
          transform-box: fill-box;
          transform-origin: center bottom;
          animation: kashAiBarWave 1.2s ease-in-out infinite;
        }

        .kash-ai-icon--animated .kash-ai-bar--1 { animation-delay: 0s; }
        .kash-ai-icon--animated .kash-ai-bar--2 { animation-delay: 0.12s; }
        .kash-ai-icon--animated .kash-ai-bar--3 { animation-delay: 0.24s; }
        .kash-ai-icon--animated .kash-ai-bar--4 { animation-delay: 0.36s; }
        .kash-ai-icon--animated .kash-ai-bar--5 { animation-delay: 0.48s; }

        @keyframes kashAiOrbPulse {
          0%, 100% {
            transform: scale(1);
            filter: drop-shadow(0 0 8px rgba(124, 58, 237, 0.52));
          }
          50% {
            transform: scale(1.06);
            filter: drop-shadow(0 0 16px rgba(167, 139, 250, 0.85));
          }
        }

        @keyframes kashAiHaloPulse {
          0%, 100% { opacity: 0.72; transform: scale(0.95); }
          50% { opacity: 1; transform: scale(1.1); }
        }

        @keyframes kashAiBarWave {
          0%, 100% { opacity: 0.65; transform: scaleY(0.84); }
          50% { opacity: 1; transform: scaleY(1.08); }
        }

        @media (prefers-reduced-motion: reduce) {
          .kash-ai-icon--animated .kash-ai-icon__svg,
          .kash-ai-icon--animated .kash-ai-icon__halo,
          .kash-ai-icon--animated .kash-ai-bar {
            animation: none !important;
          }
        }
      `}</style>
    </span>
  );
}
