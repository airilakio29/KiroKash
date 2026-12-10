import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  ArrowLeft,
  History,
  SquarePen,
  X,
  Maximize2,
  Minimize2,
  AlertTriangle,
  Activity
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFinance } from '../../context/FinanceContext';
import { auth } from '../../firebase';
import {
  getConversations,
  saveConversation,
  deleteConversation,
  clearAllConversations,
  sendMessageToAI,
  executeAIAction,
  cancelAIAction,
  scanReceiptImage
} from '../../services/aiService';

import ChatMessage from './ChatMessage';
import ChatInput from './ChatInput';
import SuggestedQuestions from './SuggestedQuestions';
import TypingIndicator from './TypingIndicator';
import ConversationDrawer from './ConversationDrawer';
import ActionHistoryDrawer from './ActionHistoryDrawer';
import KashAIIcon from './KashAIIcon';
import KashTabPill from './KashTabPill';
import { useVisualViewport } from '../../hooks/useVisualViewport';
import { extractAndStripActionBlocks, toClientConfirmationAction } from '../../utils/aiActionParser';
import { sanitizeAIChatInput, validateReceiptScanOutput, MAX_AI_CHAT_CHARS } from '../../utils/aiSecurity';
import { getLocalDateString } from '../../services/transactionService';

function extractFriendlyFirstName(user) {
  const raw = String(user?.displayName || user?.username || user?.name || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === 'student' || lower === 'demo student' || lower === 'user' || lower === 'guest') {
    return null;
  }
  if (/^[a-f0-9]{20,}$/i.test(raw.replace(/[\s-]/g, ''))) {
    return null;
  }
  const first = raw.split(/\s+/)[0];
  return first && first.length >= 2 && first.length <= 24 ? first : null;
}

