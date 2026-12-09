import React from 'react';
import KashLogo from './KashLogo';

/**
 * KampusKash Official Brand Logo Component
 * Backward-compatible wrapper around the transparent vector <KashLogo /> lockup.
 */
export default function KampusKashLogo({
  size = 36,
  height,
  width,
  showWordmark = true,
  glow = true,
  className = '',
  style = {},
  alt = 'KampusKash'
}) {
  return (
    <KashLogo
      size={size}
      height={height}
      width={width}
      showWordmark={showWordmark}
      glow={glow}
      className={className}
      style={style}
      alt={alt}
    />
  );
}
