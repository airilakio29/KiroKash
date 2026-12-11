/**
 * Client-side AI Action JSON Extractor & Stripper
 *
 * Mirrors functions/src/ai/actionParser.js for browser-side safety so raw action JSON
 * blocks (```json, ```action, ```, or unfenced raw JSON) NEVER render inside chat bubbles,
 * including older saved conversations loaded from Firestore or LocalStorage.
 */

export const SUPPORTED_ACTION_TYPES = new Set([
  'CREATE_BUDGET',
  'UPDATE_BUDGET',
  'CREATE_SAVINGS_GOAL',
  'UPDATE_SAVINGS_GOAL',
  'CREATE_TRANSACTION',
  'CREATE_TRANSACTIONS_BATCH',
  'SEARCH_TRANSACTIONS',
  'GENERATE_FINANCIAL_REPORT'
]);

const KNOWN_PAYLOAD_KEYS = [
  'amount',
  'title',
  'categoryId',
  'categoryName',
  'category',
  'accountId',
  'accountName',
  'account',
  'date',
  'note',
  'transactions',
  'monthlyLimit',
  'period',
  'targetAmount',
  'targetDate',
  'currentAmount',
  'goalId',
  'month',
  'query'
];

export function isActionObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const rawType = String(obj.type || obj.actionType || '').trim().toUpperCase();
  if (SUPPORTED_ACTION_TYPES.has(rawType)) return true;
  if (Array.isArray(obj.transactions) && obj.transactions.length > 0 && obj.transactions.every((t) => t && typeof t === 'object' && t.amount !== undefined)) {
    return true;
  }
  return false;
}

export function normalizeActionObject(obj) {
  const rawType = String(obj.type || obj.actionType || '').trim().toUpperCase();
  const hasTopLevelTxArray = Array.isArray(obj.transactions) && obj.transactions.length > 0;
  const hasNestedTxArray = Array.isArray(obj.payload?.transactions) && obj.payload.transactions.length > 0;
  const actionType = (!rawType && hasTopLevelTxArray) || ((rawType === 'CREATE_TRANSACTION' || rawType === 'CREATE_TRANSACTIONS_BATCH') && (hasTopLevelTxArray || hasNestedTxArray))
    ? 'CREATE_TRANSACTIONS_BATCH'
    : rawType;
  const basePayload =
    obj.payload && typeof obj.payload === 'object' && !Array.isArray(obj.payload)
      ? { ...obj.payload }
      : obj.details && typeof obj.details === 'object' && !Array.isArray(obj.details)
        ? { ...obj.details }
        : {};

  for (const key of KNOWN_PAYLOAD_KEYS) {
    if (basePayload[key] === undefined && obj[key] !== undefined) {
      basePayload[key] = obj[key];
    }
  }

  return {
    type: actionType,
    payload: basePayload,
    summary: typeof obj.summary === 'string' ? obj.summary.trim() : ''
  };
}

function findBalancedJsonSpans(text) {
  const spans = [];
  const len = text.length;
  let i = 0;

  while (i < len) {
    const ch = text[i];
    if (ch !== '{' && ch !== '[') {
      i += 1;
      continue;
    }

    const openChar = ch;
    const closeChar = ch === '{' ? '}' : ']';
    let depth = 0;
    let inString = false;
    let escaped = false;
    let j = i;
    let foundEnd = -1;

    while (j < len) {
      const c = text[j];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '"') {
          inString = false;
        }
      } else {
        if (c === '"') {
          inString = true;
        } else if (c === openChar) {
          depth += 1;
        } else if (c === closeChar) {
          depth -= 1;
          if (depth === 0) {
            foundEnd = j + 1;
            break;
          }
        }
      }
      j += 1;
    }

    if (foundEnd !== -1) {
      spans.push({ start: i, end: foundEnd, raw: text.slice(i, foundEnd) });
      i = foundEnd;
    } else {
      i += 1;
    }
  }

  return spans;
}

function parseActionSnippet(snippet) {
  const trimmed = String(snippet || '').trim();
  if (!trimmed) return null;

  try {
    const parsed = JSON.parse(trimmed);
    if (isActionObject(parsed)) return [normalizeActionObject(parsed)];
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isActionObject)) {
      return parsed.map(normalizeActionObject);
    }
    return null;
  } catch {
    // Fall through to multi-object scan
  }

  const spans = findBalancedJsonSpans(trimmed);
  if (spans.length === 0) return null;

  let nonJsonLeftover = '';
  let cursor = 0;
  for (const s of spans) {
    nonJsonLeftover += trimmed.slice(cursor, s.start);
    cursor = s.end;
  }
  nonJsonLeftover += trimmed.slice(cursor);
  if (nonJsonLeftover.replace(/[\s,;]+/g, '').length > 0) {
    return null;
  }

  const collected = [];
  for (const span of spans) {
    try {
      const parsed = JSON.parse(span.raw);
      if (isActionObject(parsed)) {
        collected.push(normalizeActionObject(parsed));
      } else if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isActionObject)) {
        collected.push(...parsed.map(normalizeActionObject));
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  return collected.length > 0 ? collected : null;
}

