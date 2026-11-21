/**
 * Polite HTTP client for the deal crawler:
 * - identifies itself with a descriptive User-Agent
 * - checks robots.txt before every request (cached per origin for the run)
 * - waits at least `minDelayMs` between requests to the same host
 * - times out slow responses
 */

import { isPathAllowed } from './robots.js';

export const CRAWLER_AGENT_TOKEN = 'KampusKashDealsBot';
export const CRAWLER_USER_AGENT =
  `${CRAWLER_AGENT_TOKEN}/1.0 (+https://kampuskash-82b7c.web.app; student budgeting app deal listings)`;

export class RobotsDisallowedError extends Error {
  constructor(url) {
    super(`robots.txt disallows ${url}`);
    this.name = 'RobotsDisallowedError';
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createPoliteFetcher({
  fetchImpl = globalThis.fetch,
  minDelayMs = 1500,
  timeoutMs = 15000,
  maxBytes = 3_000_000
} = {}) {
  const robotsByOrigin = new Map();
  const lastRequestByHost = new Map();

  async function rawGet(url, accept) {
    const host = new URL(url).host;
    const last = lastRequestByHost.get(host) || 0;
    const wait = last + minDelayMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestByHost.set(host, Date.now());

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': CRAWLER_USER_AGENT, Accept: accept },
        redirect: 'follow',
        signal: controller.signal
      });
      const body = await res.text();
      if (body.length > maxBytes) {
        throw new Error(`Response too large from ${url}`);
      }
      return { status: res.status, ok: res.ok, body };
    } finally {
      clearTimeout(timer);
    }
  }

  async function getRobots(origin) {
    if (robotsByOrigin.has(origin)) return robotsByOrigin.get(origin);
    let policy;
    try {
      const res = await rawGet(`${origin}/robots.txt`, 'text/plain,*/*');
      if (res.ok) {
        // Some sites answer /robots.txt with an HTML page; that has no rules.
        policy = { mode: 'rules', text: /<html/i.test(res.body.slice(0, 500)) ? '' : res.body };
      } else if (res.status >= 400 && res.status < 500) {
        policy = { mode: 'allow-all' }; // RFC 9309: unavailable => allowed
      } else {
        policy = { mode: 'deny-all' }; // server error => assume disallowed
      }
    } catch {
      policy = { mode: 'deny-all' };
    }
    robotsByOrigin.set(origin, policy);
    return policy;
  }

  async function isAllowed(url) {
    const parsed = new URL(url);
    const policy = await getRobots(parsed.origin);
    if (policy.mode === 'allow-all') return true;
    if (policy.mode === 'deny-all') return false;
    return isPathAllowed(policy.text, CRAWLER_AGENT_TOKEN, `${parsed.pathname}${parsed.search}`);
  }

  async function get(url, { accept = 'text/html,application/xhtml+xml' } = {}) {
    if (!(await isAllowed(url))) throw new RobotsDisallowedError(url);
    const res = await rawGet(url, accept);
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return res.body;
  }

  async function getJson(url) {
    const body = await get(url, { accept: 'application/json' });
    return JSON.parse(body);
  }

  return { get, getJson, isAllowed };
}
