import React, { useId } from 'react';

/**
 * Sleek 4-point Gemini-inspired sparkle emblem for Kash
 * with KampusKash's violet-indigo-gold gradient and optional ambient glow.
 */
export default function KashSparkleIcon({ size = 24, glow = false, className = '', style = {} }) {
  const gradId = useId();
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        flexShrink: 0,
        ...style
      }}
    >
      {glow && (
        <span
          style={{
            position: 'absolute',
            inset: -Math.round(size * 0.45),
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(168, 85, 247, 0.36) 0%, rgba(99, 102, 241, 0.16) 45%, transparent 72%)',
            filter: 'blur(10px)',
            pointerEvents: 'none'
          }}
        />
      )}
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{
          position: 'relative',
          zIndex: 1,
          filter: glow ? 'drop-shadow(0 0 12px rgba(178, 107, 250, 0.55))' : undefined
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="38%" stopColor="#C084FC" />
            <stop offset="75%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        <path
          d="M24 3C25.9 14.2 33.8 22.1 45 24C33.8 25.9 25.9 33.8 24 45C22.1 33.8 14.2 25.9 3 24C14.2 22.1 22.1 14.2 24 3Z"
          fill={`url(#${gradId})`}
        />
      </svg>
    </span>
  );
}
