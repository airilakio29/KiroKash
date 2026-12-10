/**
 * Client-Side AI Security & Sanitization Helpers (OWASP LLM Top 10)
 * - Strips zero-width / invisible Unicode & control characters
 * - Enforces 1000-char chat input cap and per-user client rate limits / cooldowns
 * - Strips dangerous URLs (javascript:, data:, untrusted external Markdown links & image embeds)
 * - Validates strict receipt JSON schema before pre-filling Add Transaction modal
 * - Scopes financial context strictly to auth.currentUser.uid
 */

export const MAX_AI_CHAT_CHARS = 1000;
export const MAX_RECEIPT_AMOUNT_RM = 50000;

const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200D\u2060\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g;

const TRUSTED_LINK_HOSTS = new Set([
  'kampuskash.vercel.app',
  'kirokash.vercel.app',
  'kampuskash-82b7c.web.app',
  'kampuskash-82b7c.firebaseapp.com'
]);

const clientRateBuckets = new Map();

const CLIENT_RATE_POLICIES = {
  chat: { maxRequests: 12, windowMs: 60_000, cooldownMs: 2_000 },
  receipt: { maxRequests: 8, windowMs: 60_000, cooldownMs: 3_000 }
};

/**
 * Strip invisible zero-width Unicode chars, bidi overrides, and control chars; cap length.
 */
export function sanitizeAIChatInput(input, maxLen = MAX_AI_CHAT_CHARS) {
  if (typeof input !== 'string') return '';
  return input
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .replace(CONTROL_CHARS_REGEX, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Client-side per-user rate limiting (cooldown + per-minute cap) to prevent spam & API credit drain.
 */
export function checkClientAiRateLimit(bucket = 'chat', uid = 'anon') {
  const policy = CLIENT_RATE_POLICIES[bucket] || CLIENT_RATE_POLICIES.chat;
  const key = `${bucket}:${String(uid || 'anon')}`;
  const now = Date.now();
  const prev = clientRateBuckets.get(key) || [];
  const recent = prev.filter((t) => now - t < policy.windowMs);

  if (recent.length > 0) {
    const elapsed = now - recent[recent.length - 1];
    if (elapsed < policy.cooldownMs) {
      const waitSec = Math.max(1, Math.ceil((policy.cooldownMs - elapsed) / 1000));
      return {
        allowed: false,
        error: `Please wait ${waitSec}s before sending another ${bucket === 'receipt' ? 'receipt scan' : 'message'}.`
      };
    }
  }

  if (recent.length >= policy.maxRequests) {
    const retrySec = Math.max(1, Math.ceil((policy.windowMs - (now - recent[0])) / 1000));
    return {
      allowed: false,
      error: `Too many requests. Please wait ${retrySec}s before trying again.`
    };
  }

  recent.push(now);
  clientRateBuckets.set(key, recent);
  return { allowed: true };
}

export function resetClientAiRateLimitsForTesting() {
  clientRateBuckets.clear();
}

/**
 * Returns true ONLY for safe internal relative paths or trusted KampusKash HTTPS origins.
 * Blocks javascript:, vbscript:, data:, file:, blob:, and untrusted external URLs.
 */
export function isSafeMarkdownUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const cleaned = rawUrl
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .replace(CONTROL_CHARS_REGEX, '')
    .trim();
  if (!cleaned) return false;

  // Explicitly forbid dangerous URI schemes (case-insensitive, ignoring whitespace obfuscation)
  const compact = cleaned.replace(/\s+/g, '').toLowerCase();
  if (/^(?:javascript|vbscript|data|file|blob):/i.test(compact)) {
    return false;
  }

  // Allow safe internal relative paths like /budgets or /transactions (reject protocol-relative //evil.com)
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'https:' && TRUSTED_LINK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Strips dangerous Markdown links, Markdown image embeds (data exfiltration vector),
 * javascript: URLs, leaked delimiter tags, and invisible Unicode from LLM output.
 */
export function sanitizeMarkdownOutput(text) {
  if (!text || typeof text !== 'string') return '';

  return text
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .replace(CONTROL_CHARS_REGEX, '')
    .replace(/<\/?(?:user_message|receipt_data|USER_FINANCIAL_DATA)>/gi, '')
    // Strip Markdown image embeds ![alt](url) completely so prompt injections cannot exfiltrate data via external img fetches
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt) => (alt ? `[${alt}]` : ''))
    // Neutralize Markdown links [label](url): block javascript: and untrusted external URLs
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, url) => (
      isSafeMarkdownUrl(url) ? `[${label}](${url.trim()})` : label
    ))
    // Strip bare javascript:, vbscript:, data: schemes
    .replace(/\b(?:javascript|vbscript|data):[^\s)'"`<>]*/gi, '[BLOCKED_LINK]');
}

