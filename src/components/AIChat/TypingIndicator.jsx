import React from 'react';
import KashSparkleIcon from './KashSparkleIcon';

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
          width: '30px',
          height: '30px',
          borderRadius: '50%',
          background: 'rgba(168, 85, 247, 0.12)',
          border: '1px solid rgba(168, 85, 247, 0.24)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0
        }}
      >
        <KashSparkleIcon size={17} />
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
