import React from 'react';
import vibrantPurpleSpaceBg from '../assets/lumina/vibrant-purple-space-bg.png';

/**
 * LuminaSpaceScreen — Responsive React + Tailwind component built from Figma
 * File: Lumina Application (Gj5uUnChZBU5TeXcBG5e0W)
 * Frame: iPhone 18 Pro - 7 (node-id 32:41, 414x901)
 * Layer: Vibrant Purple Space Adventure Background 1 (node-id 32:42)
 *
 * Uses Tailwind utility classes (and scoped CSS fallbacks so it also renders
 * accurately in projects without Tailwind installed).
 */
export default function LuminaSpaceScreen({
  children,
  framed = false,
  className = ''
}) {
  return (
    <div
      data-node-id="32:41"
      data-name="iPhone 18 Pro - 7"
      className={[
        'lumina-space-screen relative w-full min-h-[100dvh] overflow-hidden bg-[#160542]',
        framed
          ? 'mx-auto max-w-[414px] sm:my-6 sm:min-h-[901px] sm:rounded-[36px] sm:shadow-2xl'
          : '',
        className
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Background artwork layer (node-id 32:42) */}
      <div
        data-node-id="32:42"
        data-name="Vibrant Purple Space Adventure Background 1"
        className="lumina-space-bg-layer absolute inset-0 w-full h-full pointer-events-none select-none"
        aria-hidden="true"
      >
        <img
          src={vibrantPurpleSpaceBg}
          alt=""
          className="lumina-space-bg-img absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
      </div>

      {/* Responsive safe-area content slot */}
      <div className="lumina-space-content relative z-10 flex min-h-[100dvh] w-full flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] sm:px-6">
        {children}
      </div>

      <style>{`
        .lumina-space-screen {
          position: relative;
          width: 100%;
          min-height: 100dvh;
          overflow: hidden;
          background-color: #160542;
        }
        .lumina-space-bg-layer {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          pointer-events: none;
          user-select: none;
        }
        .lumina-space-bg-img {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center;
          pointer-events: none;
        }
        .lumina-space-content {
          position: relative;
          z-index: 10;
          display: flex;
          flex-direction: column;
          width: 100%;
          min-height: 100dvh;
          box-sizing: border-box;
          padding-top: env(safe-area-inset-top, 0px);
          padding-bottom: env(safe-area-inset-bottom, 0px);
          padding-left: max(1rem, env(safe-area-inset-left, 0px));
          padding-right: max(1rem, env(safe-area-inset-right, 0px));
        }
      `}</style>
    </div>
  );
}