/**
 * Strict receipt output schema validator before pre-filling Add Transaction modal.
 * Enforces: { isReceipt, merchant, amount, total, date, category }
 */
export function validateReceiptScanOutput(raw, allowedCategories = []) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.isReceipt === false) {
    return null;
  }

  const merchant = typeof raw.merchant === 'string'
    ? sanitizeAIChatInput(raw.merchant, 80).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
    : '';

  const rawNum = raw.amount !== undefined && raw.amount !== null ? raw.amount : raw.total;
  let amount = typeof rawNum === 'string' ? Number(rawNum.replace(/[^0-9.]/g, '')) : Number(rawNum);
  amount = Number.isFinite(amount) && amount > 0 && amount <= MAX_RECEIPT_AMOUNT_RM
    ? Math.round(amount * 100) / 100
    : null;

  let date = null;
  if (typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) {
    const d = new Date(`${raw.date}T00:00:00Z`);
    const nowMs = Date.now();
    if (
      !Number.isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === raw.date &&
      d.getTime() >= nowMs - 10 * 365 * 86400000 &&
      d.getTime() <= nowMs + 7 * 86400000
    ) {
      date = raw.date;
    }
  }

  let category = null;
  if (typeof raw.category === 'string' && raw.category.trim()) {
    const wanted = sanitizeAIChatInput(raw.category, 60).toLowerCase();
    if (Array.isArray(allowedCategories) && allowedCategories.length > 0) {
      category = allowedCategories.find((name) => String(name || '').toLowerCase() === wanted) || null;
    } else {
      category = sanitizeAIChatInput(raw.category, 60);
    }
  }

  return {
    isReceipt: true,
    merchant,
    amount,
    total: amount,
    date,
    category
  };
}

/**
 * Strictly scopes client financial context to auth.currentUser.uid before sending to Kash AI.
 */
export function scopeClientFinancialPayload(userData = {}, authUid = null) {
  const effectiveUid = authUid || userData?.user?.id || userData?.profile?.id || null;
  const rawProfile = userData?.user || userData?.profile || {};

  if (authUid && rawProfile.id && String(rawProfile.id) !== String(authUid)) {
    throw new Error('Security check failed: financial context does not match the signed-in user.');
  }

  const filterOwned = (items) =>
    Array.isArray(items)
      ? items.filter((item) => {
          if (!item || typeof item !== 'object') return false;
          const owner = item.userId || item.uid;
          return !owner || !effectiveUid || String(owner) === String(effectiveUid);
        })
      : [];

  return {
    profile: {
      id: effectiveUid,
      username: sanitizeAIChatInput(String(rawProfile.username || rawProfile.displayName || 'Student'), 60),
      university: sanitizeAIChatInput(String(rawProfile.university || ''), 80),
      currency: sanitizeAIChatInput(String(rawProfile.currency || 'RM'), 8),
      monthlyBudget: Number.isFinite(Number(rawProfile.monthlyBudget)) ? Number(rawProfile.monthlyBudget) : null
    },
    accounts: filterOwned(userData?.accounts),
    transactions: filterOwned(userData?.transactions),
    budgets: filterOwned(userData?.budgets),
    savingsGoals: filterOwned(userData?.savingsGoals),
    categories: filterOwned(userData?.categories)
  };
}
