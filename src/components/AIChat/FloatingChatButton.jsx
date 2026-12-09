import React, { useState, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import ChatWindow from './ChatWindow';
import KashAIIcon from './KashAIIcon';
import { useVisualViewport, useIosBodyScrollLock } from '../../hooks/useVisualViewport';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

export default function FloatingChatButton({ isOpen, onToggle, onOpenAddTransaction }) {
  const [hasBeenOpened, setHasBeenOpened] = useState(false);
  const overlayRef = useRef(null);
  const { isMobileViewport } = useVisualViewport({
    targetRef: overlayRef,
    enabled: isOpen
  });
  const { shouldRender: renderBackdrop, state: backdropState } = useAnimatedPresence(isOpen, 220);

  // Lock background page scroll while floating AI modal is open full-screen on mobile
  useIosBodyScrollLock(isMobileViewport && isOpen);

  useEffect(() => {
    if (isOpen && !hasBeenOpened) {
      setHasBeenOpened(true);
    }
  }, [isOpen, hasBeenOpened]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onToggle(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onToggle]);

  return (
    <>
      {/* Floating Action Button (FAB) */}
      <button
        onClick={() => onToggle(!isOpen)}
        className="kampuskash-ai-fab"
        aria-label="Kash Financial Assistant"
        title="Ask Kash"
      >
        {isOpen ? (
          <X size={22} />
        ) : (
          <>
            <KashAIIcon size={30} glow={true} decorative={true} />
            <span
              style={{
                position: 'absolute',
                top: '-2px',
                right: '-2px',
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                background: 'var(--income, #10B981)',
                border: '2px solid var(--bg-app)',
                boxShadow: '0 0 8px var(--income, #10B981)'
              }}
            />
          </>
        )}
      </button>

      {/* Click-outside backdrop with smooth fade in/out */}
      {renderBackdrop && (
        <div
          className="kampuskash-ai-backdrop"
          data-state={backdropState}
          onClick={() => onToggle(false)}
          aria-label="Close Kash overlay"
        />
      )}

      {/* Floating Panel / Drawer Modal with Persistent State */}
      {hasBeenOpened && (
        <div
          ref={overlayRef}
          className={`kampuskash-ai-popup-overlay ${isOpen ? 'ai-panel-open' : 'ai-panel-closed'} ${isMobileViewport ? 'vv-managed' : ''}`}
          style={
            isMobileViewport
              ? {
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                height: 'var(--app-height, 100dvh)',
                maxHeight: 'var(--app-height, 100dvh)',
                transform: 'translate3d(0, var(--app-offset-top, 0px), 0)',
                background: 'transparent',
                paddingTop: 0
              }
              : undefined
          }
          onClick={(e) => e.stopPropagation()}
          aria-hidden={!isOpen}
        >
          <div className={`kampuskash-ai-sheet-inner ${isOpen ? 'is-open' : 'is-closed'}`}>
            <ChatWindow
              onClose={() => onToggle(false)}
              onOpenAddTransaction={onOpenAddTransaction}
              isModal={true}
            />
          </div>
        </div>
      )}

      <style>{`
        .kampuskash-ai-fab {
          position: fixed;
          bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
          right: calc(1.25rem + env(safe-area-inset-right, 0px));
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
          color: var(--text-on-primary, #FFFFFF);
          border: 1px solid var(--border-light, rgba(255, 255, 255, 0.2));
          box-shadow: 0 8px 28px rgba(0, 0, 0, 0.4), 0 0 20px var(--border-light, rgba(139, 92, 246, 0.35));
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 990;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          transition: transform var(--anim-duration-btn, 150ms) var(--anim-ease-out, cubic-bezier(0.16, 1, 0.3, 1)), box-shadow var(--anim-duration-btn, 150ms) ease;
        }

        .kampuskash-ai-fab:hover {
          transform: scale(1.06) translateY(-2px);
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5), 0 0 24px rgba(139, 92, 246, 0.5);
        }

        .kampuskash-ai-fab:active {
          transform: scale(0.92);
        }

        .kampuskash-ai-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(10, 5, 15, 0.58);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          z-index: 990;
          opacity: 0;
          transition: opacity 200ms ease-out;
          will-change: opacity;
          animation: none !important;
        }

        .kampuskash-ai-backdrop[data-state="open"] {
          opacity: 1;
          pointer-events: auto;
        }

        .kampuskash-ai-backdrop[data-state="closed"] {
          opacity: 0;
          pointer-events: none;
        }

        .kampuskash-ai-popup-overlay {
          position: fixed;
          bottom: calc(5.25rem + env(safe-area-inset-bottom, 0px));
          right: calc(1.25rem + env(safe-area-inset-right, 0px));
          width: 420px;
          max-width: calc(100vw - 2.5rem);
          height: 620px;
          max-height: calc(100vh - 7rem);
          z-index: 991;
          filter: drop-shadow(0 20px 40px rgba(0, 0, 0, 0.55));
          transition: opacity 200ms ease-out,
                      transform 200ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)),
                      visibility 200ms;
          will-change: transform, opacity;
        }

        .kampuskash-ai-sheet-inner {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
        }

        .kampuskash-ai-popup-overlay.ai-panel-open {
          opacity: 1;
          visibility: visible;
          transform: translate3d(0, 0, 0) scale(1);
          transition: opacity 220ms ease-out,
                      transform 260ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)),
                      visibility 220ms;
          pointer-events: auto;
        }

        .kampuskash-ai-popup-overlay.ai-panel-closed {
          opacity: 0;
          visibility: hidden;
          transform: translate3d(0, 18px, 0) scale(0.96);
          pointer-events: none;
        }

        @media (max-width: 900px) {
          .kampuskash-ai-fab {
            bottom: calc(var(--mobile-nav-height, 66px) + 0.9rem + env(safe-area-inset-bottom, 0px));
            right: max(0.85rem, env(safe-area-inset-right, 0.85rem));
            width: 46px;
            height: 46px;
            z-index: 940;
          }
        }

        @media (max-width: 768px) {
          .kampuskash-ai-popup-overlay {
            right: 0;
            left: 0;
            top: 0;
            bottom: auto;
            width: 100% !important;
            max-width: 100% !important;
            height: var(--app-height, 100dvh);
            max-height: var(--app-height, 100dvh);
            border-radius: 0 !important;
            z-index: 1000 !important;
            box-sizing: border-box;
            filter: none;
            transition: visibility 220ms;
          }

          .kampuskash-ai-popup-overlay.ai-panel-open {
            opacity: 1;
            visibility: visible;
            pointer-events: auto;
          }

          .kampuskash-ai-popup-overlay.ai-panel-closed {
            opacity: 1;
            visibility: hidden;
            pointer-events: none;
          }

          .kampuskash-ai-sheet-inner {
            background: var(--bg-card);
            will-change: transform, opacity;
            transition: transform 200ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)),
                        opacity 180ms ease-out;
          }

          .kampuskash-ai-sheet-inner.is-open {
            transform: translate3d(0, 0, 0);
            opacity: 1;
            transition: transform 260ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)),
                        opacity 200ms ease-out;
          }

          .kampuskash-ai-sheet-inner.is-closed {
            transform: translate3d(0, 100%, 0);
            opacity: 0.96;
          }
        }
      `}</style>
    </>
  );
}
