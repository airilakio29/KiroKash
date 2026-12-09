import React, { useState, useRef } from 'react';
import { Menu, ArrowLeft } from 'lucide-react';
import ChatWindow from '../components/AIChat/ChatWindow';
import FinancialInsightsDashboard from '../components/AIChat/FinancialInsightsDashboard';
import MonthlyReportView from '../components/AIChat/MonthlyReportView';
import KashTabPill from '../components/AIChat/KashTabPill';
import KashAIIcon from '../components/AIChat/KashAIIcon';
import { useVisualViewport, useIosBodyScrollLock } from '../hooks/useVisualViewport';

export default function AIChatView({ onBack, onOpenMobileMenu, onOpenAddTransaction }) {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'insights' | 'report'
  const shellRef = useRef(null);
  const { isMobileViewport } = useVisualViewport({
    targetRef: shellRef,
    enabled: true
  });

  // Lock background page scroll while Kash is full-screen on mobile
  useIosBodyScrollLock(isMobileViewport);

  const shellStyle = isMobileViewport
    ? {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        width: '100%',
        height: 'var(--app-height, 100dvh)',
        maxHeight: 'var(--app-height, 100dvh)',
        minHeight: 0,
        transform: 'translate3d(0, var(--app-offset-top, 0px), 0)',
        zIndex: 1050,
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 0,
        overflow: 'hidden',
        border: 'none',
        boxShadow: 'none',
        background: '#050507',
        boxSizing: 'border-box'
      }
    : {
        height: 'calc(100dvh - 150px - env(safe-area-inset-bottom, 0px))',
        minHeight: '520px',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '22px',
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        boxShadow: '0 16px 48px rgba(0, 0, 0, 0.5)',
        background: '#050507'
      };

  return (
    <div
      ref={shellRef}
      className="ai-chat-page-shell kash-page-shell"
      style={shellStyle}
    >
      {activeTab === 'chat' ? (
        <ChatWindow
          isModal={false}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          onBack={onBack}
          onOpenMobileMenu={onOpenMobileMenu}
          onOpenAddTransaction={onOpenAddTransaction}
        />
      ) : (
        <div
          style={{
            position: 'relative',
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            background: '#050507',
            overflow: 'hidden'
          }}
        >
          {/* Ambient bottom violet/indigo glow */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse 90% 35% at 50% 106%, rgba(139, 92, 246, 0.2) 0%, rgba(79, 70, 229, 0.08) 45%, transparent 75%)',
              pointerEvents: 'none',
              zIndex: 0
            }}
          />

          {/* Minimalist Top Bar for Insights / Report */}
          <div
            className="kash-top-bar"
            style={{
              position: 'relative',
              zIndex: 3,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: isMobileViewport
                ? 'max(0.65rem, env(safe-area-inset-top, 0px)) 0.85rem 0.55rem'
                : '0.75rem 1rem 0.6rem',
              borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
              flexShrink: 0
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              {onOpenMobileMenu ? (
                <button
                  type="button"
                  onClick={onOpenMobileMenu}
                  className="kash-circle-icon-btn kash-mobile-menu-trigger"
                  aria-label="Open navigation menu"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#E4E4E7',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <Menu size={18} strokeWidth={1.8} />
                </button>
              ) : onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  className="kash-circle-icon-btn"
                  aria-label="Back"
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#E4E4E7',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <ArrowLeft size={17} strokeWidth={1.8} />
                </button>
              ) : null}

              <KashAIIcon size={24} glow={true} decorative={true} />
              <span
                style={{
                  fontFamily: 'Plus Jakarta Sans, var(--font-sans)',
                  fontWeight: 700,
                  fontSize: '1.1rem',
                  color: '#F4F4F5',
                  letterSpacing: '-0.025em'
                }}
              >
                Kash
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: '#A78BFA',
                  background: 'rgba(168, 85, 247, 0.14)',
                  border: '1px solid rgba(168, 85, 247, 0.25)',
                  padding: '0.16rem 0.55rem',
                  borderRadius: '999px'
                }}
              >
                {activeTab === 'insights' ? 'Insights' : 'Report & PDF'}
              </span>
            </div>
          </div>

          {/* Scrollable Insights / Report Body */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              paddingBottom: '0.5rem'
            }}
          >
            {activeTab === 'insights' && <FinancialInsightsDashboard />}
            {activeTab === 'report' && <MonthlyReportView />}
          </div>

          {/* Floating Centered Pill Toggle at Bottom */}
          <div
            style={{
              position: 'relative',
              zIndex: 4,
              paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom, 0px))',
              paddingTop: '0.3rem',
              background: 'linear-gradient(180deg, transparent 0%, rgba(5, 5, 7, 0.92) 35%)',
              flexShrink: 0
            }}
          >
            <KashTabPill activeTab={activeTab} onChangeTab={setActiveTab} />
          </div>

          <style>{`
            .kash-mobile-menu-trigger {
              display: none;
            }
            @media (max-width: 960px) {
              .kash-mobile-menu-trigger {
                display: inline-flex !important;
              }
            }
          `}</style>
        </div>
      )}
    </div>
  );
}
