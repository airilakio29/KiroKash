import React from 'react';
import { MessageSquare, BarChart3, FileSpreadsheet } from 'lucide-react';

const KASH_TABS = [
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'insights', label: 'Insights', Icon: BarChart3 },
  { id: 'report', label: 'Report', Icon: FileSpreadsheet }
];

/**
 * Compact, thumb-friendly floating pill segmented toggle for switching
 * between Chat, Insights, and Report directly above the input bar.
 */
export default function KashTabPill({ activeTab, onChangeTab }) {
  if (typeof onChangeTab !== 'function') return null;

  return (
    <div
      className="kash-tab-pill-wrap"
      style={{
        display: 'flex',
        justifyContent: 'center',
        width: '100%',
        padding: '0.2rem 0.75rem 0.45rem',
        boxSizing: 'border-box',
        flexShrink: 0
      }}
    >
      <div
        role="tablist"
        aria-label="Kash workspace mode"
        className="kash-tab-pill"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.18rem',
          padding: '3px',
          borderRadius: '999px',
          background: 'rgba(18, 16, 26, 0.78)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          border: '1px solid rgba(255, 255, 255, 0.09)',
          boxShadow: '0 6px 24px rgba(0, 0, 0, 0.45)'
        }}
      >
        {KASH_TABS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeTab(id)}
              className={`kash-tab-pill-btn ${isActive ? 'is-active' : ''}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.38rem 0.85rem',
                minHeight: '32px',
                borderRadius: '999px',
                border: 'none',
                background: isActive ? 'rgba(168, 85, 247, 0.24)' : 'transparent',
                color: isActive ? '#F5F0FF' : '#A1A1AA',
                fontSize: '0.78rem',
                fontWeight: isActive ? 700 : 500,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'background 0.18s ease, color 0.18s ease'
              }}
            >
              <Icon size={13} strokeWidth={isActive ? 2.1 : 1.7} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
