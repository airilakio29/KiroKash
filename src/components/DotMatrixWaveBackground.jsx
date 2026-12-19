import React, { useEffect, useRef } from 'react';

// Chromatic shimmer stops weighted toward KampusKash violet/lavender with subtle prism accents
const PALETTE_RGB = [
  [124, 58, 237],   // KampusKash Violet (#7C3AED)
  [167, 139, 250],  // Luminous Lavender (#A78BFA)
  [99, 102, 241],   // Indigo (#6366F1)
  [56, 189, 248],   // Prism Cyan (#38BDF8)
  [52, 211, 153],   // Prism Emerald (#34D399)
  [244, 114, 182],  // Prism Rose (#F472B6)
  [251, 191, 36],   // Warm Gold (#FBBF24)
  [139, 92, 246]    // Violet Bridge (#8B5CF6)
];

const VIOLET_ANCHOR = [139, 92, 246];
const HUE_BUCKETS = 32;
const ALPHA_BUCKETS = 10;

// Precompute style lookup table once (zero string allocations inside RAF loop)
const STYLE_LUT = (() => {
  const lut = new Array(HUE_BUCKETS);
  const stopCount = PALETTE_RGB.length;

  for (let h = 0; h < HUE_BUCKETS; h++) {
    const pos = (h / HUE_BUCKETS) * stopCount;
    const i0 = Math.floor(pos) % stopCount;
    const i1 = (i0 + 1) % stopCount;
    const f = pos - Math.floor(pos);

    // Blend prism color with KampusKash violet anchor so violet remains the hero identity
    const rawR = PALETTE_RGB[i0][0] + (PALETTE_RGB[i1][0] - PALETTE_RGB[i0][0]) * f;
    const rawG = PALETTE_RGB[i0][1] + (PALETTE_RGB[i1][1] - PALETTE_RGB[i0][1]) * f;
    const rawB = PALETTE_RGB[i0][2] + (PALETTE_RGB[i1][2] - PALETTE_RGB[i0][2]) * f;

    const r = Math.round(rawR * 0.62 + VIOLET_ANCHOR[0] * 0.38);
    const g = Math.round(rawG * 0.62 + VIOLET_ANCHOR[1] * 0.38);
    const b = Math.round(rawB * 0.62 + VIOLET_ANCHOR[2] * 0.38);

    const alphas = new Array(ALPHA_BUCKETS);
    for (let a = 0; a < ALPHA_BUCKETS; a++) {
      // Smooth non-linear ramp from dim trough (0.045) to luminous crest (0.86)
      const norm = a / (ALPHA_BUCKETS - 1);
      const alpha = (0.045 + Math.pow(norm, 1.35) * 0.815).toFixed(3);
      alphas[a] = `rgba(${r},${g},${b},${alpha})`;
    }
    lut[h] = alphas;
  }

  return lut;
})();

/**
 * Lightweight 60fps HTML5 Canvas Chromatic Dot-Matrix Wave Background.
 * - Pure Onyx (#09090B) canvas + smooth radial vignette edge fade
 * - High-DPI crisp uniform circular dot grid (~2px radius, ~11px spacing)
 * - Layered diagonal organic wave field with subtle iridescent prism shimmer
 * - Pauses on hidden tabs, throttles cleanly on mobile, respects prefers-reduced-motion
 */
