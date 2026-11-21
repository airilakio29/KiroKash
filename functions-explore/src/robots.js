/**
 * Minimal robots.txt support (RFC 9309): user-agent groups, Allow/Disallow with
 * `*` and `$`, longest match wins, Allow wins ties.
 */

export function parseRobots(text = '') {
  const groups = [];
  let current = null;
  let lastWasAgent = false;

  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();

    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }

    lastWasAgent = false;
    if (!current) continue;
    if (field === 'allow' || field === 'disallow') {
      // An empty Disallow means "allow everything" and adds no rule.
      if (!value) continue;
      current.rules.push({ allow: field === 'allow', path: value });
    }
  }
  return groups;
}

function ruleToRegex(path) {
  const anchored = path.endsWith('$');
  const body = anchored ? path.slice(0, -1) : path;
  const escaped = body
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${escaped}${anchored ? '$' : ''}`);
}

/**
 * @param {string} robotsText robots.txt body
 * @param {string} agentToken product token of our crawler, e.g. "KampusKashDealsBot"
 * @param {string} pathWithQuery URL path plus query, e.g. "/promotion?page=2"
 */
export function isPathAllowed(robotsText, agentToken, pathWithQuery) {
  const groups = parseRobots(robotsText);
  const token = String(agentToken || '').toLowerCase();

  let selected = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  if (selected.length === 0) {
    selected = groups.filter((g) => g.agents.includes('*'));
  }
  if (selected.length === 0) return true;

  const rules = selected.flatMap((g) => g.rules);
  let best = null;
  for (const rule of rules) {
    if (!ruleToRegex(rule.path).test(pathWithQuery)) continue;
    const len = rule.path.replace(/[*$]/g, '').length;
    if (!best || len > best.len || (len === best.len && rule.allow && !best.allow)) {
      best = { len, allow: rule.allow };
    }
  }
  return best ? best.allow : true;
}
