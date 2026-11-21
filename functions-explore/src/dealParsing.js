/**
 * Turns free-text promotion copy into structured deal fields.
 * Only reports what the text says; unknown values stay null.
 */

const MONTHS = {
  jan: 0, january: 0, januari: 0,
  feb: 1, february: 1, februari: 1,
  mar: 2, march: 2, mac: 2,
  apr: 3, april: 3,
  may: 4, mei: 4,
  jun: 5, june: 5,
  jul: 6, july: 6, julai: 6,
  aug: 7, august: 7, ogos: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, okt: 9, oktober: 9,
  nov: 10, november: 10,
  dec: 11, december: 11, dis: 11, disember: 11
};

const MONTH_PATTERN =
  'jan(?:uary|uari)?|feb(?:ruary|ruari)?|mar(?:ch)?|mac|apr(?:il)?|may|mei|jun(?:e)?|jul(?:y|ai)?|aug(?:ust)?|ogos|sep(?:t(?:ember)?)?|oct(?:ober)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?|dis(?:ember)?';

function toIsoDate(year, monthIndex, day) {
  const d = new Date(Date.UTC(year, monthIndex, day));
  if (d.getUTCMonth() !== monthIndex || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

/**
 * Finds the validity window in promotion text.
 * Returns { startDate, expiryDate } as YYYY-MM-DD strings or null.
 */
export function parseValidity(text = '', now = new Date()) {
  const source = String(text).replace(/\u00a0/g, ' ');
  const dates = [];
  const currentYear = now.getUTCFullYear();

  // "6 – 30 November 2026" (day range sharing month and year)
  const dayRange = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|–|—|to|until|hingga|sehingga)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\.?,?\\s*(\\d{4})?`,
    'gi'
  );
  for (const m of source.matchAll(dayRange)) {
    const month = MONTHS[m[3].toLowerCase()];
    const year = m[4] ? Number(m[4]) : currentYear;
    const start = toIsoDate(year, month, Number(m[1]));
    const end = toIsoDate(year, month, Number(m[2]));
    if (start) dates.push(start);
    if (end) dates.push(end);
  }

  // "6 November 2026", "6th Nov", "30 Dec, 2026"
  const dayMonth = new RegExp(
    `\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\.?,?\\s*(\\d{4})?\\b`,
    'gi'
  );
  for (const m of source.matchAll(dayMonth)) {
    const month = MONTHS[m[2].toLowerCase()];
    const year = m[3] ? Number(m[3]) : currentYear;
    const iso = toIsoDate(year, month, Number(m[1]));
    if (iso) dates.push(iso);
  }

  // "November 6, 2026"
  const monthDay = new RegExp(`\\b(${MONTH_PATTERN})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'gi');
  for (const m of source.matchAll(monthDay)) {
    const iso = toIsoDate(Number(m[3]), MONTHS[m[1].toLowerCase()], Number(m[2]));
    if (iso) dates.push(iso);
  }

  // "31/12/2026" or "31-12-2026" (Malaysian day-first order)
  for (const m of source.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) {
    const iso = toIsoDate(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (iso) dates.push(iso);
  }

  // Ignore dates that are clearly not about this promotion (e.g. founding years).
  const plausible = dates.filter((d) => {
    const year = Number(d.slice(0, 4));
    return year >= currentYear - 1 && year <= currentYear + 2;
  });
  if (plausible.length === 0) return { startDate: null, expiryDate: null };

  plausible.sort();
  const startDate = plausible[0];
  const expiryDate = plausible[plausible.length - 1];
  return { startDate: startDate === expiryDate ? null : startDate, expiryDate };
}

/**
 * Detects the headline offer in a promotion's title and text.
 * Returns { discountType, discountValue }.
 */
export function detectDiscount(title = '', text = '') {
  const haystack = `${title}\n${text}`;

  if (/\b(buy\s*(1|one)\s*(free|get)\s*(1|one)|b1f1|1\s*free\s*1|beli\s*1\s*percuma\s*1)\b/i.test(haystack)) {
    return { discountType: 'bogo', discountValue: 'BUY 1 FREE 1' };
  }

  // Skip tax/charge mentions such as "inclusive of 6% SST and 10% Service Charge".
  const pct = [...haystack.matchAll(/\b(up\s*to\s*)?(\d{1,2})\s*%\s*(off|discount|savings?|diskaun|rebate|cashback)?/gi)]
    .find((m) => {
      const after = haystack.slice(m.index, m.index + m[0].length + 25);
      const before = haystack.slice(Math.max(0, m.index - 25), m.index);
      return !/tax|sst|gst|cukai|service\s*charge|caj\s*perkhidmatan/i.test(after) && !/(inclusive|exclusive|termasuk|subject to)[\s\w]*$/i.test(before);
    });
  if (pct && Number(pct[2]) > 0) {
    const label = `${pct[1] ? 'UP TO ' : ''}${pct[2]}% ${/cashback|rebate/i.test(pct[3] || '') ? 'CASHBACK' : 'OFF'}`;
    return { discountType: 'percentage', discountValue: label };
  }

  const rmOff = haystack.match(/\bRM\s?(\d+(?:\.\d{1,2})?)\s*(off|discount|diskaun)\b/i);
  if (rmOff) {
    return { discountType: 'fixed', discountValue: `RM ${Number(rmOff[1]).toFixed(2)} OFF` };
  }

  const price =
    haystack.match(/\b(?:just|only|from|at|for|hanya|dari)\s*RM\s?(\d+(?:\.\d{1,2})?)/i) ||
    haystack.match(/\bRM\s?(\d+(?:\.\d{1,2})?)\s*(?:each|only|nett|sahaja)\b/i);
  if (price) {
    return { discountType: 'price', discountValue: `RM ${Number(price[1]).toFixed(2)}` };
  }

  if (/\bfree\b|\bpercuma\b/i.test(title)) {
    return { discountType: 'freebie', discountValue: 'FREE ITEM' };
  }

  return { discountType: 'promo', discountValue: 'PROMO' };
}

/** Status at a given moment, using Malaysia's calendar day. */
export function computeDealStatus(expiryDate, now = new Date()) {
  if (!expiryDate) return 'active';
  const todayMy = new Date(now.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  if (expiryDate < todayMy) return 'expired';
  const daysLeft = (Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${todayMy}T00:00:00Z`)) / 86400000;
  return daysLeft <= 3 ? 'expiring_soon' : 'active';
}
