import React from 'react';
import KashAIIcon from './KashAIIcon';

export default function TypingIndicator() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem',
        marginBottom: '1rem',
        animation: 'fadeIn 0.25s ease-out'
      }}
    >
      <div
        style={{
          width: '32px',
          height: '32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        <KashAIIcon size={28} glow={true} animated={true} decorative={true} />
      </div>

      <div
        style={{
          padding: '0.65rem 1rem',
          borderRadius: '18px',
          background: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem'
        }}
      >
        <span
          style={{
            fontSize: '0.82rem',
            color: '#A1A1AA',
            fontWeight: 500
          }}
        >
          Kash is thinking
        </span>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
          <span className="ai-typing-dot" style={{ animationDelay: '0ms' }} />
          <span className="ai-typing-dot" style={{ animationDelay: '180ms' }} />
          <span className="ai-typing-dot" style={{ animationDelay: '360ms' }} />
        </div>
      </div>
    </div>
  );
}
