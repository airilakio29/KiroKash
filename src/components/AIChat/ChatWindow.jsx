import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  History,
  RotateCcw,
  X,
  Maximize2,
  Minimize2,
  AlertTriangle,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFinance } from '../../context/FinanceContext';
import { auth } from '../../firebase';
import {
  AI_WELCOME_MESSAGE,
  getConversations,
  saveConversation,
  deleteConversation,
  clearAllConversations,
  sendMessageToAI,
  executeAIAction,
  cancelAIAction
} from '../../services/aiService';

import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import SuggestedQuestions from './SuggestedQuestions';
import TypingIndicator from './TypingIndicator';
import ConversationDrawer from './ConversationDrawer';
import ActionHistoryDrawer from './ActionHistoryDrawer';
import { useVisualViewport } from '../../hooks/useVisualViewport';

export default function ChatWindow({
  onClose,
  isModal = false
}) {
  const { user } = useAuth();
  const financeData = useFinance();
  const userId = user?.id;

  const [conversationId, setConversationId] = useState(() => `conv-${Date.now()}`);
  const [messages, setMessages] = useState([AI_WELCOME_MESSAGE]);
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isActionDrawerOpen, setIsActionDrawerOpen] = useState(false);
  const [error, setError] = useState(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

  const messageListRef = useRef(null);
  const messagesEndRef = useRef(null);

  // Smoothly scroll the message stream container to bottom without fighting viewport scroll
  const scrollToBottom = (smooth = true) => {
    const listEl = messageListRef.current;
    if (listEl && typeof listEl.scrollTo === 'function') {
      listEl.scrollTo({
        top: listEl.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto'
      });
    } else {
      messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
    }
  };

  const { isMobileViewport, isKeyboardOpen } = useVisualViewport({
    onViewportResize: ({ shrunk }) => {
      if (shrunk) {
        scrollToBottom(true);
      }
    }
  });

  useEffect(() => {
    if (messages.length > 1 || isLoading) {
      scrollToBottom(true);
    }
  }, [messages, isLoading]);

  // Support Escape key to close the chatbot
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Load chat history from Firestore
  useEffect(() => {
    if (!userId) return;
    let isMounted = true;
    getConversations(userId).then((list) => {
      if (isMounted) {
        setConversations(list);
      }
    }).catch(() => {});

    return () => { isMounted = false; };
  }, [userId]);

  // Start a new conversation
  const handleNewConversation = () => {
    const newId = `conv-${Date.now()}`;
    setConversationId(newId);
    setMessages([AI_WELCOME_MESSAGE]);
    setError(null);
  };

  // Select a past conversation
  const handleSelectConversation = (conv) => {
    if (!conv) return;
    setConversationId(conv.conversationId);
    setMessages(conv.messages && conv.messages.length > 0 ? conv.messages : [AI_WELCOME_MESSAGE]);
    setError(null);
  };

  // Delete single conversation
  const handleDeleteConversation = async (delId) => {
    await deleteConversation(userId, delId);
    setConversations(prev => prev.filter(c => c.conversationId !== delId));
    if (delId === conversationId) {
      handleNewConversation();
    }
  };

  // Clear all conversations
  const handleClearAll = async () => {
    await clearAllConversations(userId);
    setConversations([]);
    handleNewConversation();
  };

  // Send a user message
  const handleSendMessage = async (userText) => {
    if (!userText || !userText.trim() || isLoading) return;

    setError(null);
    const userMessageObj = {
      role: 'user',
      content: userText.trim(),
      timestamp: new Date().toISOString()
    };

    const newMessages = [...messages, userMessageObj];
    setMessages(newMessages);
    setIsLoading(true);

    try {
      const getIdTokenFn = auth?.currentUser
        ? () => auth.currentUser.getIdToken(false)
        : null;

      const response = await sendMessageToAI({
        message: userText.trim(),
        conversationId,
        history: newMessages,
        userData: {
          user,
          accounts: financeData?.accounts || [],
          transactions: financeData?.transactions || [],
          budgets: financeData?.budgets || [],
          savingsGoals: financeData?.savingsGoals || [],
          categories: financeData?.categories || []
        },
        getIdToken: getIdTokenFn
      });

      const aiMessageObj = {
        role: 'assistant',
        content: response.reply,
        proposedAction: response.proposedAction || null,
        timestamp: response.timestamp || new Date().toISOString()
      };

      const finalMessages = [...newMessages, aiMessageObj];
      setMessages(finalMessages);

      // Derive title for new conversation
      const convTitle = messages.length <= 1
        ? (userText.length > 32 ? `${userText.slice(0, 32)}...` : userText)
        : (conversations.find(c => c.conversationId === conversationId)?.title || userText.slice(0, 32));

      // Save conversation to Firestore
      if (userId) {
        const updatedConv = {
          conversationId,
          title: convTitle,
          createdAt: messages[0]?.timestamp || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: finalMessages
        };
        await saveConversation(userId, updatedConv);
        // Refresh local list
        setConversations(prev => {
          const idx = prev.findIndex(c => c.conversationId === conversationId);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = updatedConv;
            return next;
          }
          return [updatedConv, ...prev];
        });
      }

    } catch (err) {
      console.error('[AI Chat Error]', err);
      setError(err.message || 'Failed to reach AI assistant. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Confirm and Execute an AI Action Proposal (Feature 2 & 6)
  const handleConfirmAction = async (action) => {
    if (!action) return;
    const targetActionId = action.actionId || action.id;
    if (!targetActionId) {
      console.error('[Action Confirmation] Missing actionId on proposed action:', action);
      throw new Error('Missing required actionId parameter.');
    }
    const getIdTokenFn = auth?.currentUser
      ? () => auth.currentUser.getIdToken(false)
      : null;

    // 1. Call execution backend with token and complete user financial data
    const res = await executeAIAction({
      actionId: targetActionId,
      getIdToken: getIdTokenFn,
      userData: {
        user,
        accounts: financeData?.accounts || [],
        transactions: financeData?.transactions || [],
        budgets: financeData?.budgets || [],
        savingsGoals: financeData?.savingsGoals || [],
        categories: financeData?.categories || []
      }
    });

    if (!res || !res.success) {
      throw new Error(res?.error || 'Execution failed on server.');
    }

    // 2. Mark action as approved in message list
    setMessages(prev => prev.map(msg => {
      const msgActionId = msg.proposedAction?.actionId || msg.proposedAction?.id;
      if (msgActionId === targetActionId) {
        return {
          ...msg,
          proposedAction: { ...msg.proposedAction, status: 'approved' }
        };
      }
      return msg;
    }));

    // 3. Immediately synchronize local FinanceContext state so the dashboard updates
    const details = action.details || action.payload || {};
    try {
      switch (action.actionType) {
        case 'CREATE_BUDGET':
        case 'UPDATE_BUDGET':
          if (details.categoryId && details.monthlyLimit !== undefined && financeData?.upsertBudget) {
            financeData.upsertBudget(details.categoryId, Number(details.monthlyLimit));
          }
          break;
        case 'CREATE_SAVINGS_GOAL':
          if (financeData?.addSavingsGoal) {
            const targetAmount = Math.max(0, Number(details.targetAmount ?? action.amount ?? 2000));
            const currentAmount = Math.max(0, Number(details.currentAmount || 0));
            const targetDate = details.targetDate || action.date || '2027-05-31';
            const title = details.title || action.summary || 'New Phone';

            financeData.addSavingsGoal({
              title,
              targetAmount,
              targetDate,
              currentAmount
            });
          }
          break;
        case 'UPDATE_SAVINGS_GOAL':
          if (details.goalId && financeData?.updateSavingsGoal) {
            financeData.updateSavingsGoal(details.goalId, details);
          }
          break;
        case 'CREATE_TRANSACTION':
          if (financeData?.addTransaction) {
            financeData.addTransaction({
              title: details.title,
              amount: details.amount,
              type: details.type || 'expense',
              categoryId: details.categoryId,
              accountId: details.accountId || null,
              date: details.date,
              note: details.note || 'Created via KampusKash AI'
            });
          }
          break;
        case 'GENERATE_FINANCIAL_REPORT':
          if (financeData?.exportToPDF) {
            financeData.exportToPDF();
          }
          break;
        default:
          break;
      }
    } catch (syncErr) {
      console.warn('[FinanceContext Sync Warning]', syncErr);
    }

    // 4. Formulate verified natural language confirmation message per Feature 8
    let confirmText = 'Action executed and saved successfully.';
    if (action.actionType === 'CREATE_BUDGET') {
      confirmText = `Your monthly ${action.category || 'selected'} budget has been created successfully.`;
    } else if (action.actionType === 'UPDATE_BUDGET') {
      confirmText = `Your budget for ${action.category || 'selected category'} has been updated successfully to RM${Number(action.amount || details.monthlyLimit || 0).toFixed(2)}.`;
    } else if (action.actionType === 'CREATE_SAVINGS_GOAL') {
      confirmText = `Your savings goal "${details.title || 'Savings Goal'}" has been created successfully.`;
    } else if (action.actionType === 'UPDATE_SAVINGS_GOAL') {
      confirmText = `Your savings goal "${details.title || 'Savings Goal'}" has been updated successfully.`;
    } else if (action.actionType === 'CREATE_TRANSACTION') {
      confirmText = `${details.type === 'income' ? 'Income' : 'Expense'} transaction of RM${Number(action.amount || 0).toFixed(2)} for "${details.title || 'Transaction'}" has been recorded successfully.`;
    } else if (action.actionType === 'GENERATE_FINANCIAL_REPORT') {
      confirmText = 'Your financial summary report has been generated successfully and exported.';
    }

    const followUpMsg = {
      role: 'assistant',
      content: confirmText,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => {
      const updated = [...prev, followUpMsg];
      if (userId) {
        saveConversation(userId, {
          conversationId,
          title: conversations.find(c => c.conversationId === conversationId)?.title || 'Conversation',
          createdAt: messages[0]?.timestamp || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: updated
        }).catch(() => {});
      }
      return updated;
    });
  };

  // Cancel an AI Action Proposal (Feature 2 & 9)
  const handleCancelAction = async (action) => {
    if (!action) return;
    const targetActionId = action.actionId || action.id;
    if (!targetActionId) return;

    const getIdTokenFn = auth?.currentUser
      ? () => auth.currentUser.getIdToken(false)
      : null;

    try {
      await cancelAIAction({
        actionId: targetActionId,
        getIdToken: getIdTokenFn
      });
    } catch (e) {
      console.warn('Failed to register cancellation on backend:', e);
    }

    setMessages(prev => prev.map(msg => {
      const msgActionId = msg.proposedAction?.actionId || msg.proposedAction?.id;
      if (msgActionId === targetActionId) {
        return {
          ...msg,
          proposedAction: { ...msg.proposedAction, status: 'cancelled' }
        };
      }
      return msg;
    }));

    const followUpMsg = {
      role: 'assistant',
      content: 'The proposed action has been cancelled.',
      timestamp: new Date().toISOString()
    };

    setMessages(prev => {
      const updated = [...prev, followUpMsg];
      if (userId) {
        saveConversation(userId, {
          conversationId,
          title: conversations.find(c => c.conversationId === conversationId)?.title || 'Conversation',
          createdAt: messages[0]?.timestamp || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: updated
        }).catch(() => {});
      }
      return updated;
    });
  };


  const collapseMobileClutter = isMobileViewport && (isInputFocused || isKeyboardOpen);
  const hasSuggestedQuestions = messages.length <= 1;

  return (
    <div
      className={`kampuskash-ai-window ${isExpanded ? 'ai-window-expanded' : ''}`}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: isModal ? (isExpanded ? '88vh' : '640px') : '100%',
        maxHeight: isModal ? '90vh' : '100%',
        width: '100%',
        background: 'var(--bg-card)',
        borderRadius: isModal ? '20px' : '0',
        border: isModal ? '1px solid var(--border-light)' : 'none',
        boxShadow: isModal ? '0 24px 64px rgba(0, 0, 0, 0.5)' : 'none',
        overflow: 'hidden'
      }}
    >
      {/* Slide-over Conversation Drawer */}
      <ConversationDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        conversations={conversations}
        activeConversationId={conversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearAllConversations={handleClearAll}
      />

      {/* Slide-over Action History Drawer (Feature 7) */}
      <ActionHistoryDrawer
        isOpen={isActionDrawerOpen}
        onClose={() => setIsActionDrawerOpen(false)}
        userId={userId}
      />

      {/* Header */}
      <div
        className="chat-window-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isModal
            ? 'max(0.65rem, env(safe-area-inset-top, 0px)) 0.9rem 0.65rem'
            : '0.65rem 0.9rem',
          background: 'var(--bg-card-subtle)',
          borderBottom: '1px solid var(--border-light)',
          flexShrink: 0,
          gap: '0.5rem',
          minWidth: 0,
          touchAction: 'none'
        }}
      >
        {/* Brand & Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0, flex: '1 1 auto' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFFFF',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3)',
              flexShrink: 0
            }}
          >
            <Sparkles size={20} />
          </div>

          <div style={{ minWidth: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span style={{ fontWeight: 800, fontSize: '0.96rem', color: 'var(--text-main)', letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                KampusKash AI
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  padding: '0.12rem 0.4rem',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: 'var(--income, #10B981)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  flexShrink: 0
                }}
              >
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: 'var(--income, #10B981)' }} />
                Online
              </span>
            </div>

            <div className="hidden-on-mobile" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Personal Student Financial Assistant • Groq AI
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setIsActionDrawerOpen(prev => !prev)}
            className="btn btn-secondary"
            style={{
              padding: '0.4rem 0.6rem',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              borderRadius: '8px',
              minHeight: '38px'
            }}
            title="AI Action History"
            aria-label="Action History"
          >
            <Activity size={14} />
            <span className="hidden-on-mobile">Actions</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(prev => !prev)}
            className="btn btn-secondary"
            style={{
              padding: '0.4rem 0.6rem',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              borderRadius: '8px',
              minHeight: '38px'
            }}
            title="Chat History"
            aria-label="Chat History"
          >
            <History size={14} />
            <span className="hidden-on-mobile">History</span>
          </button>

          <button
            type="button"
            onClick={handleNewConversation}
            className="btn btn-secondary"
            style={{
              padding: '0.4rem 0.6rem',
              fontSize: '0.78rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              borderRadius: '8px',
              minHeight: '38px'
            }}
            title="Start New Chat"
            aria-label="New Chat"
          >
            <RotateCcw size={14} />
            <span className="hidden-on-mobile">New Chat</span>
          </button>

          {isModal && (
            <button
              type="button"
              onClick={() => setIsExpanded(prev => !prev)}
              className="hidden-on-mobile"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                padding: '0.4rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: '38px',
                minHeight: '38px'
              }}
              title={isExpanded ? 'Minimize' : 'Expand'}
              aria-label={isExpanded ? 'Minimize' : 'Expand'}
            >
              {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="chat-header-close-btn"
              title="Close AI Assistant"
              aria-label="Close KampusKash AI Assistant"
              style={{
                width: '44px',
                height: '44px',
                minWidth: '44px',
                minHeight: '44px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid var(--border-light, rgba(255, 255, 255, 0.2))',
                color: 'var(--text-main, #FFFFFF)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                marginLeft: '0.25rem',
                transition: 'all 0.2s ease',
                zIndex: 10
              }}
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Slim Single-Line Security Notice (smoothly collapses on mobile keyboard focus — zero layout teleport) */}
      <div
        className={`chat-collapsible-slot ${collapseMobileClutter ? 'is-collapsed' : ''}`}
        aria-hidden={collapseMobileClutter}
      >
        <div className="chat-collapsible-inner">
          <div
            className="ai-slim-notice-bar"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.28rem 1rem',
              background: 'rgba(255, 255, 255, 0.025)',
              borderBottom: '1px solid var(--border-light)',
              fontSize: '0.7rem',
              color: 'var(--text-muted)',
              flexShrink: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              touchAction: 'none'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <ShieldCheck size={12} color="var(--income)" style={{ flexShrink: 0 }} />
              <span>Uses your records • Confirms before acting</span>
            </span>
          </div>
        </div>
      </div>

      {/* Message Stream */}
      <div
        ref={messageListRef}
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          padding: '1rem 0.9rem',
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box'
        }}
      >
        {messages.map((msg, index) => (
          <ChatMessage
            key={index}
            message={msg}
            userAvatar={user?.avatar}
            onConfirmAction={handleConfirmAction}
            onCancelAction={handleCancelAction}
          />
        ))}


        {isLoading && <TypingIndicator />}

        {error && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: 'var(--expense, #EF4444)',
              fontSize: '0.84rem',
              marginBottom: '1rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <AlertTriangle size={16} />
              <span>{error}</span>
            </div>
            <button
              onClick={() => handleSendMessage(messages[messages.length - 1]?.content)}
              style={{
                background: 'none',
                border: 'underline',
                color: 'inherit',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer'
              }}
            >
              Retry
            </button>
          </div>
        )}

        <div ref={messagesEndRef} style={{ height: '1px' }} />
      </div>

      {/* Compact Quick-Prompt Row directly above Chat Input (smoothly collapses on focus instead of snapping) */}
      {hasSuggestedQuestions && (
        <div
          className={`chat-collapsible-slot ${collapseMobileClutter ? 'is-collapsed' : ''}`}
          aria-hidden={collapseMobileClutter}
        >
          <div className="chat-collapsible-inner">
            <SuggestedQuestions
              onSelectQuestion={handleSendMessage}
              disabled={isLoading}
            />
          </div>
        </div>
      )}

      {/* Input Area */}
      <div
        style={{
          padding: isModal
            ? '0.5rem 0.75rem max(0.55rem, env(safe-area-inset-bottom, 0px))'
            : '0.5rem 0.75rem max(0.55rem, env(safe-area-inset-bottom, 0px))',
          background: 'var(--bg-card)',
          borderTop: hasSuggestedQuestions && !collapseMobileClutter ? 'none' : '1px solid var(--border-light)',
          flexShrink: 0,
          touchAction: 'none'
        }}
      >
        <ChatInput
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
          onInputFocus={() => {
            setIsInputFocused(true);
            requestAnimationFrame(() => scrollToBottom(true));
          }}
          onInputBlur={() => {
            setIsInputFocused(false);
          }}
        />
      </div>
    </div>
  );
}
