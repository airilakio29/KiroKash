import { useState, useEffect, useRef, startTransition } from 'react';

let openModalLockCount = 0;
let previousBodyOverflow = '';

/**
 * Shared reference-counted body scroll lock used across modals and mobile drawers.
 * Never snapshots `'hidden'` as the restore value so overlapping locks can never
 * permanently freeze document scrolling after closing.
 */
export function lockBodyScroll() {
  if (typeof document === 'undefined' || !document.body) return () => {};
  if (openModalLockCount === 0) {
    const currentOverflow = document.body.style.overflow;
    previousBodyOverflow = currentOverflow === 'hidden' ? '' : currentOverflow;
    document.body.style.overflow = 'hidden';
  }
  openModalLockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openModalLockCount = Math.max(0, openModalLockCount - 1);
    if (openModalLockCount === 0 && document.body) {
      document.body.style.overflow = previousBodyOverflow;
    }
  };
}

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
 * Always starts `isVisible` at false (even if initially mounted open) and
 * commits open state across double-rAF so frame 0 is guaranteed painted before
 * animating in—paired with true CSS @keyframes entrances to eliminate first-click snap.
 */
export function useAnimatedPresence(isOpen, exitDurationMs = 220) {
  const [shouldRender, setShouldRender] = useState(Boolean(isOpen));
  const [isVisible, setIsVisible] = useState(false);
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
 * Defers heavy child internals (maps, large lists, charts) by a single animation
 * frame + React startTransition so the lightweight outer container/sheet always
 * paints frame 0 and starts its GPU entrance animation smoothly on first click.
 */
export function useDeferredMount(isActive = true) {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!isActive) return undefined;
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => {
        startTransition(() => setIsReady(true));
      });
      return () => cancelAnimationFrame(id);
    }

    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        startTransition(() => setIsReady(true));
      });
    });

    return () => {
      cancelAnimationFrame(first);
      if (second) cancelAnimationFrame(second);
    };
  }, [isActive]);

  return isActive ? isReady : false;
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
