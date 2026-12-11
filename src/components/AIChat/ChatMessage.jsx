import React, { useState, useMemo } from 'react';
import { Copy, Check } from 'lucide-react';
import ActionConfirmationCard from './ActionConfirmationCard';
import KashAIIcon from './KashAIIcon';
import UserAvatar from '../UserAvatar';
import { extractAndStripActionBlocks, toClientConfirmationAction } from '../../utils/aiActionParser';
import { sanitizeMarkdownOutput, isSafeMarkdownUrl } from '../../utils/aiSecurity';

function formatTimestamp(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

/**
 * Sanitize sensitive tokens, JWTs, Groq/Gemini API keys, reasoning tags, base64 strings,
 * and stray LaTeX math syntax from display so responses stay clean and readable on mobile.
 */
function sanitizeChatText(str) {
  if (!str || typeof str !== 'string') return '';
  return sanitizeMarkdownOutput(str)
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, '')
    .replace(/<function[\s\S]*?<\/function>/gi, '')
    .replace(/```action[\s\S]*?```/gi, '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(/gsk_[a-zA-Z0-9_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/AIza[0-9A-Za-z-_]{20,50}/g, '[REDACTED_API_KEY]')
    .replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[a-zA-Z0-9+/=]{40,}/gi, '[IMAGE]')
    .replace(/[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}/g, '[REDACTED_TOKEN]')
    // Clean any accidental LaTeX math formatting into plain readable text
    .replace(/\\\[([\s\S]*?)\\\]/g, '$1')
    .replace(/\\\(([\s\S]*?)\\\)/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\textbf\{([^}]*)\}/g, '**$1**')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 / $2')
    .replace(/\\times/g, 'x')
    .replace(/\\div/g, '/')
    .replace(/\\approx/g, '≈')
    .replace(/\\pm/g, '±')
    .replace(/\\cdot/g, 'x')
    .replace(/\\%/g, '%')
    .replace(/\\,/g, ' ')
    .trim();
}

/**
 * Lightweight safe markdown renderer for chat bubbles
 * Formats: headers (###), bold (**), bullet points (- / *), code blocks, and paragraph spacing.
 * Ensures long unbroken strings wrap safely and code blocks scroll horizontally without breaking bubble layout.
 */
