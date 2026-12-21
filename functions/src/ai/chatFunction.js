/**
 * KampusKash AI Chat Controller & Cloud Function Entrypoint
 * Validates Firebase ID tokens, enforces rate limiting, summarizes financial context,
 * and calls the AI provider.
 */

import { PROMPT_INJECTION_REFUSAL, PROMPT_INJECTION_REFUSAL_BM, buildSystemPrompt } from './systemPrompt.js';
import {
  buildFinancialSummary,
  formatContextForPrompt,
  sanitizeUserInput,
  detectPromptInjectionAttempt,
  isMalayPromptInjection
} from './financialContextService.js';
import { executeAIChat, buildGroqTools } from './groqProvider.js';
import { extractAndStripActionBlocks, deduplicateActions } from './actionParser.js';
import { resolveDefaultAccount } from './actionService.js';
import { verifyFirebaseAuthToken } from '../auth/verifyToken.js';

// In-memory rate limiter: `${bucket}:${uid}` -> [timestamps]
const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS_PER_WINDOW = 15;
const DEFAULT_CHAT_COOLDOWN_MS = 1200;

/**
 * Per-user server-side rate limiting with sliding per-minute window and optional cooldown.
 * Calling checkRateLimit(uid) with no options preserves the 15 req/min cap.
 */
export function checkRateLimit(uid, options = {}) {
  if (!uid) return { allowed: false, error: 'Unauthorized request.' };

  const bucket = options.bucket || 'default';
  const windowMs = Number(options.windowMs) > 0 ? Number(options.windowMs) : RATE_LIMIT_WINDOW_MS;
  const maxRequests = Number(options.maxRequests) > 0 ? Number(options.maxRequests) : MAX_REQUESTS_PER_WINDOW;
  const cooldownMs = Number(options.cooldownMs) > 0 ? Number(options.cooldownMs) : 0;

  const key = `${bucket}:${uid}`;
  const now = Date.now();
  const timestamps = rateLimitMap.get(key) || [];

  // Filter out timestamps older than the window
  const recent = timestamps.filter(t => now - t < windowMs);

  if (cooldownMs > 0 && recent.length > 0) {
    const lastTs = recent[recent.length - 1];
    if (now - lastTs < cooldownMs) {
      const waitSec = Math.max(1, Math.ceil((cooldownMs - (now - lastTs)) / 1000));
      return {
        allowed: false,
        error: `Please wait ${waitSec}s before sending another message.`
      };
    }
  }

  if (recent.length >= maxRequests) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.ceil((windowMs - (now - oldest)) / 1000);
    return {
      allowed: false,
      error: `Rate limit exceeded. Please wait ${retryAfterSeconds}s before sending another message.`
    };
  }

  recent.push(now);
  rateLimitMap.set(key, recent);
  return { allowed: true };
}

/**
 * Strictly scopes financial context passed to Kash AI to the authenticated UID.
 * Rejects spoofed profile IDs and drops any record carrying a foreign userId.
 */
export function scopeUserDataToUid(userData = {}, authenticatedUid) {
  if (!userData || typeof userData !== 'object') {
    return { valid: true, scopedData: {} };
  }
  const rawProfile = userData.profile && typeof userData.profile === 'object' ? userData.profile : {};
  const claimedId = rawProfile.id || rawProfile.uid || null;
  if (claimedId && authenticatedUid && String(claimedId) !== String(authenticatedUid)) {
    return {
      valid: false,
      error: 'Forbidden: Financial context does not match the authenticated user.'
    };
  }

  const filterOwned = (list) =>
    Array.isArray(list)
      ? list.filter((item) => {
          if (!item || typeof item !== 'object') return false;
          const owner = item.userId || item.uid;
          return !owner || String(owner) === String(authenticatedUid);
        })
      : [];

  return {
    valid: true,
    scopedData: {
      profile: {
        ...rawProfile,
        id: authenticatedUid
      },
      accounts: filterOwned(userData.accounts),
      transactions: filterOwned(userData.transactions),
      budgets: filterOwned(userData.budgets),
      savingsGoals: filterOwned(userData.savingsGoals),
      categories: filterOwned(userData.categories)
    }
  };
}

/**
 * Decode and validate Firebase ID Token JWT header & claims (synchronous helper).
 * Strictly rejects alg:"none", non-RS256 headers, expired tokens, and audience mismatches.
 * For HTTP handlers, ALWAYS use verifyFirebaseAuthToken (full RS256 cryptographic signature verification).
 */