export default function ChatWindow({
  onClose,
  onBack,
  onOpenMobileMenu,
  onOpenAddTransaction,
  activeTab = 'chat',
  onChangeTab,
  isModal = false
}) {
  const { user } = useAuth();
  const financeData = useFinance();
  const userId = user?.id;

  const [conversationId, setConversationId] = useState(() => `conv-${Date.now()}`);
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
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
    if (messages.length > 0 || isLoading) {
      scrollToBottom(true);
    }
  }, [messages, isLoading]);

  // Support Escape key to close the chatbot modal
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
    setMessages([]);
    setError(null);
  };

  // Select a past conversation
  const handleSelectConversation = (conv) => {
    if (!conv) return;
    setConversationId(conv.conversationId);
    setMessages(conv.messages && conv.messages.length > 0 ? conv.messages : []);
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
    const cleanText = sanitizeAIChatInput(userText, MAX_AI_CHAT_CHARS);
    if (!cleanText || isLoading) return;

    setError(null);
    const userMessageObj = {
      role: 'user',
      content: cleanText,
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
        message: cleanText,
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
      const convTitle = messages.length === 0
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
      console.error('[Kash Chat Error]', err);
      setError(err.message || 'Failed to reach Kash. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Upload & scan receipt photo from the `+` quick menu, then propose logging via Kash
  const handleUploadReceipt = async (file) => {
    if (!file || isScanningReceipt || isLoading) return;
    setError(null);
    setIsScanningReceipt(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read receipt photo.'));
        reader.readAsDataURL(file);
      });

      const getIdTokenFn = auth?.currentUser
        ? () => auth.currentUser.getIdToken(false)
        : null;

      const expenseCategoryNames = (financeData?.categories || [])
        .filter((c) => c.type === 'expense')
        .map((c) => c.name);

      const rawReceipt = await scanReceiptImage({
        image: dataUrl,
        categories: expenseCategoryNames,
        today: getLocalDateString(),
        getIdToken: getIdTokenFn,
        userData: { user }
      });

      const receipt = validateReceiptScanOutput(rawReceipt, expenseCategoryNames);
      const scannedTotal = Number(receipt?.amount ?? receipt?.total ?? 0);
      if (receipt && Number.isFinite(scannedTotal) && scannedTotal > 0) {
        const title = receipt.merchant || 'Receipt Expense';
        const cat = receipt.category || 'Food & Dining';
        const dateStr = receipt.date || getLocalDateString();
        setIsScanningReceipt(false);
        await handleSendMessage(`Log a RM${scannedTotal.toFixed(2)} expense for "${title}" under ${cat} on ${dateStr}.`);
        return;
      }
      setError('Could not read a total amount from that receipt. Try a clearer photo or type the amount.');
    } catch (err) {
      setError(err?.message || 'Receipt scanning failed. Please try again.');
    } finally {
      setIsScanningReceipt(false);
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

    setMessages(prev => updateActionStatusInMessages(prev, targetActionId, 'approved', action));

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
                note: details.note || 'Created via Kash'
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

  // Cancel an AI Action Proposal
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

  const hasConversationStarted = messages.length > 0;
  const collapseMobileClutter = isMobileViewport && (isInputFocused || isKeyboardOpen);
  const firstName = extractFriendlyFirstName(user);
  const greetingText = firstName ? `Hi ${firstName}, let's get into it` : "Hi there, let's get into it";

  return (
    <div
      className={`kampuskash-ai-window kash-window ${isExpanded ? 'ai-window-expanded' : ''}`}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: isModal ? (isExpanded ? '88vh' : '640px') : '100%',
        maxHeight: isModal ? '90vh' : '100%',
        width: '100%',
        background: '#050507',
        borderRadius: isModal ? '24px' : '0',
        border: isModal ? '1px solid rgba(255, 255, 255, 0.1)' : 'none',
        boxShadow: isModal ? '0 24px 64px rgba(0, 0, 0, 0.7)' : 'none',
        overflow: 'hidden'
      }}
    >
      {/* Subtle Ambient Bottom Violet/Indigo Radial Glow */}
      <div
        className="kash-ambient-glow"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse 90% 42% at 50% 104%, rgba(139, 92, 246, 0.24) 0%, rgba(79, 70, 229, 0.11) 44%, transparent 76%)',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Slide-over Conversation Drawer */}
      <ConversationDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        conversations={conversations}
        activeConversationId={conversationId}
        onSelectConversation={handleSelectConversation}
        onNewConversation={handleNewConversation}
        onDeleteConversation={handleDeleteConversation}
        onClearAll={handleClearAll}
      />

      {/* Slide-over Action History Drawer */}
      <ActionHistoryDrawer
        isOpen={isActionDrawerOpen}
        onClose={() => setIsActionDrawerOpen(false)}
        userId={userId}
      />

      {/* Minimalist Top Bar (Gemini-inspired) */}
      <div
        className="chat-window-header kash-top-bar"
        style={{
          position: 'relative',
          zIndex: 5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: isModal
            ? 'max(0.65rem, env(safe-area-inset-top, 0px)) 0.85rem 0.55rem'
            : isMobileViewport
              ? 'max(0.65rem, env(safe-area-inset-top, 0px)) 0.85rem 0.55rem'
              : '0.75rem 1rem 0.6rem',
          background: 'transparent',
          flexShrink: 0,
          gap: '0.5rem',
          width: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          touchAction: 'none'
        }}
      >
        {/* Left: Minimal Menu / Back Trigger + "Kash" Wordmark */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
          {!isModal && onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="kash-circle-icon-btn kash-mobile-menu-trigger"
              aria-label="Open navigation menu"
              title="Menu"
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                minHeight: '36px',
                borderRadius: '50%',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.05)',
                color: '#E4E4E7',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <Menu size={18} strokeWidth={1.8} />
            </button>
          )}

          {!isModal && !onOpenMobileMenu && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="kash-circle-icon-btn"
              aria-label="Back to Dashboard"
              title="Back"
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                minHeight: '36px',
                borderRadius: '50%',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.05)',
                color: '#E4E4E7',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <ArrowLeft size={17} strokeWidth={1.8} />
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
            <KashAIIcon size={24} glow={true} decorative={true} />
            <span
              style={{
                fontFamily: 'Plus Jakarta Sans, var(--font-sans)',
                fontWeight: 700,
                fontSize: '1.1rem',
                color: '#F4F4F5',
                letterSpacing: '-0.025em',
                whiteSpace: 'nowrap'
              }}
            >
              Kash
            </span>
            <span
              title="Kash Online"
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: '#34D399',
                boxShadow: '0 0 8px rgba(52, 211, 153, 0.7)',
                flexShrink: 0
              }}
            />
          </div>
        </div>

        {/* Right: Clean Circular Translucent Icon Buttons (Never Clips) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
          {hasConversationStarted && (
            <button
              type="button"
              onClick={handleNewConversation}
              className="kash-circle-icon-btn"
              title="New Chat"
              aria-label="Start New Chat"
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                minHeight: '36px',
                borderRadius: '50%',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#E4E4E7',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              <SquarePen size={16} strokeWidth={1.8} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsDrawerOpen(prev => !prev)}
            className="kash-circle-icon-btn"
            title="Chat History"
            aria-label="Chat History"
            style={{
              width: '36px',
              height: '36px',
              minWidth: '36px',
              minHeight: '36px',
              borderRadius: '50%',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              background: 'rgba(255, 255, 255, 0.06)',
              color: '#E4E4E7',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <History size={16} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setIsActionDrawerOpen(prev => !prev)}
            className="kash-circle-icon-btn"
            title="Action History"
            aria-label="Action History"
            style={{
              width: '36px',
              height: '36px',
              minWidth: '36px',
              minHeight: '36px',
              borderRadius: '50%',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              background: 'rgba(255, 255, 255, 0.06)',
              color: '#E4E4E7',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <Activity size={16} strokeWidth={1.8} />
          </button>

          {isModal && (
            <button
              type="button"
              onClick={() => setIsExpanded(prev => !prev)}
              className="hidden-on-mobile kash-circle-icon-btn"
              title={isExpanded ? 'Minimize' : 'Expand'}
              aria-label={isExpanded ? 'Minimize' : 'Expand'}
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                minHeight: '36px',
                borderRadius: '50%',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#E4E4E7',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              {isExpanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="chat-header-close-btn kash-circle-icon-btn"
              title="Close Kash"
              aria-label="Close Kash"
              style={{
                width: '36px',
                height: '36px',
                minWidth: '36px',
                minHeight: '36px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.08)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#F4F4F5',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <X size={17} />
            </button>
          )}
        </div>
      </div>

      {/* Main Message Area / Centered Gemini Empty State */}
      <div
        ref={messageListRef}
        style={{
          position: 'relative',
          zIndex: 2,
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          padding: hasConversationStarted ? '0.75rem 1rem 1rem' : '1rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: '760px',
          margin: '0 auto',
          minWidth: 0,
          boxSizing: 'border-box'
        }}
      >
        {!hasConversationStarted ? (
          <div
            className="kash-empty-state"
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: '1.15rem',
              padding: '2rem 0.5rem 1rem',
              minHeight: '160px'
            }}
          >
            <KashAIIcon size={56} glow={true} decorative={true} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxWidth: '340px' }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'Plus Jakarta Sans, var(--font-sans)',
                  fontSize: isMobileViewport ? '1.45rem' : '1.65rem',
                  fontWeight: 500,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.28,
                  color: '#F4F4F5'
                }}
              >
                {greetingText}
              </h1>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.78rem',
                  color: '#71717A',
                  fontWeight: 400
                }}
              >
                Aware of your KampusKash records · Confirms before saving
              </p>
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, index) => (
              <ChatMessage
                key={index}
                message={msg}
                userAvatar={user?.avatar}
                onConfirmAction={handleConfirmAction}
                onCancelAction={handleCancelAction}
              />
            ))}
          </>
        )}

        {(isLoading || isScanningReceipt) && <TypingIndicator />}

        {error && (
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '14px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.28)',
              color: '#FCA5A5',
              fontSize: '0.84rem',
              marginBottom: '0.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
                if (lastUserMsg) handleSendMessage(lastUserMsg.content);
              }}
              style={{
                background: 'none',
                border: 'none',
                textDecoration: 'underline',
                color: 'inherit',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              Retry
            </button>
          </div>
        )}

        <div ref={messagesEndRef} style={{ height: '1px' }} />
      </div>

      {/* Bottom Floating Dock: 3 Minimalist Suggestions + Pill Mode Toggle + Floating Pill Input */}
      <div
        className="kash-bottom-dock"
        style={{
          position: 'relative',
          zIndex: 4,
          display: 'flex',
          flexDirection: 'column',
          flexShrink: 0,
          width: '100%',
          boxSizing: 'border-box',
          touchAction: 'none'
        }}
      >
        {/* 3 Borderless Suggestion Rows (Empty State Only, Collapses on Keyboard Focus) */}
        {!hasConversationStarted && (
          <div
            className={`chat-collapsible-slot ${collapseMobileClutter ? 'is-collapsed' : ''}`}
            aria-hidden={collapseMobileClutter}
          >
            <div className="chat-collapsible-inner">
              <SuggestedQuestions
                onSelectQuestion={handleSendMessage}
                disabled={isLoading || isScanningReceipt}
              />
            </div>
          </div>
        )}

        {/* Centered Floating Pill Segmented Toggle (Chat / Insights / Report) */}
        {typeof onChangeTab === 'function' && (
          <div
            className={`chat-collapsible-slot ${collapseMobileClutter ? 'is-collapsed' : ''}`}
            aria-hidden={collapseMobileClutter}
          >
            <div className="chat-collapsible-inner">
              <KashTabPill activeTab={activeTab} onChangeTab={onChangeTab} />
            </div>
          </div>
        )}

        {/* Floating Pill Input Bar */}
        <div
          style={{
            padding: '0.25rem 0.85rem max(0.7rem, env(safe-area-inset-bottom, 0px))',
            background: 'transparent',
            flexShrink: 0
          }}
        >
          <ChatInput
            onSendMessage={handleSendMessage}
            onOpenAddTransaction={onOpenAddTransaction}
            onUploadReceipt={handleUploadReceipt}
            isLoading={isLoading}
            isScanningReceipt={isScanningReceipt}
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

      <style>{`
        .kash-circle-icon-btn {
          transition: background 0.16s ease, color 0.16s ease, transform 0.14s ease;
        }
        .kash-circle-icon-btn:hover {
          background: rgba(255, 255, 255, 0.12) !important;
          color: #FFFFFF !important;
        }
        .kash-circle-icon-btn:active {
          transform: scale(0.94);
        }
        .kash-mobile-menu-trigger {
          display: none;
        }
        @media (max-width: 960px) {
          .kash-mobile-menu-trigger {
            display: inline-flex !important;
          }
        }
        .kash-suggestion-row:hover {
          background: rgba(255, 255, 255, 0.05) !important;
          color: #FFFFFF !important;
        }
        .kash-suggestion-row:active {
          transform: scale(0.99);
        }
        .kash-quick-menu-item:hover {
          background: rgba(255, 255, 255, 0.07) !important;
        }
        .kash-tab-pill-btn:hover:not(.is-active) {
          color: #E4E4E7 !important;
        }
      `}</style>
    </div>
  );
}
