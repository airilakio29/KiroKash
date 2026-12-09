import React from 'react';
import KashLogoIcon from './KashLogoIcon';

/**
 * KampusKash Official Horizontal Lockup (<KashLogo />)
 * Pairs <KashLogoIcon /> on the left with the bold, rounded violet-outlined
 * "KASH" vector wordmark on the right. Fully transparent background.
 */
export default function KashLogo({
  size = 36,
  height,
  width,
  showWordmark = true,
  glow = true,
  strokeColor,
  className = '',
  style = {},
  alt = 'KampusKash'
}) {
  // Resolve vertical scale smoothly whether caller passed size, height, or width
  const resolvedHeight = height
    ? Number(height)
    : width && showWordmark
      ? Math.round(Number(width) / 3.15)
      : Number(size) || 36;

  if (!showWordmark) {
    return (
      <span
        className={`kash-logo-lockup kash-logo-lockup--icon-only ${className}`.trim()}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          userSelect: 'none',
          lineHeight: 0,
          ...style
        }}
      >
        <KashLogoIcon size={resolvedHeight} glow={glow} ariaLabel={alt} />
      </span>
    );
  }

  const wordmarkHeight = Math.round(resolvedHeight * 0.68);
  const wordmarkWidth = Math.round((wordmarkHeight * 256) / 74);
  const gap = Math.max(6, Math.round(resolvedHeight * 0.16));

  return (
    <span
      role="img"
      aria-label={alt}
      className={`kash-logo-lockup ${className}`.trim()}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: `${gap}px`,
        userSelect: 'none',
        lineHeight: 0,
        flexShrink: 0,
        ...style
      }}
    >
      <KashLogoIcon size={resolvedHeight} glow={glow} decorative={true} />

      <svg
        width={wordmarkWidth}
        height={wordmarkHeight}
        viewBox="0 0 256 74"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="kash-logo-wordmark"
        style={{
          display: 'block',
          flexShrink: 0,
          overflow: 'visible'
        }}
      >
        {/* K */}
        <path
          d="M12 10 C8.2 10 5.5 12.7 5.5 16.5 L5.5 57.5 C5.5 61.3 8.2 64 12 64 L16 64 C19.8 64 22.5 61.3 22.5 57.5 L22.5 45.2 L27 40.8 L38.5 60.2 C40.4 63.2 43.4 64.4 46.8 64 L50.2 63.4 C54.7 62.5 56.6 57.5 54 53.6 L39.2 31.4 L52.6 18.8 C56 15.6 54.4 10 49.6 10 L45.5 10 C42.6 10 40 11.2 38 13.3 L22.5 29.5 L22.5 16.5 C22.5 12.7 19.8 10 16 10 Z"
          className="kash-wordmark-glyph"
          style={strokeColor ? { stroke: strokeColor } : undefined}
        />
        {/* A */}
        <path
          d="M84.5 10 C80.5 10 77.4 12.2 75.8 16 L60.2 54.8 C58.4 59.3 61.6 64 66.4 64 L70.6 64 C74 64 76.7 61.9 77.8 58.8 L80.5 51.5 L98.5 51.5 L101.2 58.8 C102.3 61.9 105 64 108.4 64 L112.6 64 C117.4 64 120.6 59.3 118.8 54.8 L103.2 16 C101.6 12.2 98.5 10 94.5 10 Z M89.5 25.2 L94.3 38.6 L84.7 38.6 Z"
          className="kash-wordmark-glyph"
          style={strokeColor ? { stroke: strokeColor } : undefined}
        />
        {/* S */}
        <path
          d="M153.5 9.4 C139.8 9.4 130.6 16.2 130.6 26.2 C130.6 35.6 138.2 40 150.2 41.8 L156.6 42.8 C161.6 43.6 163.5 45.2 163.5 47.6 C163.5 50.4 159.9 52.2 154.2 52.2 C148.2 52.2 143.8 50.4 140.2 47.7 C137.2 45.5 133.1 46 130.8 48.9 L128.6 51.5 C126.3 54.3 126.8 58.3 129.8 60.4 C135.8 64.4 144.4 65 154.5 65 C170.2 65 180.2 57.8 180.2 46.8 C180.2 37.2 172.6 32.4 159.8 30.3 L153.2 29.2 C148.4 28.4 146.8 27 146.8 24.8 C146.8 22.3 149.8 20.8 154.6 20.8 C159.4 20.8 163.4 22.1 166.8 24.2 C169.8 26.1 173.8 25.4 176 22.6 L178 20.1 C180.2 17.3 179.6 13.4 176.6 11.5 C170.6 8 162.8 9.4 153.5 9.4 Z"
          className="kash-wordmark-glyph"
          style={strokeColor ? { stroke: strokeColor } : undefined}
        />
        {/* H */}
        <path
          d="M198 10 C194.2 10 191.5 12.7 191.5 16.5 L191.5 57.5 C191.5 61.3 194.2 64 198 64 L202 64 C205.8 64 208.5 61.3 208.5 57.5 L208.5 43.5 L230.5 43.5 L230.5 57.5 C230.5 61.3 233.2 64 237 64 L241 64 C244.8 64 247.5 61.3 247.5 57.5 L247.5 16.5 C247.5 12.7 244.8 10 241 10 L237 10 C233.2 10 230.5 12.7 230.5 16.5 L230.5 29.5 L208.5 29.5 L208.5 16.5 C208.5 12.7 205.8 10 202 10 Z"
          className="kash-wordmark-glyph"
          style={strokeColor ? { stroke: strokeColor } : undefined}
        />
      </svg>

      <style>{`
        .kash-wordmark-glyph {
          fill: transparent;
          stroke: #8B7CF6;
          stroke-width: 4.3;
          stroke-linejoin: round;
          stroke-linecap: round;
        }

        [data-theme="light"] .kash-wordmark-glyph {
          fill: rgba(124, 58, 237, 0.08);
          stroke: #6D28D9;
        }

        [data-theme="light"] .sidebar .kash-wordmark-glyph {
          fill: transparent;
          stroke: #A78BFA;
        }
      `}</style>
    </span>
  );
}