function renderMarkdownContent(text) {
  if (!text) return null;

  const lines = text.split('\n');
  const elements = [];
  let currentList = [];
  let listType = null;
  let inCodeBlock = false;
  let codeLines = [];
  let codeLang = '';

  const flushList = (key) => {
    if (currentList.length > 0) {
      if (listType === 'ol') {
        elements.push(
          <ol
            key={`ol-${key}`}
            style={{
              paddingLeft: '1.25rem',
              margin: '0.4rem 0',
              maxWidth: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word'
            }}
          >
            {currentList.map((item, idx) => (
              <li
                key={idx}
                style={{
                  marginBottom: '0.25rem',
                  fontSize: '0.92rem',
                  lineHeight: 1.55,
                  maxWidth: '100%',
                  minWidth: 0,
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word'
                }}
              >
                {renderInlineFormatting(item)}
              </li>
            ))}
          </ol>
        );
      } else {
        elements.push(
          <ul
            key={`ul-${key}`}
            style={{
              paddingLeft: '1.25rem',
              margin: '0.4rem 0',
              maxWidth: '100%',
              minWidth: 0,
              boxSizing: 'border-box',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word'
            }}
          >
            {currentList.map((item, idx) => (
              <li
                key={idx}
                style={{
                  marginBottom: '0.25rem',
                  fontSize: '0.92rem',
                  lineHeight: 1.55,
                  maxWidth: '100%',
                  minWidth: 0,
                  overflowWrap: 'anywhere',
                  wordBreak: 'break-word'
                }}
              >
                {renderInlineFormatting(item)}
              </li>
            ))}
          </ul>
        );
      }
      currentList = [];
      listType = null;
    }
  };

  const flushCodeBlock = (key) => {
    if (codeLines.length > 0 || inCodeBlock) {
      elements.push(
        <div
          key={`codeblock-wrap-${key}`}
          style={{
            margin: '0.65rem 0',
            borderRadius: '8px',
            overflow: 'hidden',
            background: 'rgba(0, 0, 0, 0.45)',
            border: '1px solid var(--border-light)',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box'
          }}
        >
          {codeLang && (
            <div
              style={{
                fontSize: '0.68rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                padding: '0.25rem 0.75rem',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(0, 0, 0, 0.25)',
                fontFamily: 'monospace'
              }}
            >
              {codeLang}
            </div>
          )}
          <pre
            style={{
              margin: 0,
              padding: '0.75rem 1rem',
              overflowX: 'auto',
              maxWidth: '100%',
              boxSizing: 'border-box',
              minWidth: 0,
              fontSize: '0.82rem',
              lineHeight: 1.5,
              color: 'var(--text-main)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
              whiteSpace: 'pre'
            }}
          >
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      codeLines = [];
      codeLang = '';
      inCodeBlock = false;
    }
  };

  lines.forEach((line, idx) => {
    const trimmed = line.trim();

    // Code block toggle (```)
    if (trimmed.startsWith('```')) {
      flushList(idx);
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLines = [];
        codeLang = trimmed.slice(3).trim();
      } else {
        flushCodeBlock(idx);
      }
      return;
    }

    // Inside code block: preserve exact code line
    if (inCodeBlock) {
      codeLines.push(line);
      return;
    }

    // Empty line
    if (!trimmed) {
      flushList(idx);
      return;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      flushList(idx);
      elements.push(
        <div
          key={`quote-${idx}`}
          style={{
            borderLeft: '3px solid var(--primary)',
            paddingLeft: '0.75rem',
            margin: '0.5rem 0',
            color: 'var(--text-muted)',
            fontStyle: 'italic',
            fontSize: '0.88rem',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word'
          }}
        >
          {renderInlineFormatting(trimmed.replace(/^>\s*/, ''))}
        </div>
      );
      return;
    }

    // Horizontal rule (---, ***, ___)
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushList(idx);
      elements.push(
        <hr
          key={`hr-${idx}`}
          style={{
            border: 'none',
            borderTop: '1px solid var(--border-light)',
            margin: '0.65rem 0',
            opacity: 0.7
          }}
        />
      );
      return;
    }

    // Markdown table rows (convert cleanly to bullet/label lines so raw "|" never appears)
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      // Skip table separator lines like |---|---|
      if (/^\|[\s:|-]+\|$/.test(trimmed)) {
        return;
      }
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      if (cells.length > 0) {
        if (listType !== 'ul') flushList(idx);
        listType = 'ul';
        const formattedRow =
          cells.length >= 2
            ? `**${cells[0]}:** ${cells.slice(1).join(' — ')}`
            : cells[0];
        currentList.push(formattedRow);
      }
      return;
    }

    // Headers (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const fontSize = level <= 2 ? '1.05rem' : level === 3 ? '0.98rem' : '0.93rem';
      elements.push(
        <h4
          key={`h-${level}-${idx}`}
          style={{
            fontSize,
            fontWeight: level <= 2 ? 800 : 700,
            margin: '0.75rem 0 0.35rem',
            color: 'var(--text-main)',
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word'
          }}
        >
          {renderInlineFormatting(headingText)}
        </h4>
      );
      return;
    }

    // Unordered List (-, *, •)
    if (/^[-*•]\s+/.test(trimmed)) {
      if (listType !== 'ul') flushList(idx);
      listType = 'ul';
      currentList.push(trimmed.replace(/^[-*•]\s+/, ''));
      return;
    }

    // Ordered List
    if (/^\d+\.\s+/.test(trimmed)) {
      if (listType !== 'ol') flushList(idx);
      listType = 'ol';
      currentList.push(trimmed.replace(/^\d+\.\s+/, ''));
      return;
    }

    // Normal paragraph
    flushList(idx);
    elements.push(
      <p
        key={`p-${idx}`}
        style={{
          margin: '0.35rem 0',
          fontSize: '0.92rem',
          lineHeight: 1.6,
          color: 'inherit',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          overflowWrap: 'anywhere',
          wordBreak: 'break-word'
        }}
      >
        {renderInlineFormatting(trimmed)}
      </p>
    );
  });

  flushList('end');
  flushCodeBlock('end');
  return elements;
}