export function deduplicateActions(actions = []) {
  const seen = new Set();
  const unique = [];
  for (const act of actions) {
    if (!act) continue;
    const norm = isActionObject(act) ? normalizeActionObject(act) : act;
    const key = `${norm.type}:${JSON.stringify(norm.payload || {})}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(norm);
    }
  }
  return unique;
}

function cleanResidualText(text) {
  return String(text || '')
    .replace(/^[ \t]*(?:#{1,4}\s*)?(?:action\s*(?:json|payload|block)s?|json\s*(?:action|payload|block)s?)[:\s]*$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractAndStripActionBlocks(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { cleanText: '', actions: [] };
  }

  const extracted = [];

  const fenceRegex = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n?([\s\S]*?)```/g;
  let working = rawText.replace(fenceRegex, (fullMatch, lang = '', body = '') => {
    const lowerLang = String(lang || '').trim().toLowerCase();
    const isActionFence = lowerLang === 'action';
    const isCandidateFence = isActionFence || lowerLang === '' || lowerLang === 'json' || lowerLang === 'jsonc';

    if (!isCandidateFence) {
      return fullMatch;
    }

    const parsedActions = parseActionSnippet(body);
    if (parsedActions && parsedActions.length > 0) {
      extracted.push(...parsedActions);
      return '';
    }

    if (isActionFence) {
      return '';
    }

    return fullMatch;
  });

  const spans = findBalancedJsonSpans(working);
  if (spans.length > 0) {
    const spansToRemove = [];
    for (const span of spans) {
      try {
        const parsed = JSON.parse(span.raw);
        if (isActionObject(parsed)) {
          extracted.push(normalizeActionObject(parsed));
          spansToRemove.push(span);
        } else if (Array.isArray(parsed) && parsed.length > 0 && parsed.every(isActionObject)) {
          extracted.push(...parsed.map(normalizeActionObject));
          spansToRemove.push(span);
        }
      } catch {
        // Ignore non-JSON braces in prose
      }
    }

    if (spansToRemove.length > 0) {
      let rebuilt = '';
      let cursor = 0;
      for (const s of spansToRemove) {
        rebuilt += working.slice(cursor, s.start);
        cursor = s.end;
      }
      rebuilt += working.slice(cursor);
      working = rebuilt;
    }
  }

  return {
    cleanText: cleanResidualText(working),
    actions: deduplicateActions(extracted)
  };
}

/**
 * Convert a raw extracted action object into a normalized ActionConfirmationCard model
 * (used defensively when hydrating client-extracted or legacy saved messages).
 */
export function toClientConfirmationAction(rawAction, index = 0, seed = 'msg') {
  const norm = normalizeActionObject(rawAction);
  const p = norm.payload || {};
  const isBatch = norm.type === 'CREATE_TRANSACTIONS_BATCH' && Array.isArray(p.transactions);
  const batchTotal = isBatch
    ? p.transactions.reduce((sum, tx) => sum + (Number(tx?.amount) || 0), 0)
    : null;
  const amount = isBatch ? batchTotal : (p.amount ?? p.monthlyLimit ?? p.targetAmount ?? null);
  const category = isBatch ? null : (p.categoryName || p.category || null);
  const account = isBatch ? null : (p.accountName || p.account || null);
  const date = p.date || p.targetDate || (isBatch ? p.transactions[0]?.date : null) || null;
  const id = rawAction.actionId || rawAction.id || `client-act-${seed}-${index}`;

  return {
    actionId: id,
    id,
    type: norm.type,
    actionType: norm.type,
    payload: p,
    details: p,
    summary: norm.summary || (isBatch
      ? `Record ${p.transactions.length} transaction${p.transactions.length === 1 ? '' : 's'} (RM${Number(batchTotal || 0).toFixed(2)})`
      : `Proposed ${norm.type.replace(/_/g, ' ').toLowerCase()}`),
    amount: amount !== null && amount !== undefined ? Number(amount) : undefined,
    category,
    account,
    date,
    status: rawAction.status || 'pending',
    executed: Boolean(rawAction.executed || rawAction.status === 'approved'),
    requiresConfirmation: true,
    isClientFallback: !rawAction.actionId && !rawAction.id
  };
}