export function verifyFirebaseTokenClaims(idToken, projectId = 'kampuskash-82b7c') {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing authentication token.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error('Failed to decode token payload.');
  }

  if (!header || header.alg !== 'RS256') {
    throw new Error('Invalid or unsigned token algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);

  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Token missing valid subject (UID).');
  }

  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 300) {
    throw new Error('Authentication token has expired. Please log in again.');
  }

  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    name: payload.name || ''
  };
}

/**
 * Cryptographically authenticate an HTTP request using a verified RS256 Firebase ID token.
 * Accepts pre-verified req.verifiedUser (from Express/Cloud Functions middleware) or verifies Bearer JWT.
 */
async function authenticateRequest(req, options = {}) {
  if (req?.verifiedUser?.uid) {
    return {
      uid: req.verifiedUser.uid,
      email: req.verifiedUser.email || '',
      name: req.verifiedUser.name || ''
    };
  }
  const authHeader = req?.headers?.authorization || req?.headers?.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid Bearer token.');
    err.isAuthMissing = true;
    throw err;
  }
  const token = authHeader.slice(7).trim();
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'kampuskash-82b7c';
  const verifier = typeof options.verifyToken === 'function' ? options.verifyToken : verifyFirebaseAuthToken;
  return await verifier(token, projectId);
}

/**
 * Core Chat Handler
 */