/**
 * Handle inline markdown: safe trusted links ([label](url)), bold (**), italics (*), code (`), and currency tags.
 * Renders strictly as React nodes (never raw HTML injection); blocks javascript:, data:, and untrusted external URLs.
 */
function renderInlineFormatting(text) {
  if (!text) return '';

  // Process safe markdown links, bold, italics, and inline code
  const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*.*?\*\*|\*.*?\*|`.*?`)/g);

  return parts.map((part, index) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, rawUrl] = linkMatch;
      if (isSafeMarkdownUrl(rawUrl)) {
        const isExternal = /^https:\/\//i.test(rawUrl.trim());
        return (
          <a
            key={index}
            href={rawUrl.trim()}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            style={{
              color: 'var(--primary-light, #C4B5FD)',
              textDecoration: 'underline',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word'
            }}
          >
            {label}
          </a>
        );
      }
      return (
        <span key={index} style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
          {label}
        </span>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      const boldText = part.slice(2, -2);
      const isRM = boldText.includes('RM');
      return (
        <strong
          key={index}
          style={{
            fontWeight: 700,
            color: isRM ? 'var(--income, #10B981)' : 'var(--text-main)',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word'
          }}
        >
          {boldText}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em
          key={index}
          style={{
            fontStyle: 'italic',
            color: 'var(--text-muted)',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word'
          }}
        >
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={index}
          style={{
            background: 'rgba(0, 0, 0, 0.25)',
            padding: '0.15rem 0.4rem',
            borderRadius: '4px',
            fontSize: '0.85em',
            color: 'var(--primary-light)',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
            maxWidth: '100%',
            display: 'inline-block',
            boxSizing: 'border-box'
          }}
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return (
      <span key={index} style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
        {part}
      </span>
    );
  });
}

