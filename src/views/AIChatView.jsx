import React, { useState, useRef } from 'react';
import { MessageSquare, BarChart3, FileSpreadsheet, ArrowLeft } from 'lucide-react';
import ChatWindow from '../components/AIChat/ChatWindow';
import FinancialInsightsDashboard from '../components/AIChat/FinancialInsightsDashboard';
import MonthlyReportView from '../components/AIChat/MonthlyReportView';
import { useVisualViewport, useIosBodyScrollLock } from '../hooks/useVisualViewport';

export default function AIChatView({ onBack }) {
  const [activeTab, setActiveTab] = useState('chat'); // 'chat' | 'insights' | 'report'
  const shellRef = useRef(null);
  const { isMobileViewport } = useVisualViewport({
    targetRef: shellRef,
    enabled: true
  });

  // Lock background page scroll while AI Assistant is full-screen on mobile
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
        background: 'var(--bg-card)',
        boxSizing: 'border-box'
      }
    : {
        height: 'calc(100dvh - 180px - env(safe-area-inset-bottom, 0px))',
        minHeight: '440px',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 'var(--radius-lg, 16px)',
        overflow: 'hidden',
        border: '1px solid var(--border-light)',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.25)',
        background: 'var(--bg-card)'
      };

  return (
    <div
      ref={shellRef}
      className="ai-chat-page-shell"
      style={shellStyle}
    >
      {/* Top Segmented Navigation Bar */}
      <div
        className="ai-chat-top-nav"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'nowrap',
          gap: '0.5rem',
          padding: isMobileViewport
            ? 'max(0.5rem, env(safe-area-inset-top, 0px)) 0.75rem 0.5rem'
            : '0.55rem 0.85rem',
          background: 'var(--bg-card-subtle)',
          borderBottom: '1px solid var(--border-light)',
          flexShrink: 0,
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          overflow: 'hidden',
          touchAction: 'none'
        }}
      >
        <div
          className="ai-chat-top-tabs"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            minWidth: 0,
            flex: '0 1 auto',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="ai-mobile-back-btn"
              aria-label="Back to Dashboard"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                border: '1px solid var(--border-light)',
                background: 'var(--bg-card)',
                color: 'var(--text-main)',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <button
            onClick={() => setActiveTab('chat')}
            style={{
              padding: '0.45rem 0.8rem',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'chat' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'chat' ? 'var(--text-on-primary, #FFFFFF)' : 'var(--text-muted)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'background 0.2s ease, color 0.2s ease'
            }}
          >
            <MessageSquare size={15} />
            <span>AI Chat</span>
          </button>

          <button
            onClick={() => setActiveTab('insights')}
            style={{
              padding: '0.45rem 0.8rem',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'insights' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'insights' ? 'var(--text-on-primary, #FFFFFF)' : 'var(--text-muted)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'background 0.2s ease, color 0.2s ease'
            }}
          >
            <BarChart3 size={15} />
            <span>Insights</span>
          </button>

          <button
            onClick={() => setActiveTab('report')}
            style={{
              padding: '0.45rem 0.8rem',
              borderRadius: '10px',
              border: 'none',
              background: activeTab === 'report' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'report' ? 'var(--text-on-primary, #FFFFFF)' : 'var(--text-muted)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'background 0.2s ease, color 0.2s ease'
            }}
          >
            <FileSpreadsheet size={15} />
            <span>Report & PDF</span>
          </button>
        </div>

        <div
          className="hidden-on-mobile ai-suite-subtitle"
          style={{
            fontSize: '0.74rem',
            color: 'var(--text-light)',
            opacity: 0.85,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            minWidth: 0,
            flex: '0 1 auto',
            textAlign: 'right'
          }}
        >
          KampusKash Intelligence Suite • Groq LPU AI
        </div>
      </div>

      {/* Main Tab Content Area */}
      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'chat' && <ChatWindow isModal={false} />}
        {activeTab === 'insights' && (
          <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
            <FinancialInsightsDashboard />
          </div>
        )}
        {activeTab === 'report' && (
          <div style={{ flex: 1, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
            <MonthlyReportView />
          </div>
        )}
      </div>

      <style>{`
        .ai-mobile-back-btn {
          display: none;
        }
        .ai-chat-top-tabs::-webkit-scrollbar {
          display: none;
        }
        @media (max-width: 1120px) {
          .ai-suite-subtitle {
            display: none !important;
          }
        }
        @media (max-width: 768px) {
          .ai-mobile-back-btn {
            display: inline-flex !important;
          }
        }
      `}</style>
    </div>
  );
}