export async function handleAIChatRequest(req, res, options = {}) {
  try {
    // 1. Authenticate Request (RS256 cryptographic signature check)
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({
        error: `Unauthorized: ${authErr.message}`
      });
    }

    const uid = authUser.uid;

    // 2. Rate Limiting Check (15 req/min + cooldown)
    const rateCheck = checkRateLimit(uid, {
      bucket: 'chat',
      cooldownMs: options.skipCooldown ? 0 : DEFAULT_CHAT_COOLDOWN_MS
    });
    if (!rateCheck.allowed) {
      return res.status(429).json({
        error: rateCheck.error
      });
    }

    // 3. Extract & Validate Body Parameters
    const {
      message,
      conversationId = `conv-${Date.now()}`,
      history = [],
      userData: rawUserData = {}
    } = req.body || {};

    const cleanMessage = sanitizeUserInput(message, 1000);
    if (!cleanMessage) {
      return res.status(400).json({
        error: 'Please provide a non-empty message (max 1000 characters).'
      });
    }

    // 3b. Prompt-Injection & Jailbreak Pre-Filter (OWASP LLM01)
    if (detectPromptInjectionAttempt(cleanMessage)) {
      return res.status(200).json({
        success: true,
        conversationId,
        reply: isMalayPromptInjection(cleanMessage) ? PROMPT_INJECTION_REFUSAL_BM : PROMPT_INJECTION_REFUSAL,
        proposedAction: null,
        proposedActions: [],
        provider: 'security-guard',
        timestamp: new Date().toISOString()
      });
    }

    // 4. Strictly Scope Financial Context to Authenticated UID
    const scopedResult = scopeUserDataToUid(rawUserData, uid);
    if (!scopedResult.valid) {
      return res.status(403).json({
        error: scopedResult.error
      });
    }
    const userData = scopedResult.scopedData;

    const summary = buildFinancialSummary(userData);
    const financialContextText = formatContextForPrompt(summary);
    const defaultAccount = resolveDefaultAccount(userData.accounts || [], userData.transactions || []);
    const todayIso = new Date().toISOString().split('T')[0];

    const dynamicSystemPrompt = buildSystemPrompt({
      accounts: userData.accounts || [],
      categories: userData.categories || [],
      defaultAccount,
      today: todayIso
    });
    const dynamicTools = buildGroqTools({
      accounts: userData.accounts || [],
      categories: userData.categories || []
    });

    // Format conversation history (preserving executed: true transaction state so Kash never re-proposes saved items)
    const formattedHistory = Array.isArray(history)
      ? history.slice(-10).map(m => {
          const entry = {
            role: m.role === 'user' ? 'user' : 'model',
            content: sanitizeUserInput(m.content, 1000)
          };
          if (Array.isArray(m.executedActions) && m.executedActions.length > 0) {
            entry.executedActions = m.executedActions.slice(0, 10).map((act) => ({
              type: sanitizeUserInput(String(act?.type || ''), 40),
              executed: Boolean(act?.executed),
              summary: sanitizeUserInput(String(act?.summary || ''), 140),
              transactions: Array.isArray(act?.transactions)
                ? act.transactions.slice(0, 15).map((tx) => ({
                    title: sanitizeUserInput(String(tx?.title || ''), 80),
                    amount: Number(tx?.amount) || 0,
                    type: tx?.type === 'income' ? 'income' : 'expense',
                    categoryName: sanitizeUserInput(String(tx?.categoryName || tx?.category || ''), 50),
                    accountName: sanitizeUserInput(String(tx?.accountName || tx?.account || ''), 50),
                    date: sanitizeUserInput(String(tx?.date || ''), 16),
                    executed: tx?.executed !== false
                  }))
                : undefined
            }));
          }
          return entry;
        })
      : [];

    // Append latest user message
    formattedHistory.push({
      role: 'user',
      content: cleanMessage
    });

    // 5. Execute AI Generation (High-speed Groq LPU Backend)
    const apiKey = process.env.GROQ_API_KEY || options.apiKey || process.env.GEMINI_API_KEY;
    const aiExecutor = options.executeAIChat || executeAIChat;
    const aiResult = await aiExecutor({
      systemPrompt: dynamicSystemPrompt,
      financialContext: financialContextText,
      summary,
      userData,
      messages: formattedHistory,
      apiKey,
      model: process.env.GROQ_MODEL || options.model || 'openai/gpt-oss-120b',
      tools: dynamicTools
    });

    // 6. Defensively strip any residual action JSON blocks and register ALL proposed actions
    const strippedResult = extractAndStripActionBlocks(aiResult.reply || '');
    let finalReply = strippedResult.cleanText;

    const rawProposals = deduplicateActions([
      ...(Array.isArray(aiResult.proposedActions) ? aiResult.proposedActions : []),
      ...(aiResult.proposedAction ? [aiResult.proposedAction] : []),
      ...strippedResult.actions
    ]);

    const proposedActions = [];
    if (rawProposals.length > 0) {
      const {
        validateActionProposal,
        createPendingAction,
        resolveCategory,
        resolveAccount,
        getFallbackCategory
      } = await import('./actionService.js');

      const allCats = Array.isArray(userData.categories) ? userData.categories : [];
      const allAccounts = Array.isArray(userData.accounts) ? userData.accounts : [];

      // Normalize a single transaction item against user's REAL categories and accounts
      const normalizeTransactionItem = (rawItem) => {
        const txType = rawItem?.type === 'income' ? 'income' : 'expense';
        const rawCatHint = rawItem?.categoryId || rawItem?.categoryName || rawItem?.category || '';
        const resolvedCat = resolveCategory(rawCatHint, allCats, txType) || getFallbackCategory(allCats, txType);
        const resolvedAcc = resolveAccount(rawItem?.accountId || rawItem?.accountName || rawItem?.account || '', allAccounts, defaultAccount);
        const rawAmt = Number(rawItem?.amount);
        const dateStr = rawItem?.date && /^\d{4}-\d{2}-\d{2}$/.test(String(rawItem.date)) ? String(rawItem.date) : todayIso;
        return {
          title: sanitizeUserInput(String(rawItem?.title || (txType === 'income' ? 'Income' : 'Expense')), 100) || (txType === 'income' ? 'Income' : 'Expense'),
          amount: Number.isFinite(rawAmt) ? Math.round(rawAmt * 100) / 100 : 0,
          type: txType,
          categoryId: resolvedCat.id,
          categoryName: resolvedCat.name,
          category: resolvedCat.name,
          accountId: resolvedAcc?.accountId || null,
          accountName: resolvedAcc?.accountName || null,
          date: dateStr,
          note: sanitizeUserInput(String(rawItem?.note || ''), 160) || undefined
        };
      };

      // Group transaction proposals cleanly: if 2+ transactions or an explicit batch, merge into ONE CREATE_TRANSACTIONS_BATCH card
      const txItemsCollected = [];
      const nonTxProposals = [];
      let explicitBatchRequested = false;

      for (const rawProposal of rawProposals) {
        const actionType = rawProposal.type || rawProposal.actionType;
        const payload = rawProposal.payload || rawProposal.details || rawProposal;
        if (actionType === 'CREATE_TRANSACTIONS_BATCH' || Array.isArray(payload?.transactions)) {
          explicitBatchRequested = true;
          const list = Array.isArray(payload?.transactions) ? payload.transactions : [];
          for (const item of list) {
            txItemsCollected.push(normalizeTransactionItem(item));
          }
        } else if (actionType === 'CREATE_TRANSACTION') {
          txItemsCollected.push(normalizeTransactionItem(payload));
        } else {
          nonTxProposals.push(rawProposal);
        }
      }

      const normalizedProposals = [];
      if (txItemsCollected.length > 0) {
        if (explicitBatchRequested || txItemsCollected.length > 1) {
          const totalAmt = txItemsCollected.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
          normalizedProposals.push({
            type: 'CREATE_TRANSACTIONS_BATCH',
            payload: {
              transactions: txItemsCollected
            },
            summary: txItemsCollected.length === 1
              ? `Record ${txItemsCollected[0].type}: RM${txItemsCollected[0].amount.toFixed(2)} for "${txItemsCollected[0].title}"`
              : `Record ${txItemsCollected.length} transactions totaling RM${totalAmt.toFixed(2)}`
          });
        } else {
          const single = txItemsCollected[0];
          normalizedProposals.push({
            type: 'CREATE_TRANSACTION',
            payload: single,
            summary: `Record ${single.type}: RM${single.amount.toFixed(2)} for "${single.title}"`
          });
        }
      }
      normalizedProposals.push(...nonTxProposals);

      for (const rawProposal of normalizedProposals) {
        const actionType = rawProposal.type || rawProposal.actionType;
        const actionPayload = { ...(rawProposal.payload || rawProposal.details || rawProposal) };

        // Resolve categoryId strictly for budgets (always expense)
        if ((actionType === 'CREATE_BUDGET' || actionType === 'UPDATE_BUDGET') && !actionPayload.categoryId) {
          const resolvedCat = resolveCategory(actionPayload.categoryName || actionPayload.category, allCats, 'expense')
            || getFallbackCategory(allCats, 'expense');
          actionPayload.categoryId = resolvedCat.id;
          actionPayload.categoryName = resolvedCat.name;
        }

        // Resolve accountId if missing for any non-batch action carrying an account hint
        if (actionType !== 'CREATE_TRANSACTIONS_BATCH' && !actionPayload.accountId && (actionPayload.accountName || actionPayload.account)) {
          const resolvedAcc = resolveAccount(actionPayload.accountName || actionPayload.account, allAccounts, defaultAccount);
          if (resolvedAcc) {
            actionPayload.accountId = resolvedAcc.accountId;
            actionPayload.accountName = resolvedAcc.accountName;
          }
        }

        const val = validateActionProposal({
          type: actionType,
          payload: actionPayload,
          userData
        });
        if (val.valid) {
          const pending = createPendingAction({
            type: actionType,
            payload: actionPayload,
            userId: authUser.uid,
            summary: rawProposal.summary || val.summary || 'Financial Action Proposal',
            amount: val.amount,
            category: val.category || actionPayload.categoryName,
            account: val.account || actionPayload.accountName,
            date: val.date
          });
          proposedActions.push(pending);
        } else {
          console.warn('[Action Proposal Validation Warning]:', val.error);
        }
      }
    }

    if (proposedActions.length > 0 && !finalReply) {
      finalReply = proposedActions.length === 1
        ? `I've prepared this action for your review: **${proposedActions[0].summary}**. Please confirm or cancel below.`
        : `I've prepared **${proposedActions.length} actions** for your review. Please confirm or cancel each card below.`;
    }

    const proposedAction = proposedActions[0] || null;

    return res.status(200).json({
      success: true,
      conversationId,
      reply: finalReply,
      proposedAction,
      proposedActions,
      provider: aiResult.provider,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('[KampusKash AI Error]', error);
    const statusCode = error.status || (error.code === 'CONFIG_MISSING' ? 503 : 500);
    return res.status(statusCode).json({
      error: statusCode >= 500
        ? "I'm having trouble connecting to my AI service. Please try again."
        : (error.message || 'Unable to process request.')
    });
  }
}

/**
 * Handle Financial Insights Request (Returns precomputed metrics, trends, and comparisons)
 */
export async function handleFinancialInsightsRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const rateCheck = checkRateLimit(authUser.uid);
    if (!rateCheck.allowed) {
      return res.status(429).json({ error: rateCheck.error });
    }

    const { month, userData = {} } = req.body || {};
    const transactions = Array.isArray(userData.transactions) ? userData.transactions : [];
    const categories = Array.isArray(userData.categories) ? userData.categories : [];
    const budgets = Array.isArray(userData.budgets) ? userData.budgets : [];
    const savingsGoals = Array.isArray(userData.savingsGoals) ? userData.savingsGoals : [];

    // Precompute verified metrics
    const summary = buildFinancialSummary(userData);
    const {
      calculateMonthlyCashFlow,
      calculateMonthToMonthComparison,
      detectSpendingTrends
    } = await import('./financialAnalysisService.js');

    const cashFlow = calculateMonthlyCashFlow(transactions, categories, month);
    const monthComparison = calculateMonthToMonthComparison(transactions, categories, month);
    const trends = detectSpendingTrends(transactions, categories, budgets, month);

    return res.status(200).json({
      success: true,
      month: cashFlow.monthInfo.yearMonth,
      cashFlow,
      monthComparison,
      trends,
      budgets,
      savingsGoals,
      student: summary.student,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('[Financial Insights Error]', error);
    return res.status(500).json({ error: 'Failed to generate financial insights.' });
  }
}

/**
 * Handle Budget Recommendation Request
 */
export async function handleBudgetRecommendationRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const rateCheck = checkRateLimit(authUser.uid);
    if (!rateCheck.allowed) {
      return res.status(429).json({ error: rateCheck.error });
    }

    const { monthlyIncome, userData = {} } = req.body || {};
    const { calculateBudgetRecommendation } = await import('./financialAnalysisService.js');

    const recommendation = calculateBudgetRecommendation({
      monthlyIncome: Number(monthlyIncome) || userData.profile?.monthlyBudget || 850,
      transactions: userData.transactions || [],
      categories: userData.categories || [],
      budgets: userData.budgets || [],
      savingsGoals: userData.savingsGoals || []
    });

    return res.status(200).json({
      success: true,
      recommendation,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Budget Recommendation Error]', error);
    return res.status(500).json({ error: 'Failed to generate budget recommendation.' });
  }
}

