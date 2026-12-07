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
import { extractAndStripActionBlocks, toClientConfirmationAction } from '../../utils/aiActionParser';
import { getLocalDateString } from '../../services/transactionService';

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

      const strippedReply = extractAndStripActionBlocks(response.reply || '');
      let resolvedActions = Array.isArray(response.proposedActions) && response.proposedActions.length > 0
        ? response.proposedActions
        : (response.proposedAction ? [response.proposedAction] : []);

      // Defensive fallback: if any raw action JSON slipped past backend, turn into confirmation cards
      if (resolvedActions.length === 0 && strippedReply.actions.length > 0) {
        const seed = String(Date.now());
        resolvedActions = strippedReply.actions.map((act, idx) => toClientConfirmationAction(act, idx, seed));
      }

      const cleanReplyText = strippedReply.cleanText || (
        resolvedActions.length > 0
          ? (resolvedActions.length === 1
            ? `I've prepared this action for your review: **${resolvedActions[0].summary || 'Financial Action'}**. Please confirm or cancel below.`
            : `I've prepared **${resolvedActions.length} actions** for your review. Please confirm or cancel each card below.`)
          : response.reply
      );

      const aiMessageObj = {
        role: 'assistant',
        content: cleanReplyText,
        proposedAction: resolvedActions[0] || null,
        proposedActions: resolvedActions.length > 0 ? resolvedActions : null,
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

  // Helper to update a single action card's status across proposedActions & proposedAction
  const updateActionStatusInMessages = (prevMessages, targetActionId, nextStatus, fallbackAction) =>
    prevMessages.map(msg => {
      let changed = false;
      let nextProposedActions = msg.proposedActions;
      let nextProposedAction = msg.proposedAction;

      if (Array.isArray(msg.proposedActions) && msg.proposedActions.length > 0) {
        nextProposedActions = msg.proposedActions.map(act => {
          const aid = act?.actionId || act?.id;
          if (aid === targetActionId) {
            changed = true;
            return { ...act, status: nextStatus };
          }
          return act;
        });
      }

      const msgActionId = msg.proposedAction?.actionId || msg.proposedAction?.id;
      if (msgActionId === targetActionId) {
        changed = true;
        nextProposedAction = { ...msg.proposedAction, status: nextStatus };
      }

      // If this was a client-extracted action from a legacy raw-JSON message, hydrate proposedActions cleanly
      if (!changed && fallbackAction?.isClientFallback && (msg.role === 'assistant' || msg.role === 'model') && !msg.proposedActions && !msg.proposedAction) {
        const { cleanText, actions: legacyExtracted } = extractAndStripActionBlocks(msg.content || '');
        if (legacyExtracted.length > 0) {
          const seed = String(msg.timestamp || 'legacy').replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'msg';
          const hydrated = legacyExtracted.map((a, idx) => toClientConfirmationAction(a, idx, seed));
          if (hydrated.some(h => (h.actionId || h.id) === targetActionId)) {
            const updatedList = hydrated.map(h =>
              (h.actionId || h.id) === targetActionId ? { ...h, status: nextStatus } : h
            );
            return {
              ...msg,
              content: cleanText || msg.content,
              proposedActions: updatedList,
              proposedAction: updatedList[0] || null
            };
          }
        }
      }

      if (!changed) return msg;
      return {
        ...msg,
        proposedAction: nextProposedAction,
        proposedActions: nextProposedActions
      };
    });

  // Resolve category/account IDs against FinanceContext when confirming fallback actions
  const resolveCategoryIdLocal = (details, txType = 'expense') => {
    if (details.categoryId) return details.categoryId;
    const allCats = Array.isArray(financeData?.categories) ? financeData.categories : [];
    const nameQuery = String(details.categoryName || details.category || '').trim().toLowerCase();
    const scoped = allCats.filter(c => !c.type || c.type === txType);
    if (nameQuery) {
      const exact = scoped.find(c => String(c.name || '').toLowerCase() === nameQuery)
        || allCats.find(c => String(c.name || '').toLowerCase() === nameQuery);
      if (exact) return exact.id;
      const partial = scoped.find(c => String(c.name || '').toLowerCase().includes(nameQuery) || nameQuery.includes(String(c.name || '').toLowerCase()))
        || allCats.find(c => String(c.name || '').toLowerCase().includes(nameQuery));
      if (partial) return partial.id;
    }
    return scoped[0]?.id || allCats[0]?.id || (txType === 'income' ? 'cat-1' : 'cat-6');
  };

  const resolveAccountIdLocal = (details) => {
    if (details.accountId) return details.accountId;
    const nameQuery = String(details.accountName || details.account || '').trim().toLowerCase();
    if (!nameQuery) return null;
    const allAccs = Array.isArray(financeData?.accounts) ? financeData.accounts : [];
    const match = allAccs.find(a =>
      String(a.accountName || '').toLowerCase().includes(nameQuery) ||
      String(a.institution || '').toLowerCase().includes(nameQuery)
    );
    return match?.accountId || null;
  };

  // Confirm and Execute an AI Action Proposal (writes to Firestore via FinanceContext ONLY when clicked)
  const handleConfirmAction = async (action) => {
    if (!action) return;
    const targetActionId = action.actionId || action.id;
    if (!targetActionId) {
      console.error('[Action Confirmation] Missing actionId on proposed action:', action);
      throw new Error('Missing required actionId parameter.');
    }

    const resolvedActionType = action.actionType || action.type;
    const isServerRegistered = !action.isClientFallback && String(targetActionId).startsWith('act-');

    // 1. Call execution backend for server-registered actions
    if (isServerRegistered) {
      const getIdTokenFn = auth?.currentUser
        ? () => auth.currentUser.getIdToken(false)
        : null;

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
    }

    // 2. Mark this specific action card as approved in message list
    setMessages(prev => updateActionStatusInMessages(prev, targetActionId, 'approved', action));

    // 3. Synchronize FinanceContext (persists to Firestore)
    const details = action.details || action.payload || {};
    try {
      switch (resolvedActionType) {
        case 'CREATE_BUDGET':
        case 'UPDATE_BUDGET': {
          const catId = resolveCategoryIdLocal(details, 'expense');
          const limit = Number(details.monthlyLimit ?? action.amount ?? 0);
          if (catId && Number.isFinite(limit) && limit > 0 && financeData?.upsertBudget) {
            financeData.upsertBudget(catId, limit);
          }
          break;
        }
        case 'CREATE_SAVINGS_GOAL':
          if (financeData?.addSavingsGoal) {
            const targetAmount = Math.max(0, Number(details.targetAmount ?? action.amount ?? 0));
            const currentAmount = Math.max(0, Number(details.currentAmount || 0));
            const targetDate = details.targetDate || action.date || getLocalDateString(new Date(Date.now() + 90 * 86400000));
            const title = details.title || action.summary || 'Savings Goal';

            if (targetAmount > 0) {
              financeData.addSavingsGoal({
                title,
                targetAmount,
                targetDate,
                currentAmount
              });
            }
          }
          break;
        case 'UPDATE_SAVINGS_GOAL':
          if (details.goalId && financeData?.updateSavingsGoal) {
            financeData.updateSavingsGoal(details.goalId, details);
          }
          break;
        case 'CREATE_TRANSACTION':
          if (financeData?.addTransaction) {
            const txType = details.type === 'income' ? 'income' : 'expense';
            const catId = resolveCategoryIdLocal(details, txType);
            const accId = resolveAccountIdLocal(details);
            const amt = Number(details.amount ?? action.amount ?? 0);
            if (Number.isFinite(amt) && amt > 0) {
              financeData.addTransaction({
                title: details.title || action.summary || (txType === 'income' ? 'Income' : 'Expense'),
                amount: amt,
                type: txType,
                categoryId: catId,
                accountId: accId,
                date: details.date || action.date || getLocalDateString(),
                note: details.note || 'Created via KampusKash AI'
              });
            }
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

    // 4. Formulate verified natural language confirmation message
    let confirmText = 'Action executed and saved successfully.';
    if (resolvedActionType === 'CREATE_BUDGET') {
      confirmText = `Your monthly ${action.category || details.categoryName || 'selected'} budget has been created successfully.`;
    } else if (resolvedActionType === 'UPDATE_BUDGET') {
      confirmText = `Your budget for ${action.category || details.categoryName || 'selected category'} has been updated successfully to RM${Number(action.amount ?? details.monthlyLimit ?? 0).toFixed(2)}.`;
    } else if (resolvedActionType === 'CREATE_SAVINGS_GOAL') {
      confirmText = `Your savings goal "${details.title || 'Savings Goal'}" has been created successfully.`;
    } else if (resolvedActionType === 'UPDATE_SAVINGS_GOAL') {
      confirmText = `Your savings goal "${details.title || 'Savings Goal'}" has been updated successfully.`;
    } else if (resolvedActionType === 'CREATE_TRANSACTION') {
      confirmText = `${details.type === 'income' ? 'Income' : 'Expense'} transaction of RM${Number(action.amount ?? details.amount ?? 0).toFixed(2)} for "${details.title || 'Transaction'}" has been recorded successfully.`;
    } else if (resolvedActionType === 'GENERATE_FINANCIAL_REPORT') {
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

    const isServerRegistered = !action.isClientFallback && String(targetActionId).startsWith('act-');
    if (isServerRegistered) {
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
    }

    setMessages(prev => updateActionStatusInMessages(prev, targetActionId, 'cancelled', action));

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
        className={`chat-window-header ${isModal && !isExpanded ? 'chat-window-header--compact' : ''}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isModal
            ? 'max(0.6rem, env(safe-area-inset-top, 0px)) 0.75rem 0.6rem'
            : '0.6rem 0.85rem',
          background: 'var(--bg-card-subtle)',
          borderBottom: '1px solid var(--border-light)',
          flexShrink: 0,
          gap: '0.5rem',
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          overflow: 'hidden',
          touchAction: 'none'
        }}
      >
        {/* Brand & Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0, flex: '1 1 0', overflow: 'hidden' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-on-primary, #FFFFFF)',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.3)',
              flexShrink: 0
            }}
          >
            <Sparkles size={19} />
          </div>

          <div style={{ minWidth: 0, flex: '1 1 0', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
              <span style={{ fontWeight: 800, fontSize: '0.94rem', color: 'var(--text-main)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                KampusKash AI
              </span>
              <span
                style={{
                  fontSize: '0.64rem',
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

            <div className="hidden-on-mobile ai-header-subtitle" style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Personal Student Financial Assistant • Groq AI
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="chat-window-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => setIsActionDrawerOpen(prev => !prev)}
            className="btn btn-secondary ai-header-action-btn"
            style={{
              padding: '0.38rem 0.55rem',
              fontSize: '0.76rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
              borderRadius: '8px',
              minHeight: '36px',
              minWidth: '36px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
            title="AI Action History"
            aria-label="Action History"
          >
            <Activity size={14} />
            <span className="hidden-on-mobile ai-header-btn-label">Actions</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(prev => !prev)}
            className="btn btn-secondary ai-header-action-btn"
            style={{
              padding: '0.38rem 0.55rem',
              fontSize: '0.76rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
              borderRadius: '8px',
              minHeight: '36px',
              minWidth: '36px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
            title="Chat History"
            aria-label="Chat History"
          >
            <History size={14} />
            <span className="hidden-on-mobile ai-header-btn-label">History</span>
          </button>

          <button
            type="button"
            onClick={handleNewConversation}
            className="btn btn-secondary ai-header-action-btn"
            style={{
              padding: '0.38rem 0.55rem',
              fontSize: '0.76rem',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
              borderRadius: '8px',
              minHeight: '36px',
              minWidth: '36px',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
            title="Start New Chat"
            aria-label="New Chat"
          >
            <RotateCcw size={14} />
            <span className="hidden-on-mobile ai-header-btn-label">New Chat</span>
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
      <style>{`
        .chat-window-header--compact .ai-header-btn-label,
        .chat-window-header--compact .ai-header-subtitle {
          display: none;
        }
        @media (max-width: 1080px) {
          .chat-window-header .ai-header-btn-label {
            display: none;
          }
        }
      `}</style>
    </div>
  );
}
