import React from 'react';
import { Utensils, Flame, Receipt } from 'lucide-react';

const KASH_SUGGESTED_PROMPTS = [
  {
    label: 'Can I afford dinner tonight?',
    prompt: 'Can I afford dinner tonight?',
    Icon: Utensils
  },
  {
    label: 'Roast my spending this week',
    prompt: 'Roast my spending this week',
    Icon: Flame
  },
  {
    label: 'Log a RM12 lunch expense',
    prompt: 'Log a RM12 lunch expense',
    Icon: Receipt
  }
];

export default function SuggestedQuestions({ onSelectQuestion, disabled = false }) {
  return (
    <div
      className="kash-suggested-prompts"
      role="group"
      aria-label="Suggested prompts for Kash"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.15rem',
        width: '100%',
        maxWidth: '520px',
        margin: '0 auto',
        padding: '0.25rem 0.75rem 0.35rem',
        flexShrink: 0,
        boxSizing: 'border-box'
      }}
    >
      {KASH_SUGGESTED_PROMPTS.map(({ label, prompt, Icon }) => (
        <button
          key={label}
          type="button"
          onClick={() => onSelectQuestion(prompt)}
          disabled={disabled}
          className="kash-suggestion-row"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            width: '100%',
            padding: '0.62rem 0.85rem',
            borderRadius: '14px',
            background: 'transparent',
            border: 'none',
            color: '#E4E4E7',
            fontSize: '0.9rem',
            fontWeight: 500,
            textAlign: 'left',
            cursor: disabled ? 'not-allowed' : 'pointer',
            transition: 'background 0.16s ease, color 0.16s ease, transform 0.14s ease',
            opacity: disabled ? 0.5 : 1,
            minHeight: '42px',
            boxSizing: 'border-box'
          }}
        >
          <Icon
            size={17}
            strokeWidth={1.6}
            style={{ color: '#A78BFA', flexShrink: 0, opacity: 0.9 }}
          />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}
