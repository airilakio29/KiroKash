import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

/**
 * Reusable AnimatedModal wrapper with delayed unmount (~220ms) so both
 * open AND close transitions play smoothly using GPU-only transform & opacity.
 *
 * - Backdrop fades opacity (0 <-> 1, 200ms ease-out) with backdrop blur.
 * - Desktop: scales + fades (0.96 -> 1) with iOS spring-out easing cubic-bezier(0.32, 0.72, 0, 1).
 * - Mobile (<= 640px):
 *   - mobileVariant="sheet" (default): slides up/down smoothly from the bottom.
 *   - mobileVariant="scale": stays centered and scales + fades smoothly.
 */
let openModalLockCount = 0;
let previousBodyOverflow = '';

function lockBodyScroll() {
  if (typeof document === 'undefined' || !document.body) return () => {};
  if (openModalLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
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

export function AnimatedModal({
  isOpen,
  onClose,
  children,
  backdropClassName = 'modal-overlay',
  contentClassName = 'modal-content',
  backdropStyle,
  contentStyle,
  role = 'dialog',
  ariaLabel,
  ariaLabelledBy,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  portal = true,
  mobileVariant = 'sheet',
  exitDurationMs = 220
}) {
  const { shouldRender, state } = useAnimatedPresence(isOpen, exitDurationMs);

  useEffect(() => {
    if (!isOpen) return undefined;
    return lockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !closeOnEscape || typeof onClose !== 'function') return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!shouldRender) return null;

  const isSheet = mobileVariant === 'sheet';

  const markup = (
    <div
      className={`${backdropClassName} kk-overlay-backdrop ${isSheet ? 'kk-overlay-backdrop--sheet' : ''}`.trim()}
      data-state={state}
      style={backdropStyle}
      role={role}
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      onClick={(e) => {
        if (closeOnBackdropClick && e.target === e.currentTarget && typeof onClose === 'function') {
          onClose();
        }
      }}
    >
      <div
        className={`${contentClassName} kk-overlay-panel ${isSheet ? 'kk-overlay-panel--sheet' : 'kk-overlay-panel--scale'}`.trim()}
        data-state={state}
        style={contentStyle}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );

  if (portal && typeof document !== 'undefined' && document.body) {
    return createPortal(markup, document.body);
  }
  return markup;
}

/**
 * Reusable AnimatedDrawer wrapper for slide-in panels (left, right, or bottom)
 * with smooth open AND close GPU transitions and delayed unmount.
 */
export function AnimatedDrawer({
  isOpen,
  onClose,
  children,
  side = 'left',
  showBackdrop = true,
  backdropClassName = '',
  panelClassName = '',
  backdropStyle,
  panelStyle,
  role = 'dialog',
  ariaLabel,
  closeOnBackdropClick = true,
  closeOnEscape = true,
  portal = false,
  exitDurationMs = 220
}) {
  const { shouldRender, state } = useAnimatedPresence(isOpen, exitDurationMs);

  useEffect(() => {
    if (!isOpen) return undefined;
    return lockBodyScroll();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !closeOnEscape || typeof onClose !== 'function') return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!shouldRender) return null;

  const markup = (
    <>
      {showBackdrop && (
        <div
          className={`kk-drawer-backdrop ${backdropClassName}`.trim()}
          data-state={state}
          style={backdropStyle}
          onClick={() => {
            if (closeOnBackdropClick && typeof onClose === 'function') {
              onClose();
            }
          }}
          aria-hidden="true"
        />
      )}
      <div
        className={`kk-drawer-panel kk-drawer-panel--${side} ${panelClassName}`.trim()}
        data-state={state}
        style={panelStyle}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </>
  );

  if (portal && typeof document !== 'undefined' && document.body) {
    return createPortal(markup, document.body);
  }
  return markup;
}

export default AnimatedModal;
