/**
 * KampusKash AI Service (Frontend)
 * Coordinates AI chat messaging with backend API,
 * manages Firestore chat history under users/{userId}/aiConversations/{conversationId},
 * and provides preset student financial suggestions.
 */

import {
  auth,
  db,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc
} from '../firebase.js';
import {
  MAX_AI_CHAT_CHARS,
  sanitizeAIChatInput,
  checkClientAiRateLimit,
  validateReceiptScanOutput,
  scopeClientFinancialPayload
} from '../utils/aiSecurity.js';

export const AI_WELCOME_MESSAGE = {
  role: 'assistant',
  content: "Hey! I'm Kash, your personal student financial assistant. I can help you understand your spending, manage your budget, and plan your savings. What would you like to know?",
  timestamp: new Date().toISOString()
};

export const SUGGESTED_QUESTIONS = [
  'Analyse my spending.',
  'Where does most of my money go?',
  'Am I spending more this month compared to last month?',
  'What is my daily spending average?',
  'Help me plan a budget for RM900 monthly allowance.',
  'Can I save RM1,000 in 4 months?',
  'Give me a monthly financial summary.'
];

const LOCAL_STORAGE_CONVERSATIONS_PREFIX = 'kampuskash_ai_conversations_';
export const AI_REQUEST_TIMEOUT_MS = 30000;
const FIRESTORE_SAVE_TIMEOUT_MS = 8000;

function createTimeoutError(timeoutMs = AI_REQUEST_TIMEOUT_MS) {
  const seconds = Math.round(timeoutMs / 1000);
  const err = new Error(`Kash took too long to respond (${seconds}s timeout). Please try again.`);
  err.code = 'REQUEST_TIMEOUT';
  return err;
}

function createAbortError() {
  const err = new Error('Request cancelled.');
  err.name = 'AbortError';
  err.code = 'REQUEST_ABORTED';
  return err;
}

/**
 * Determine API Base URL for a given subpath
 */
function getApiEndpoint(subpath = 'chat') {
  if (typeof window !== 'undefined') {
    const customUrl = import.meta.env.VITE_AI_BACKEND_URL;
    if (customUrl) return `${customUrl.replace(/\/+$/, '')}/api/ai/${subpath}`;
    return `/api/ai/${subpath}`;
  }
  return `http://localhost:3001/api/ai/${subpath}`;
}

/**
 * Helper to obtain a valid Firebase ID Bearer token.
 * Fails closed (never mints unsigned alg:"none" JWTs).
 */
async function resolveAuthToken(getIdToken) {
  if (typeof getIdToken === 'function') {
    try {
      const token = await getIdToken();
      if (token) return token;
    } catch (e) {
      console.warn('[AI Service] Failed to get Firebase ID token:', e.message);
    }
  }
  throw new Error('Please sign in with your KampusKash account to use the AI Financial Assistant.');
}

/**
 * Helper to execute POST request against backend AI endpoints with timeout & cancellation support
 */