export default function ChatMessage({
  message,
  userAvatar,
  accounts = [],
  categories = [],
  defaultAccountId = '',
  onConfirmAction,
  onCancelAction
}) {
  const isAI = message.role === 'assistant' || message.role === 'model';
  const [copied, setCopied] = useState(false);

  // Defensively strip ALL action JSON blocks (```json, ```action, ```, or raw JSON) from AI messages
  // and gather all confirmation cards (server-registered proposedActions or legacy extracted blocks).
  const { cleanDisplayText, actionCards } = useMemo(() => {
    const rawContent = message.content || '';
    if (!isAI) {
      return { cleanDisplayText: sanitizeChatText(rawContent), actionCards: [] };
    }

    const { cleanText, actions: extractedFromText } = extractAndStripActionBlocks(rawContent);
    const sanitized = sanitizeChatText(cleanText);

    let cards = [];
    if (Array.isArray(message.proposedActions) && message.proposedActions.length > 0) {
      cards = message.proposedActions;
    } else if (message.proposedAction) {
      cards = [message.proposedAction];
    } else if (extractedFromText.length > 0) {
      const seed = String(message.timestamp || 'legacy').replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'msg';
      cards = extractedFromText.map((act, idx) => toClientConfirmationAction(act, idx, seed));
    }

    const finalDisplay = sanitized || (cards.length > 0
      ? (cards.length === 1
        ? `I've prepared this action for your review. Please confirm or cancel below.`
        : `I've prepared **${cards.length} actions** for your review. Please confirm or cancel each card below.`)
      : '');

    return { cleanDisplayText: finalDisplay, actionCards: cards };
  }, [isAI, message.content, message.proposedAction, message.proposedActions, message.timestamp]);

  const hasActions = isAI && actionCards.length > 0;

  const handleCopy = () => {
    if (!cleanDisplayText) return;
    navigator.clipboard.writeText(cleanDisplayText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: isAI ? 'row' : 'row-reverse',
        alignItems: 'flex-start',
        gap: '0.65rem',
        marginBottom: '1.25rem',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      {/* Avatar Icon */}
      {isAI ? (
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
          <KashAIIcon size={28} glow={false} decorative={true} />
        </div>
      ) : (
        <UserAvatar
          avatar={userAvatar}
          size={34}
          name="You"
          showBorder={true}
        />
      )}

      {/* Message Bubble Container */}
      <div
        style={{
          maxWidth: hasActions ? '100%' : '84%',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: isAI ? 'flex-start' : 'flex-end',
          width: hasActions ? '100%' : 'auto',
          boxSizing: 'border-box'
        }}
      >
        {/* Name / Role Label */}
        <div
          style={{
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
            marginBottom: '0.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0 0.25rem',
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          <span style={{ fontWeight: 600 }}>{isAI ? 'Kash' : 'You'}</span>
          <span>•</span>
          <span>{formatTimestamp(message.timestamp)}</span>
        </div>

        {/* Bubble */}
        <div
          className="kampuskash-chat-message-bubble"
          style={{
            position: 'relative',
            padding: isAI ? '0.7rem 0.95rem' : '0.75rem 1.05rem',
            borderRadius: '18px',
            borderTopLeftRadius: isAI ? '6px' : '18px',
            borderTopRightRadius: isAI ? '18px' : '6px',
            background: isAI
              ? 'rgba(255, 255, 255, 0.045)'
              : 'rgba(139, 92, 246, 0.22)',
            color: '#F4F4F5',
            border: isAI
              ? '1px solid rgba(255, 255, 255, 0.07)'
              : '1px solid rgba(178, 107, 250, 0.34)',
            boxShadow: 'none',
            overflowWrap: 'anywhere',
            wordBreak: 'break-word',
            maxWidth: '100%',
            minWidth: 0,
            boxSizing: 'border-box',
            width: hasActions ? '100%' : 'auto'
          }}
        >
          {isAI ? (
            <div style={{ maxWidth: '100%', minWidth: 0, overflowWrap: 'anywhere', wordBreak: 'break-word', boxSizing: 'border-box' }}>
              {renderMarkdownContent(cleanDisplayText)}
            </div>
          ) : (
            <div
              style={{
                fontSize: '0.92rem',
                lineHeight: 1.55,
                maxWidth: '100%',
                minWidth: 0,
                overflowWrap: 'anywhere',
                wordBreak: 'break-word',
                boxSizing: 'border-box',
                whiteSpace: 'pre-wrap'
              }}
            >
              {cleanDisplayText}
            </div>
          )}

          {/* Copy Button for AI replies */}
          {isAI && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                marginTop: '0.5rem',
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                paddingTop: '0.35rem'
              }}
            >
              <button
                onClick={handleCopy}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.72rem',
                  padding: '0.2rem 0.4rem',
                  borderRadius: '4px',
                  transition: 'color 0.15s ease'
                }}
                title="Copy response"
              >
                {copied ? <Check size={12} color="var(--income)" /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Action Confirmation Cards (supports 1 or multiple actions per AI reply) */}
        {hasActions && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {actionCards.map((act, idx) => (
              <ActionConfirmationCard
                key={act.actionId || act.id || `act-card-${idx}`}
                action={act}
                accounts={accounts}
                categories={categories}
                defaultAccountId={defaultAccountId}
                onConfirm={onConfirmAction}
                onCancel={onCancelAction}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