/**
 * Handle Savings Plan Feasibility Request
 */
export async function handleSavingsPlanRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const rateCheck = checkRateLimit(authUser.uid);
    if (!rateCheck.allowed) {
      return res.status(429).json({ error: rateCheck.error });
    }

    const { targetAmount, targetMonths, monthlySurplus, currentSavings } = req.body || {};
    const { calculateSavingsPlan } = await import('./financialAnalysisService.js');

    const plan = calculateSavingsPlan({
      targetAmount,
      targetMonths,
      monthlySurplus,
      currentSavings
    });

    return res.status(200).json({
      success: true,
      plan,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Savings Plan Error]', error);
    return res.status(500).json({ error: 'Failed to calculate savings plan.' });
  }
}

/**
 * Handle AI Action Execution (Approval-gated mutation)
 */
export async function handleExecuteActionRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const { actionId, id, userData = {}, overrideTransactions = null } = req.body || {};
    const targetActionId = actionId || id;
    if (!targetActionId) {
      return res.status(400).json({ error: 'Missing required actionId parameter.' });
    }

    const { executeAction } = await import('./actionService.js');
    const result = executeAction({
      actionId: targetActionId,
      userId: authUser.uid,
      userData,
      overrideTransactions
    });

    if (!result.success) {
      const statusCode = result.error.includes('expired') ? 410 : result.error.includes('already') ? 409 : result.error.includes('Security') ? 403 : 400;
      return res.status(statusCode).json({ success: false, error: result.error });
    }

    return res.status(200).json({
      success: true,
      actionId: result.actionId,
      actionType: result.actionType,
      message: result.message,
      resultRecord: result.resultRecord,
      updatedUserData: result.updatedUserData,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Action Execution Error]', error);
    return res.status(500).json({ error: 'Failed to execute action.' });
  }
}

/**
 * Handle AI Action Cancellation
 */
export async function handleCancelActionRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const { actionId, id } = req.body || {};
    const targetActionId = actionId || id;
    if (!targetActionId) {
      return res.status(400).json({ error: 'Missing required actionId parameter.' });
    }

    const { cancelAction } = await import('./actionService.js');
    const result = cancelAction({ actionId: targetActionId, userId: authUser.uid });

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.status(200).json({
      success: true,
      actionId: result.actionId,
      status: 'cancelled',
      message: result.message,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Action Cancel Error]', error);
    return res.status(500).json({ error: 'Failed to cancel action.' });
  }
}

/**
 * Handle AI Action History Request
 */
export async function handleActionHistoryRequest(req, res, options = {}) {
  try {
    let authUser;
    try {
      authUser = await authenticateRequest(req, options);
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const { getActionHistory } = await import('./actionService.js');
    const history = getActionHistory(authUser.uid);

    return res.status(200).json({
      success: true,
      history,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[Action History Error]', error);
    return res.status(500).json({ error: 'Failed to fetch action history.' });
  }
}


