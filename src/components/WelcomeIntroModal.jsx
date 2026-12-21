import React, { useState, useEffect } from 'react';
import {
  Wallet,
  Compass,
  ArrowRight,
  ChevronLeft,
  CheckCircle2
} from 'lucide-react';
import KashLogo from './KashLogo';
import KashAIIcon from './AIChat/KashAIIcon';
import { AnimatedModal } from './AnimatedOverlay';

/**
 * KampusKash 3-Screen Welcome Introduction
 * Shown to first-time students or during tutorial replay:
 * 1. Track Your Duit & Budgets
 * 2. Fast Logging (Scan Receipt, Import Statement, Kash Chat)
 * 3. Campus & Social (Connect, Spot Jimat, Explore)
 * Includes Skip, Next, Back, and Start Tour controls.
 */
export default function WelcomeIntroModal({ isOpen, onComplete, onSkip }) {
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCurrentSlide(0);
    }
  }, [isOpen]);

  const slides = [
    {
      step: 1,
      title: 'Track Your Duit & Budgets',
      subtitle: 'One workspace for every ringgit on campus',
      description:
        "Keep tabs on Maybank, Touch 'n Go, and Cash in Ringgit Malaysia, set monthly category caps, and check Spending by Category in Reports before your allowance runs low.",
      icon: Wallet,
      isBrandIcon: false,
      badge: 'Slide 1 of 3',
      highlights: [
        'Live balances across bank accounts, e-wallets, and cash',
        'Category budgets with 80% warnings and savings goal trackers',
        'One-click printable PDF statements in your profile menu'
      ]
    },
    {
      step: 2,
      title: 'Log Expenses in Seconds',
      subtitle: 'Scan receipts, import statements, or chat with Kash',
      description:
        'Skip tedious typing after makan or grocery runs. Snap a receipt, upload a bank statement, or just tell Kash what you spent to log transactions and review monthly reports.',
      icon: KashAIIcon,
      isBrandIcon: true,
      badge: 'Slide 2 of 3',
      highlights: [
        'Scan Receipt auto-fills merchant, date, and total from a photo',
        'Import Statement uploads bank PDFs and CSVs in bulk',
        'Kash AI logs spending by chat, builds insights, and saves chat history'
      ]
    },
    {
      step: 3,
      title: 'Explore Campus & Connect',
      subtitle: 'Spot Jimat deals, live campus map, and student friends',
      description:
        'Find port makan murah, thrift gems, and study spots on Spot Jimat, check nearby cafés and mamak on the live Explore map, and stay connected with campus friends.',
      icon: Compass,
      isBrandIcon: false,
      badge: 'Slide 3 of 3',
      highlights: [
        'Connect & Messages: friends, groups, savings challenges, leaderboards & real-time chat',
        'Spot Jimat: campus feed for cheap food, thrift, study spots & student discounts',
        'Explore: campus map with cafés, restaurants, mamak & live location'
      ]
    }
  ];

  const current = slides[currentSlide];
  const Icon = current.icon;
  const isLast = currentSlide === slides.length - 1;

  const handleNext = () => {
    if (isLast) {
      if (onComplete) onComplete();
    } else {
      setCurrentSlide((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentSlide > 0) {
      setCurrentSlide((prev) => prev - 1);
    }
  };

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onSkip || onComplete}
      closeOnBackdropClick={false}
      ariaLabel="Welcome Introduction"
      mobileVariant="scale"
      backdropStyle={{
        zIndex: 99998,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'max(0.75rem, env(safe-area-inset-top, 0px)) 0.75rem max(0.75rem, env(safe-area-inset-bottom, 0px))',
        background: 'var(--scrim, rgba(10, 8, 20, 0.78))',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        touchAction: 'pan-y',
        overscrollBehavior: 'contain'
      }}
      contentClassName="modal-content welcome-intro-card"
      contentStyle={{
        padding: 0,
        background: 'transparent',
        boxShadow: 'none',
        maxWidth: '520px',
        maxHeight: 'calc(100dvh - 1.5rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
        overflow: 'visible',
        display: 'flex',
        flexDirection: 'column',
        margin: 'auto 0'
      }}
    >
      <div
        className="welcome-intro-surface"
        style={{
          width: '100%',
          maxWidth: '560px',
          maxHeight: 'calc(100dvh - 1.5rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
          background: 'var(--surface-solid, var(--bg-card))',
          border: '1px solid var(--border-light)',
          borderRadius: '20px',
          boxShadow: 'var(--shadow-modal)',
          color: 'var(--text-main)',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          touchAction: 'pan-y'
        }}
      >
        {/* Top Header: Logo + Skip Button (always reachable) */}
        <div className="welcome-intro-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <KashLogo size={36} showWordmark={true} glow={true} />

          <button
            type="button"
            onClick={onSkip}
            className="btn btn-secondary"
            style={{
              padding: '0.38rem 0.9rem',
              minHeight: '36px',
              fontSize: '0.8rem',
              fontWeight: 600,
              borderRadius: '20px',
              border: '1px solid var(--border-light)'
            }}
            aria-label="Skip introduction"
          >
            Skip Intro
          </button>
        </div>

        {/* Step Progress Bars */}
        <div className="welcome-intro-progress" style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
          {slides.map((s, idx) => (
            <div
              key={s.step}
              style={{
                flex: 1,
                height: '4px',
                borderRadius: '999px',
                background: idx <= currentSlide ? 'var(--primary)' : 'var(--bg-card-subtle)',
                transition: 'background 0.3s ease'
              }}
            />
          ))}
        </div>

        {/* Scrollable Slide Content */}
        <div
          key={current.step}
          className="welcome-intro-scroll-body"
          style={{
            flex: '1 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
            touchAction: 'pan-y',
            animation: 'slideFadeIn 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards'
          }}
        >
          {/* Icon Badge */}
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '16px',
              background: 'color-mix(in srgb, var(--primary) 16%, transparent)',
              border: '1px solid color-mix(in srgb, var(--primary) 34%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-fg, var(--primary))',
              marginBottom: '1rem'
            }}
          >
            {current.isBrandIcon ? (
              <Icon size={28} glow={false} decorative={true} />
            ) : (
              <Icon size={26} aria-hidden="true" />
            )}
          </div>

          <div
            style={{
              display: 'inline-block',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--accent-fg, var(--primary))',
              background: 'color-mix(in srgb, var(--primary) 16%, transparent)',
              padding: '0.2rem 0.6rem',
              borderRadius: '6px',
              marginBottom: '0.6rem'
            }}
          >
            {current.badge}
          </div>

          <h3
            style={{
              fontFamily: 'var(--font-sans)',
              fontSize: '1.42rem',
              fontWeight: 800,
              margin: '0 0 0.3rem',
              color: 'var(--text-main)'
            }}
          >
            {current.title}
          </h3>

          <div
            style={{
              fontSize: '0.9rem',
              fontWeight: 600,
              color: 'var(--accent-fg, var(--primary))',
              marginBottom: '0.7rem'
            }}
          >
            {current.subtitle}
          </div>

          <p
            style={{
              fontSize: '0.88rem',
              color: 'var(--text-muted)',
              lineHeight: 1.58,
              marginBottom: '1.15rem'
            }}
          >
            {current.description}
          </p>

          {/* Highlights List */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              background: 'var(--bg-card-subtle)',
              padding: '0.85rem 1rem',
              borderRadius: '12px',
              border: '1px solid var(--border-light)',
              marginBottom: '1.5rem'
            }}
          >
            {current.highlights.map((h, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: '0.83rem', color: 'var(--text-main)', lineHeight: 1.45 }}>
                <CheckCircle2 size={15} color="var(--accent-fg, var(--primary))" style={{ flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
                <span>{h}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Action Controls: Back, Next, Start Tour (pinned & always reachable) */}
        <div
          className="welcome-intro-footer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            borderTop: '1px solid var(--border-light)'
          }}
        >
          {currentSlide > 0 ? (
            <button
              type="button"
              onClick={handleBack}
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.55rem 1rem',
                minHeight: '42px',
                fontSize: '0.86rem'
              }}
            >
              <ChevronLeft size={16} aria-hidden="true" /> Back
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNext}
            className="btn btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: isLast ? '0.62rem 1.35rem' : '0.58rem 1.2rem',
              minHeight: '42px',
              fontSize: '0.9rem',
              fontWeight: 700,
              borderRadius: '10px'
            }}
          >
            {isLast ? (
              <>
                Start Tour <ArrowRight size={16} aria-hidden="true" />
              </>
            ) : (
              <>
                Next <ArrowRight size={16} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>

      <style>{`
        .welcome-intro-surface {
          padding: 1.75rem;
          max-height: calc(100vh - 1.5rem);
          max-height: calc(100dvh - 1.5rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
        }
        .welcome-intro-header {
          margin-bottom: 1.15rem;
        }
        .welcome-intro-progress {
          margin-bottom: 1.15rem;
        }
        .welcome-intro-scroll-body {
          padding-right: 2px;
        }
        .welcome-intro-footer {
          margin-top: 0.75rem;
          padding-top: 0.85rem;
        }
        @media (max-width: 640px) {
          .welcome-intro-surface {
            padding: 1.15rem 1.1rem;
            border-radius: 18px;
          }
          .welcome-intro-header {
            margin-bottom: 0.85rem;
          }
          .welcome-intro-progress {
            margin-bottom: 0.9rem;
          }
          .welcome-intro-footer {
            margin-top: 0.65rem;
            padding-top: 0.75rem;
          }
        }
        @keyframes slideFadeIn {
          from {
            opacity: 0;
            transform: translateX(10px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .welcome-intro-card * {
            animation: none !important;
          }
        }
      `}</style>
    </AnimatedModal>
  );
}
