import React, { useState, useRef, useEffect } from 'react';
import { Plus, ArrowUp, Receipt, Wallet, Camera } from 'lucide-react';
import KashAIIcon from './KashAIIcon';
import { MAX_AI_CHAT_CHARS, sanitizeAIChatInput } from '../../utils/aiSecurity';

const MAX_CHARS = MAX_AI_CHAT_CHARS;

export default function ChatInput({
  onSendMessage,
  onOpenAddTransaction,
  onUploadReceipt,
  isLoading = false,
  isScanningReceipt = false,
  onInputFocus,
  onInputBlur
}) {
  const [text, setText] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useState(false);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const menuContainerRef = useRef(null);

  // Auto-resize single-line textarea smoothly up to 110px
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 110)}px`;
    }
  }, [text]);

  // Close `+` quick-action menu on outside tap
  useEffect(() => {
    if (!isQuickMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target)) {
        setIsQuickMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isQuickMenuOpen]);

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const cleaned = sanitizeAIChatInput(text, MAX_CHARS);
    if (!cleaned || isLoading || isScanningReceipt) return;

    onSendMessage(cleaned);
    setText('');
    setIsQuickMenuOpen(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    const isTouch = typeof window !== 'undefined' && (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches
    );

    if (e.key === 'Enter' && !e.shiftKey) {
      if (!isTouch) {
        e.preventDefault();
        handleSubmit(e);
      }
    }
  };

  const handleReceiptChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setIsQuickMenuOpen(false);
    if (file && typeof onUploadReceipt === 'function') {
      onUploadReceipt(file);
    }
  };

  const handlePrefill = (prefix) => {
    setIsQuickMenuOpen(false);
    setText(prefix);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const hasText = Boolean(text.trim());
  const isOverLimit = text.length > MAX_CHARS;
  const showCharCounter = text.length > 800;
  const busy = isLoading || isScanningReceipt;

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        width: '100%',
        maxWidth: '680px',
        margin: '0 auto'
      }}
    >
      {/* Hidden receipt file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleReceiptChange}
        style={{ display: 'none' }}
        aria-hidden="true"
      />

      {/* Quick Actions Popover above `+` button */}
      <div ref={menuContainerRef} style={{ position: 'relative', width: '100%' }}>
        {isQuickMenuOpen && (
          <div
            role="menu"
            aria-label="Quick actions"
            className="kash-quick-menu"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 10px)',
              left: 0,
              minWidth: '210px',
              padding: '0.35rem',
              borderRadius: '18px',
              background: 'rgba(18, 16, 26, 0.94)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.65)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.15rem',
              zIndex: 40
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsQuickMenuOpen(false);
                if (typeof onOpenAddTransaction === 'function') {
                  onOpenAddTransaction();
                } else {
                  handlePrefill('Log an expense of RM');
                }
              }}
              className="kash-quick-menu-item"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '12px',
                border: 'none',
                background: 'transparent',
                color: '#F4F4F5',
                fontSize: '0.84rem',
                fontWeight: 500,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <Receipt size={16} strokeWidth={1.7} color="#C084FC" />
              <span>Log an expense</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => fileInputRef.current?.click()}
              className="kash-quick-menu-item"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '12px',
                border: 'none',
                background: 'transparent',
                color: '#F4F4F5',
                fontSize: '0.84rem',
                fontWeight: 500,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <Camera size={16} strokeWidth={1.7} color="#818CF8" />
              <span>Upload receipt photo</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handlePrefill('Create a monthly Food budget of RM')}
              className="kash-quick-menu-item"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.6rem 0.75rem',
                borderRadius: '12px',
                border: 'none',
                background: 'transparent',
                color: '#F4F4F5',
                fontSize: '0.84rem',
                fontWeight: 500,
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <Wallet size={16} strokeWidth={1.7} color="#34D399" />
              <span>Set a monthly budget</span>
            </button>
          </div>
        )}

        {/* Floating Rounded-Full Translucent Pill Bar */}
        <div
          className="kash-pill-input-bar"
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '0.45rem',
            width: '100%',
            background: 'rgba(20, 18, 28, 0.82)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: isFocused
              ? '1px solid rgba(178, 107, 250, 0.48)'
              : '1px solid rgba(255, 255, 255, 0.11)',
            borderRadius: '28px',
            padding: '0.35rem 0.4rem 0.35rem 0.4rem',
            minHeight: '50px',
            boxShadow: isFocused
              ? '0 8px 30px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(178, 107, 250, 0.22)'
              : '0 8px 28px rgba(0, 0, 0, 0.45)',
            transition: 'border-color 0.18s ease, box-shadow 0.18s ease',
            boxSizing: 'border-box'
          }}
        >
          {/* Left `+` Quick Action Button */}
          <button
            type="button"
            onClick={() => setIsQuickMenuOpen((prev) => !prev)}
            disabled={busy}
            aria-label="Quick actions"
            aria-expanded={isQuickMenuOpen}
            title="Quick actions (Log expense or upload receipt)"
            className="kash-input-plus-btn"
            style={{
              width: '38px',
              height: '38px',
              minWidth: '38px',
              minHeight: '38px',
              borderRadius: '50%',
              border: 'none',
              background: isQuickMenuOpen ? 'rgba(178, 107, 250, 0.22)' : 'rgba(255, 255, 255, 0.06)',
              color: isQuickMenuOpen ? '#E9D5FF' : '#D4D4D8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: busy ? 'not-allowed' : 'pointer',
              flexShrink: 0,
              transition: 'background 0.15s ease, transform 0.18s ease',
              transform: isQuickMenuOpen ? 'rotate(45deg)' : 'rotate(0deg)'
            }}
          >
            <Plus size={19} strokeWidth={2} />
          </button>

          {/* Center Input */}
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS + 50))}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              setIsFocused(true);
              if (typeof onInputFocus === 'function') onInputFocus();
            }}
            onBlur={() => {
              setIsFocused(false);
              if (typeof onInputBlur === 'function') onInputBlur();
            }}
            placeholder={isScanningReceipt ? 'Scanning receipt...' : 'Ask Kash'}
            aria-label="Ask Kash"
            disabled={busy}
            rows={1}
            style={{
              flex: 1,
              width: '100%',
              minWidth: 0,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              resize: 'none',
              color: '#F4F4F5',
              fontSize: '16px',
              lineHeight: 1.4,
              fontFamily: 'inherit',
              maxHeight: '110px',
              padding: '0.45rem 0.25rem',
              margin: 0
            }}
          />

          {/* Right Circular Send / Sparkle Action Button */}
          <button
            type="submit"
            disabled={!hasText || busy || isOverLimit}
            className="kash-input-send-btn"
            style={{
              width: '38px',
              height: '38px',
              minWidth: '38px',
              minHeight: '38px',
              padding: 0,
              borderRadius: '50%',
              border: 'none',
              background: hasText && !busy && !isOverLimit
                ? 'linear-gradient(135deg, #C084FC 0%, #818CF8 100%)'
                : 'rgba(255, 255, 255, 0.06)',
              color: hasText && !busy && !isOverLimit ? '#09090B' : '#71717A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              cursor: (!hasText || busy || isOverLimit) ? 'default' : 'pointer',
              transition: 'background 0.16s ease, color 0.16s ease, transform 0.14s ease'
            }}
            title={hasText ? 'Send to Kash' : 'Type a message to ask Kash'}
            aria-label="Send message to Kash"
          >
            {hasText ? <ArrowUp size={19} strokeWidth={2.3} /> : <KashAIIcon size={22} glow={false} decorative={true} />}
          </button>
        </div>
      </div>

      {showCharCounter && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '0 0.75rem',
            fontSize: '0.7rem',
            color: isOverLimit ? 'var(--expense)' : '#71717A',
            fontWeight: 600
          }}
        >
          {text.length}/{MAX_CHARS}
        </div>
      )}
    </form>
  );
}
