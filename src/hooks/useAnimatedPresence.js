import { useState, useEffect, useRef } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Keeps a modal, drawer, or overlay mounted briefly during exit so CSS
 * close animations always complete before unmounting.
 *
 * Uses double-rAF on open so the browser paints the initial closed transform
 * before transitioning to the open state (eliminating snap-in).
 */
export function useAnimatedPresence(isOpen, exitDurationMs = 220) {
  const [shouldRender, setShouldRender] = useState(Boolean(isOpen));
  const [isVisible, setIsVisible] = useState(Boolean(isOpen));
  const rafRef = useRef({ first: 0, second: 0 });
  const exitTimerRef = useRef(null);

  if (isOpen && !shouldRender) {
    setShouldRender(true);
  }

  useEffect(() => {
    const cancelPending = () => {
      if (rafRef.current.first) {
        cancelAnimationFrame(rafRef.current.first);
        rafRef.current.first = 0;
      }
      if (rafRef.current.second) {
        cancelAnimationFrame(rafRef.current.second);
        rafRef.current.second = 0;
      }
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };

    cancelPending();

    if (isOpen) {
      if (prefersReducedMotion()) {
        rafRef.current.first = requestAnimationFrame(() => {
          setIsVisible(true);
        });
      } else {
        rafRef.current.first = requestAnimationFrame(() => {
          rafRef.current.second = requestAnimationFrame(() => {
            setIsVisible(true);
          });
        });
      }
    } else {
      rafRef.current.first = requestAnimationFrame(() => {
        setIsVisible(false);
      });
      const delay = prefersReducedMotion() ? 0 : exitDurationMs;
      exitTimerRef.current = setTimeout(() => {
        setShouldRender(false);
        exitTimerRef.current = null;
      }, delay);
    }

    return cancelPending;
  }, [isOpen, exitDurationMs]);

  return {
    shouldRender,
    isVisible,
    state: isVisible ? 'open' : 'closed'
  };
}

/**
 * Retains the last non-null value while a closing overlay finishes its exit animation.
 */
export function useCachedValue(value, isOpen) {
  const [cached, setCached] = useState(value);
  if (isOpen && value !== null && value !== undefined && value !== cached) {
    setCached(value);
  }
  return isOpen ? value : cached;
}

export default useAnimatedPresence;