async function postToAiEndpoint(subpath, bodyPayload, getIdToken, userData = {}, options = {}) {
  const token = await resolveAuthToken(getIdToken, userData);
  const endpoint = getApiEndpoint(subpath);
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : AI_REQUEST_TIMEOUT_MS;
  const externalSignal = options.signal || null;

  if (externalSignal?.aborted) {
    throw createAbortError();
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let didTimeout = false;
  let didExternalAbort = false;

  const handleExternalAbort = () => {
    didExternalAbort = true;
    controller?.abort();
  };

  if (externalSignal && controller) {
    externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
  }

  const timeoutId = controller
    ? setTimeout(() => {
        didTimeout = true;
        controller.abort();
      }, timeoutMs)
    : null;

  try {
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(bodyPayload),
        ...(controller ? { signal: controller.signal } : {})
      });
    } catch (networkErr) {
      if (didTimeout) throw createTimeoutError(timeoutMs);
      if (didExternalAbort || externalSignal?.aborted) throw createAbortError();

      if (endpoint.startsWith('/')) {
        try {
          res = await fetch(`http://localhost:3001${endpoint}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(bodyPayload),
            ...(controller ? { signal: controller.signal } : {})
          });
        } catch {
          if (didTimeout) throw createTimeoutError(timeoutMs);
          if (didExternalAbort || externalSignal?.aborted) throw createAbortError();
          throw new Error('Unable to connect to Kash backend. Please ensure the server is running on port 3001.');
        }
      } else {
        throw new Error(`Connection to AI backend failed: ${networkErr.message}`);
      }
    }

    if (!res.ok) {
      const errorBody = await res.json().catch(() => ({}));
      throw new Error(errorBody.error || `Server responded with status ${res.status}`);
    }

    return await res.json();
  } catch (err) {
    if (didTimeout) throw createTimeoutError(timeoutMs);
    if (didExternalAbort || externalSignal?.aborted) throw createAbortError();
    throw err;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
    if (externalSignal && controller) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
  }
}

/**
 * Fetch all AI conversations for the authenticated student.
 * Prioritizes Firestore: users/{userId}/aiConversations
 * Falls back to LocalStorage cache when offline.
 */
export async function getConversations(userId) {
  if (!userId) return [];

  try {
    if (db) {
      const colRef = collection(db, 'users', userId, 'aiConversations');
      const snap = await getDocs(colRef);
      if (!snap.empty) {
        const convos = snap.docs.map(d => ({
          conversationId: d.id,
          ...d.data()
        }));
        convos.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
        // Cache locally
        try {
          localStorage.setItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`, JSON.stringify(convos));
        } catch {}
        return convos;
      }
    }
  } catch (err) {
    console.warn('[AI Service] Failed to fetch conversations from Firestore, using cache:', err.message);
  }

  // Local storage fallback
  try {
    const cached = localStorage.getItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`);
    if (cached) return JSON.parse(cached);
  } catch {}

  return [];
}

/**
 * Save or update an AI conversation in Firestore
 */
export async function saveConversation(userId, conversation) {
  if (!userId || !conversation?.conversationId) return;

  const dataToSave = {
    conversationId: conversation.conversationId,
    title: conversation.title || 'New Conversation',
    createdAt: conversation.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: (conversation.messages || []).map(m => {
      const msgObj = {
        role: m.role,
        content: m.content,
        timestamp: m.timestamp || new Date().toISOString()
      };
      if (m.proposedAction) {
        msgObj.proposedAction = m.proposedAction;
      }
      if (Array.isArray(m.proposedActions) && m.proposedActions.length > 0) {
        msgObj.proposedActions = m.proposedActions;
      }
      return msgObj;
    })
  };

  // 1. Update LocalStorage cache immediately without re-reading Firestore
  try {
    const rawCached = typeof localStorage !== 'undefined'
      ? localStorage.getItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`)
      : null;
    const cachedList = rawCached ? JSON.parse(rawCached) : [];
    const list = Array.isArray(cachedList) ? cachedList : [];
    const existingIndex = list.findIndex(c => c.conversationId === conversation.conversationId);
    if (existingIndex >= 0) {
      list[existingIndex] = dataToSave;
    } else {
      list.unshift(dataToSave);
    }
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`, JSON.stringify(list));
    }
  } catch {}

  // 2. Sync to Firestore with a bounded timeout so stalled writes never hang chat UI
  let saveTimeoutId = null;
  try {
    if (db) {
      const docRef = doc(db, 'users', userId, 'aiConversations', conversation.conversationId);
      await Promise.race([
        setDoc(docRef, dataToSave, { merge: true }),
        new Promise((_, reject) => {
          saveTimeoutId = setTimeout(() => reject(new Error('Firestore save timed out')), FIRESTORE_SAVE_TIMEOUT_MS);
        })
      ]);
    }
  } catch (err) {
    console.warn('[AI Service] Firestore conversation save failed:', err.message);
  } finally {
    if (saveTimeoutId !== null) clearTimeout(saveTimeoutId);
  }
}

/**
 * Delete a specific conversation
 */
export async function deleteConversation(userId, conversationId) {
  if (!userId || !conversationId) return;

  try {
    if (db) {
      const docRef = doc(db, 'users', userId, 'aiConversations', conversationId);
      await deleteDoc(docRef);
    }
  } catch (err) {
    console.warn('[AI Service] Failed to delete conversation in Firestore:', err.message);
  }

  try {
    const cached = localStorage.getItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`);
    if (cached) {
      const list = JSON.parse(cached).filter(c => c.conversationId !== conversationId);
      localStorage.setItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`, JSON.stringify(list));
    }
  } catch {}
}

/**
 * Clear all conversations for the user
 */
export async function clearAllConversations(userId) {
  if (!userId) return;

  try {
    const list = await getConversations(userId);
    if (db) {
      for (const conv of list) {
        try {
          const docRef = doc(db, 'users', userId, 'aiConversations', conv.conversationId);
          await deleteDoc(docRef);
        } catch {}
      }
    }
  } catch {}

  try {
    localStorage.removeItem(`${LOCAL_STORAGE_CONVERSATIONS_PREFIX}${userId}`);
  } catch {}
}

/**
 * Send a message to the secure backend AI endpoint
 */
export async function sendMessageToAI({
  message,
  conversationId,
  history = [],
  userData = {},
  getIdToken,
  signal = null,
  timeoutMs = AI_REQUEST_TIMEOUT_MS
}) {
  const cleanMessage = sanitizeAIChatInput(message, MAX_AI_CHAT_CHARS);
  if (!cleanMessage) {
    throw new Error('Please enter a question or prompt.');
  }

  const authUid = auth?.currentUser?.uid || null;
  const rateCheck = checkClientAiRateLimit('chat', authUid || userData?.user?.id || 'anon');
  if (!rateCheck.allowed) {
    throw new Error(rateCheck.error);
  }

  const scopedUserData = scopeClientFinancialPayload(userData, authUid);
  const safeHistory = Array.isArray(history)
    ? history.slice(-10).map((m) => {
        const entry = {
          role: m?.role === 'user' ? 'user' : 'assistant',
          content: sanitizeAIChatInput(String(m?.content || ''), MAX_AI_CHAT_CHARS)
        };

        // Sync executed action & transaction state back into chat context so Kash never re-proposes saved items
        const rawActionList = Array.isArray(m?.proposedActions) && m.proposedActions.length > 0
          ? m.proposedActions
          : (m?.proposedAction ? [m.proposedAction] : []);

        const executedActions = rawActionList
          .filter((act) => act && (act.executed === true || act.status === 'approved'))
          .map((act) => {
            const actPayload = act.payload || act.details || {};
            const actType = act.actionType || act.type || '';
            let txs = null;
            if (Array.isArray(actPayload.transactions) && actPayload.transactions.length > 0) {
              txs = actPayload.transactions.map((tx) => ({
                title: sanitizeAIChatInput(String(tx?.title || ''), 80),
                amount: Number(tx?.amount) || 0,
                type: tx?.type === 'income' ? 'income' : 'expense',
                categoryName: sanitizeAIChatInput(String(tx?.categoryName || tx?.category || ''), 50),
                accountName: sanitizeAIChatInput(String(tx?.accountName || tx?.account || ''), 50),
                date: sanitizeAIChatInput(String(tx?.date || ''), 16),
                executed: true
              }));
            } else if (actType === 'CREATE_TRANSACTION') {
              txs = [{
                title: sanitizeAIChatInput(String(actPayload.title || act.summary || ''), 80),
                amount: Number(actPayload.amount ?? act.amount ?? 0),
                type: actPayload.type === 'income' ? 'income' : 'expense',
                categoryName: sanitizeAIChatInput(String(actPayload.categoryName || act.category || ''), 50),
                accountName: sanitizeAIChatInput(String(actPayload.accountName || act.account || ''), 50),
                date: sanitizeAIChatInput(String(actPayload.date || act.date || ''), 16),
                executed: true
              }];
            }
            return {
              type: actType,
              executed: true,
              summary: sanitizeAIChatInput(String(act.summary || ''), 140),
              ...(txs ? { transactions: txs } : {})
            };
          });

        if (executedActions.length > 0) {
          entry.executedActions = executedActions;
        }
        return entry;
      }).filter((m) => m.content || (m.executedActions && m.executedActions.length > 0))
    : [];

  const bodyPayload = {
    message: cleanMessage,
    conversationId,
    history: safeHistory,
    userData: scopedUserData
  };

  const data = await postToAiEndpoint('chat', bodyPayload, getIdToken, userData, { signal, timeoutMs });
  return {
    reply: data.reply,
    conversationId: data.conversationId || conversationId,
    proposedAction: data.proposedAction || null,
    proposedActions: Array.isArray(data.proposedActions) ? data.proposedActions : [],
    timestamp: data.timestamp || new Date().toISOString(),
    provider: data.provider || 'groq'
  };
}

/**
 * Fetch Financial Insights (Cash flow, trends, month-over-month comparison)
 */
export async function fetchFinancialInsights({
  month,
  userData = {},
  getIdToken
}) {
  const bodyPayload = {
    month,
    userData: {
      profile: userData.user || {},
      accounts: userData.accounts || [],
      transactions: userData.transactions || [],
      budgets: userData.budgets || [],
      savingsGoals: userData.savingsGoals || [],
      categories: userData.categories || []
    }
  };

  return postToAiEndpoint('insights', bodyPayload, getIdToken, userData);
}

/**
 * Fetch Personalized Budget Recommendation
 */
export async function fetchBudgetRecommendation({
  monthlyIncome,
  userData = {},
  getIdToken
}) {
  const bodyPayload = {
    monthlyIncome,
    userData: {
      profile: userData.user || {},
      accounts: userData.accounts || [],
      transactions: userData.transactions || [],
      budgets: userData.budgets || [],
      savingsGoals: userData.savingsGoals || [],
      categories: userData.categories || []
    }
  };

  return postToAiEndpoint('budget-recommendation', bodyPayload, getIdToken, userData);
}

/**
 * Fetch Savings Goal Feasibility Plan
 */
export async function fetchSavingsPlan({
  targetAmount,
  targetMonths,
  monthlySurplus,
  currentSavings,
  userData = {},
  getIdToken
}) {
  const bodyPayload = {
    targetAmount: Number(targetAmount),
    targetMonths: Number(targetMonths),
    monthlySurplus: Number(monthlySurplus),
    currentSavings: Number(currentSavings)
  };

  return postToAiEndpoint('savings-plan', bodyPayload, getIdToken, userData);
}

/**
 * Read merchant, total, date and a category guess from a receipt photo.
 * `image` is a JPEG/PNG/WebP data URL; `categories` are expense category names.
 * Resolves to { merchant, total, date, category } (fields may be empty/null).
 */
export async function scanReceiptImage({ image, categories = [], today, getIdToken, userData = {} }) {
  const authUid = auth?.currentUser?.uid || null;
  const rateCheck = checkClientAiRateLimit('receipt', authUid || userData?.user?.id || 'anon');
  if (!rateCheck.allowed) {
    throw new Error(rateCheck.error);
  }

  const safeCategories = Array.isArray(categories)
    ? categories.map((c) => sanitizeAIChatInput(String(c || ''), 60)).filter(Boolean).slice(0, 50)
    : [];

  const data = await postToAiEndpoint('receipt', { image, categories: safeCategories, today }, getIdToken, userData);
  const validated = validateReceiptScanOutput(data?.receipt, safeCategories);
  if (!validated) {
    throw new Error("That doesn't look like a valid receipt. Please try again.");
  }
  return validated;
}

/**
 * Parse redacted bank/e-wallet statement text chunk into structured transactions.
 * Raw PDF/CSV files are NEVER sent — only client-extracted, PII-redacted text.
 */
export async function parseBankStatementChunk({ text, today, getIdToken, userData = {} }) {
  const data = await postToAiEndpoint('statement', { text, today }, getIdToken, userData);
  return Array.isArray(data?.transactions) ? data.transactions : [];
}

/**
 * Execute an Approved AI Action (Feature 6: Action Execution Backend)
 */
export async function executeAIAction(arg1, arg2, arg3) {
  let actionId;
  let getIdToken;
  let userData = {};
  let overrideTransactions = null;

  if (typeof arg1 === 'object' && arg1 !== null && !arg2) {
    actionId = arg1.actionId || arg1.id;
    getIdToken = arg1.getIdToken;
    userData = arg1.userData || {};
    if (Array.isArray(arg1.overrideTransactions) && arg1.overrideTransactions.length > 0) {
      overrideTransactions = arg1.overrideTransactions;
    }
  } else {
    actionId = typeof arg1 === 'object' && arg1 !== null ? (arg1.actionId || arg1.id) : arg1;
    getIdToken = arg2;
    userData = arg3 || {};
  }

  if (!actionId || typeof actionId !== 'string') {
    throw new Error('Missing required actionId parameter.');
  }

  const bodyPayload = {
    actionId,
    ...(overrideTransactions ? { overrideTransactions } : {}),
    userData: {
      profile: userData.user || userData.profile || {},
      accounts: userData.accounts || [],
      transactions: userData.transactions || [],
      budgets: userData.budgets || [],
      savingsGoals: userData.savingsGoals || [],
      categories: userData.categories || []
    }
  };

  return postToAiEndpoint('action/execute', bodyPayload, getIdToken, userData);
}

/**
 * Cancel a Proposed AI Action
 */
export async function cancelAIAction(arg1, arg2, arg3) {
  let actionId;
  let getIdToken;
  let userData = {};

  if (typeof arg1 === 'object' && arg1 !== null && !arg2) {
    actionId = arg1.actionId || arg1.id;
    getIdToken = arg1.getIdToken;
    userData = arg1.userData || {};
  } else {
    actionId = typeof arg1 === 'object' && arg1 !== null ? (arg1.actionId || arg1.id) : arg1;
    getIdToken = arg2;
    userData = arg3 || {};
  }

  if (!actionId || typeof actionId !== 'string') {
    throw new Error('Missing required actionId parameter.');
  }

  const bodyPayload = { actionId };
  return postToAiEndpoint('action/cancel', bodyPayload, getIdToken, userData);
}

/**
 * Fetch User AI Action History (Feature 7: Action History)
 */
export async function fetchAIActionHistory({
  userData = {},
  getIdToken
}) {
  const token = await resolveAuthToken(getIdToken, userData);
  const endpoint = getApiEndpoint('action/history');

  let res;
  try {
    res = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
  } catch (networkErr) {
    if (endpoint.startsWith('/')) {
      try {
        res = await fetch(`http://localhost:3001${endpoint}`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } catch {
        return { success: true, history: [] };
      }
    } else {
      return { success: true, history: [] };
    }
  }

  if (!res.ok) {
    return { success: true, history: [] };
  }

  return res.json();
}

