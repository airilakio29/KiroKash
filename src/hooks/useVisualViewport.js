import { useState, useEffect, useRef } from 'react';

const MOBILE_MAX_WIDTH = 768;

function getIsMobileViewport(maxWidth = MOBILE_MAX_WIDTH) {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= maxWidth;
}

function getIsKeyboardOpen(maxWidth = MOBILE_MAX_WIDTH) {
  if (typeof window === 'undefined') return false;
  const isMobile = window.innerWidth <= maxWidth;
  if (!isMobile) return false;
  const vv = window.visualViewport;
  const height = vv ? Math.round(vv.height) : window.innerHeight;
  return height > 0 && height < window.innerHeight * 0.78;
}

/**
 * Smooth, jitter-free VisualViewport hook for mobile chat containers.
 *
 * Instead of triggering React state re-renders on every pixel change during
 * virtual keyboard open/close animations, this hook writes CSS custom properties
 * (`--app-height`, `--app-offset-top`) inside `requestAnimationFrame` directly
 * onto `targetRef.current` (or `document.documentElement` as fallback).
 *
 * React state only updates when coarse viewport booleans (`isMobileViewport`,
 * `isKeyboardOpen`) actually change.
 */
export function useVisualViewport(options = {}) {
  const {
    targetRef = null,
    enabled = true,
    onViewportResize = null,
    maxWidth = MOBILE_MAX_WIDTH
  } = options;

  const [isMobileViewport, setIsMobileViewport] = useState(() => getIsMobileViewport(maxWidth));
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(() => getIsKeyboardOpen(maxWidth));

  const onResizeRef = useRef(onViewportResize);
  useEffect(() => {
    onResizeRef.current = onViewportResize;
  }, [onViewportResize]);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return undefined;

    let rafId = 0;
    let lastHeight = 0;
    const initialTarget = targetRef?.current || null;

    const applyViewportMetrics = () => {
      rafId = 0;
      const vv = window.visualViewport;
      const mobile = window.innerWidth <= maxWidth;
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      const offsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      const keyboardOpen = mobile && height > 0 && height < window.innerHeight * 0.78;

      const el = targetRef?.current || document.documentElement;
      if (el) {
        if (mobile && height > 0) {
          el.style.setProperty('--app-height', `${height}px`);
          el.style.setProperty('--app-offset-top', `${offsetTop}px`);
        } else {
          el.style.removeProperty('--app-height');
          el.style.removeProperty('--app-offset-top');
        }
      }

      setIsMobileViewport((prev) => (prev === mobile ? prev : mobile));
      setIsKeyboardOpen((prev) => (prev === keyboardOpen ? prev : keyboardOpen));

      // Notify caller when mobile viewport height changes (e.g. to smoothly keep messages anchored)
      if (mobile && height > 0 && height !== lastHeight) {
        const prevHeight = lastHeight;
        lastHeight = height;
        if (prevHeight > 0 && typeof onResizeRef.current === 'function') {
          onResizeRef.current({ height, offsetTop, isKeyboardOpen: keyboardOpen, shrunk: height < prevHeight });
        }
      } else if (lastHeight === 0 && height > 0) {
        lastHeight = height;
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(applyViewportMetrics);
    };

    // Initial write scheduled inside rAF so we avoid synchronous setState in effect
    scheduleUpdate();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', scheduleUpdate, { passive: true });
      vv.addEventListener('scroll', scheduleUpdate, { passive: true });
    }
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (vv) {
        vv.removeEventListener('resize', scheduleUpdate);
        vv.removeEventListener('scroll', scheduleUpdate);
      }
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);

      if (initialTarget) {
        initialTarget.style.removeProperty('--app-height');
        initialTarget.style.removeProperty('--app-offset-top');
      }
    };
  }, [targetRef, enabled, maxWidth]);

  return {
    isMobileViewport,
    isKeyboardOpen
  };
}

/**
 * Lightweight body scroll lock when a full-screen mobile chat container is active.
 * Locks background scroll without forcing scrollTo(0, 0) loops during keyboard animation.
 */
export function useIosBodyScrollLock(isLocked) {
  useEffect(() => {
    if (!isLocked || typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    const scrollY = window.scrollY || window.pageYOffset || 0;
    const body = document.body;
    const prev = {
      position: body.style.position === 'fixed' ? '' : body.style.position,
      top: body.style.position === 'fixed' ? '' : body.style.top,
      left: body.style.position === 'fixed' ? '' : body.style.left,
      right: body.style.position === 'fixed' ? '' : body.style.right,
      width: body.style.position === 'fixed' ? '' : body.style.width,
      overflow: body.style.overflow === 'hidden' ? '' : body.style.overflow
    };

    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';

    return () => {
      body.style.position = prev.position;
      body.style.top = prev.top;
      body.style.left = prev.left;
      body.style.right = prev.right;
      body.style.width = prev.width;
      body.style.overflow = prev.overflow;
      if (scrollY > 0) {
        window.scrollTo(0, scrollY);
      }
    };
  }, [isLocked]);
}

export default useVisualViewport;
