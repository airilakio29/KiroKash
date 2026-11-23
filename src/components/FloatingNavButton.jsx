import React from 'react';
import { Menu } from 'lucide-react';

export default function FloatingNavButton({ isOpen, onOpen, hidden = false }) {
  // Hide floating More button when drawer is open or suppressed (e.g. full-screen chats)
  if (isOpen || hidden) return null;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="kampuskash-floating-nav-btn"
      aria-label="Open More Menu"
      title="More menu"
    >
      <Menu size={20} strokeWidth={2.2} />

      <style>{`
        .kampuskash-floating-nav-btn {
          display: none;
          position: fixed;
          bottom: calc(1.25rem + env(safe-area-inset-bottom, 0px));
          left: calc(1.25rem + env(safe-area-inset-left, 0px));
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: linear-gradient(
            135deg,
            color-mix(in srgb, var(--bg-sidebar, #1E1430) 94%, transparent) 0%,
            color-mix(in srgb, var(--bg-sidebar, #140E22) 86%, #0B0714) 100%
          );
          border: 1px solid color-mix(in srgb, var(--primary, #8B5CF6) 36%, rgba(139, 92, 246, 0.35));
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.44), 0 0 14px rgba(139, 92, 246, 0.24);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          color: var(--sidebar-text, #FFFFFF);
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 940;
          touch-action: manipulation;
          -webkit-tap-highlight-color: transparent;
          transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease, opacity 0.2s ease;
          animation: navFabFloatIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes navFabFloatIn {
          from {
            opacity: 0;
            transform: scale(0.84) translateY(10px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }

        .kampuskash-floating-nav-btn:hover {
          transform: scale(1.06) translateY(-2px);
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 20px rgba(139, 92, 246, 0.38);
          border-color: color-mix(in srgb, var(--primary, #A855F7) 55%, rgba(168, 85, 247, 0.45));
        }

        .kampuskash-floating-nav-btn:active {
          transform: scale(0.92);
        }

        @media (max-width: 900px) {
          /* Mirrors the floating AI button on the bottom-right, positioned cleanly above the bottom nav bar */
          .kampuskash-floating-nav-btn {
            display: flex;
            bottom: calc(var(--mobile-nav-height, 66px) + 0.9rem + env(safe-area-inset-bottom, 0px));
            left: max(0.85rem, env(safe-area-inset-left, 0.85rem));
            width: 46px;
            height: 46px;
            z-index: 940;
          }
        }
      `}</style>
    </button>
  );
}