export default function DotMatrixWaveBackground({
  className = '',
  style = {},
  paused = false,
  fadeBottom = false
}) {
  const canvasRef = useRef(null);
  const pausedRef = useRef(Boolean(paused));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;

    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    let reducedMotion = Boolean(motionQuery?.matches);
    let rafId = null;
    let isHidden = typeof document !== 'undefined' ? document.hidden : false;
    let lastRenderTs = 0;
    let startTs = performance.now();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let spacing = 11;
    let baseRadius = 1.9;
    let isMobile = false;

    const configureSize = () => {
      width = window.innerWidth || 1280;
      height = window.innerHeight || 800;
      isMobile = width < 768;
      // Keep DPR capped at 1 on mobile to dramatically cut main-thread canvas fill cost
      dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      spacing = isMobile ? 20 : 12;
      baseRadius = isMobile ? 2.0 : 1.95;

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeSec) => {
      // Pure Onyx base
      ctx.fillStyle = '#09090B';
      ctx.fillRect(0, 0, width, height);

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;
      const offsetX = (width - (cols - 1) * spacing) * 0.5;
      const offsetY = (height - (rows - 1) * spacing) * 0.5;
      const invW = 1 / Math.max(width, 1);
      const invH = 1 / Math.max(height, 1);

      const t = timeSec * 0.58;
      const twoPi = Math.PI * 2;

      for (let row = 0; row < rows; row++) {
        const y = offsetY + row * spacing;
        const ny = y * invH;
        const rowHueOffset = row * 2.15;
        const nyWarpBase = Math.cos(ny * 2.75 - t * 0.42) * 0.24;

        for (let col = 0; col < cols; col++) {
          const x = offsetX + col * spacing;
          const nx = x * invW;

          // Layered diagonal silk-ribbon wave field
          const warp = Math.sin(nx * 3.1 + t * 0.48) * 0.27 + nyWarpBase;
          const diag = nx * 1.18 - ny * 0.94;
          const w1 = Math.sin((diag + warp) * 5.2 - t * 0.72);
          const w2 = Math.sin((nx * 0.78 + ny * 1.04 - warp * 0.55) * 4.0 + t * 0.52);
          const w3 = Math.cos((nx * 1.65 - ny * 1.35) * 2.5 + t * 0.34);

          const combined = w1 * 0.56 + w2 * 0.28 + w3 * 0.16; // [-1, 1]
          const normalized = Math.max(0, (combined + 0.72) / 1.72);
          const crest = normalized * normalized;

          // Map crest intensity to precomputed alpha bucket
          const alphaIdx = Math.min(
            ALPHA_BUCKETS - 1,
            Math.max(0, Math.floor(crest * (ALPHA_BUCKETS - 0.001)))
          );
          if (alphaIdx === 0) continue;

          // Micro-prism chromatic phase per dot + sweeping wave hue shift
          const huePhase =
            col * 1.45 +
            rowHueOffset +
            combined * 4.5 +
            (nx + ny) * 6.0 +
            t * 1.6;
          const hueIdx = ((Math.floor(huePhase) % HUE_BUCKETS) + HUE_BUCKETS) % HUE_BUCKETS;

          const r = baseRadius * (0.78 + crest * 0.36);

          ctx.fillStyle = STYLE_LUT[hueIdx][alphaIdx];
          if (isMobile) {
            const size = r * 1.9;
            ctx.fillRect(x - r, y - r, size, size);
          } else {
            ctx.beginPath();
            ctx.arc(x, y, r, 0, twoPi);
            ctx.fill();
          }
        }
      }
    };

    const tick = (now) => {
      if (isHidden || reducedMotion || pausedRef.current) {
        rafId = null;
        return;
      }

      // Throttle gently on mobile (~18fps) while keeping desktop smooth (~40fps) without CPU saturation
      const minFrameMs = isMobile ? 55 : 24;
      if (now - lastRenderTs >= minFrameMs) {
        lastRenderTs = now;
        const elapsedSec = (now - startTs) * 0.001;
        drawFrame(elapsedSec);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== null) return;
      if (reducedMotion) {
        drawFrame(2.4);
        return;
      }
      if (!isHidden && !pausedRef.current) {
        lastRenderTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibilityChange = () => {
      isHidden = document.hidden;
      if (isHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    let resizeTimer = null;
    const handleResize = () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        configureSize();
        if (reducedMotion || isHidden) {
          drawFrame(2.4);
        }
      }, 90);
    };

    const handleMotionChange = (e) => {
      reducedMotion = Boolean(e.matches);
      if (reducedMotion) {
        stopLoop();
        drawFrame(2.4);
      } else {
        startTs = performance.now();
        startLoop();
      }
    };

    let deferTimerId = null;
    let deferIdleId = null;

    configureSize();
    drawFrame(2.4);

    // Defer continuous rAF wave loop until after initial paint & hydration settle
    if (!reducedMotion) {
      const startWhenIdle = () => {
        deferTimerId = null;
        if (typeof window.requestIdleCallback === 'function') {
          deferIdleId = window.requestIdleCallback(
            () => {
              deferIdleId = null;
              startTs = performance.now();
              startLoop();
            },
            { timeout: 800 }
          );
        } else {
          startTs = performance.now();
          startLoop();
        }
      };
      deferTimerId = window.setTimeout(startWhenIdle, isMobile ? 1600 : 350);
    }

    // Expose resume trigger cleanly for paused prop changes
    canvas.__kashDotResume = () => {
      if (!pausedRef.current) {
        startLoop();
      } else {
        stopLoop();
      }
    };

    window.addEventListener('resize', handleResize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', handleMotionChange);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(handleMotionChange);
      }
    }

    return () => {
      stopLoop();
      if (deferTimerId) window.clearTimeout(deferTimerId);
      if (deferIdleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(deferIdleId);
      }
      delete canvas.__kashDotResume;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (motionQuery) {
        if (typeof motionQuery.removeEventListener === 'function') {
          motionQuery.removeEventListener('change', handleMotionChange);
        } else if (typeof motionQuery.removeListener === 'function') {
          motionQuery.removeListener(handleMotionChange);
        }
      }
    };
  }, []);

  useEffect(() => {
    pausedRef.current = Boolean(paused);
    const canvas = canvasRef.current;
    if (canvas && typeof canvas.__kashDotResume === 'function') {
      canvas.__kashDotResume();
    }
  }, [paused]);

  return (
    <div
      aria-hidden="true"
      className={`dot-matrix-wave-bg ${className}`.trim()}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        overflow: 'hidden',
        backgroundColor: '#09090B',
        pointerEvents: 'none',
        ...style
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          pointerEvents: 'none'
        }}
      />

      {/* Soft ambient violet depth wash behind center auth card */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 56% 52% at 50% 48%, rgba(124, 58, 237, 0.14) 0%, rgba(124, 58, 237, 0.04) 44%, transparent 74%)',
          pointerEvents: 'none'
        }}
      />

      {/* Deep Onyx radial edge vignette so dot field dissolves smoothly into #09090B */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 74% 72% at 50% 50%, transparent 26%, rgba(9, 9, 11, 0.52) 66%, rgba(9, 9, 11, 0.94) 92%, #09090B 100%)',
          pointerEvents: 'none'
        }}
      />

      {/* Optional bottom fade into solid Onyx for hero-spanning sections */}
      {fadeBottom && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(9, 9, 11, 0.16) 0%, rgba(9, 9, 11, 0) 24%, rgba(9, 9, 11, 0.25) 68%, #09090B 100%)',
            pointerEvents: 'none'
          }}
        />
      )}
    </div>
  );
}
