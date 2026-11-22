/**
 * Receipt scanning: reads merchant, total, date and a category guess from a
 * photo of a physical receipt with a Groq vision model.
 *
 * The image is forwarded to Groq once and never stored or logged. Entry
 * points (server.js, functions-api) verify the ID token signature before
 * this handler runs; here it is only decoded for the uid used in rate limits.
 */

import { checkRateLimit, verifyFirebaseTokenClaims } from './chatFunction.js';

const DEFAULT_VISION_MODEL = 'qwen/qwen3.8-27b';
// Groq accepts base64 images up to 4 MB. The client resizes well below this.
const MAX_IMAGE_BASE64_CHARS = 4 * 1024 * 1024;
const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_TOTAL_RM = 100000;

function buildPrompt(categoryNames, today) {
  const categoryLine = categoryNames.length
    ? `Pick "category" from exactly one of: ${categoryNames.map((n) => JSON.stringify(n)).join(', ')}. Use null if none fit.`
    : 'Set "category" to null.';

  return [
    'You read photos of shop receipts, mostly from Malaysia (amounts in RM).',
    'Reply with one JSON object only, no markdown:',
    '{"isReceipt":true,"merchant":"","total":0,"date":"YYYY-MM-DD","category":null}',
    'Rules:',
    '- "merchant": the shop or business name printed at the top, in normal capitalisation.',
    '- "total": the final amount paid, after SST, service charge, discounts and rounding (lines like TOTAL, GRAND TOTAL, JUMLAH, NET TOTAL, AMOUNT DUE). Never use CASH, TENDERED, CHANGE or BAKI. Number only.',
    `- "date": the receipt date as YYYY-MM-DD. Malaysian receipts write DD/MM/YYYY. Today is ${today}. Use null if not printed.`,
    `- ${categoryLine}`,
    '- Use null for anything you cannot read clearly. Do not guess numbers.',
    '- If the photo is not a receipt or invoice, reply {"isReceipt":false}.'
  ].join('\n');
}

export function parseReceiptReply(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function normaliseReceiptResult(raw, categoryNames = []) {
  if (!raw || typeof raw !== 'object' || raw.isReceipt === false) {
    return { isReceipt: false };
  }

  const merchant = typeof raw.merchant === 'string'
    ? raw.merchant.replace(/\s+/g, ' ').trim().slice(0, 80)
    : '';

  let total = typeof raw.total === 'string' ? Number(raw.total.replace(/[^0-9.]/g, '')) : Number(raw.total);
  total = Number.isFinite(total) && total > 0 && total < MAX_TOTAL_RM ? Math.round(total * 100) / 100 : null;

  const date = isValidIsoDate(raw.date) ? raw.date : null;

  const wanted = typeof raw.category === 'string' ? raw.category.trim().toLowerCase() : '';
  const category = wanted ? categoryNames.find((n) => n.toLowerCase() === wanted) || null : null;

  return { isReceipt: true, merchant, total, date, category };
}

async function callGroqVision({ apiKey, model, prompt, image }) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 400,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: image } }
          ]
        }
      ]
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data?.error?.message || `Groq API responded with HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return data.choices?.[0]?.message?.content || '';
}

export async function handleReceiptScanRequest(req, res, options = {}) {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: Missing or invalid Bearer token.' });
    }

    let authUser;
    try {
      authUser = verifyFirebaseTokenClaims(
        authHeader.split('Bearer ')[1].trim(),
        process.env.VITE_FIREBASE_PROJECT_ID || 'kampuskash-82b7c'
      );
    } catch (authErr) {
      return res.status(401).json({ error: `Unauthorized: ${authErr.message}` });
    }

    const rateCheck = checkRateLimit(authUser.uid);
    if (!rateCheck.allowed) {
      return res.status(429).json({ error: rateCheck.error });
    }

    const { image, categories = [], today } = req.body || {};
    if (typeof image !== 'string' || image.length > MAX_IMAGE_BASE64_CHARS || !IMAGE_DATA_URL.test(image)) {
      return res.status(400).json({ error: 'Please send a JPEG, PNG or WebP photo under 3 MB.' });
    }

    const categoryNames = Array.isArray(categories)
      ? categories
        .filter((n) => typeof n === 'string' && n.trim())
        .map((n) => n.trim().slice(0, 60))
        .slice(0, 50)
      : [];
    const todayIso = isValidIsoDate(today) ? today : new Date().toISOString().slice(0, 10);

    const apiKey = (process.env.GROQ_API_KEY || options.apiKey || '').trim();
    if (!apiKey || apiKey === 'your_groq_api_key_here') {
      return res.status(503).json({ error: 'Receipt scanning is not configured on the server.' });
    }

    const callVision = options.callVision || callGroqVision;
    const replyText = await callVision({
      apiKey,
      model: process.env.GROQ_VISION_MODEL || options.model || DEFAULT_VISION_MODEL,
      prompt: buildPrompt(categoryNames, todayIso),
      image
    });

    const result = normaliseReceiptResult(parseReceiptReply(replyText), categoryNames);
    if (!result.isReceipt) {
      return res.status(422).json({ error: "That doesn't look like a receipt. Try again with the whole receipt in view." });
    }

    return res.status(200).json({ success: true, receipt: result });
  } catch (error) {
    console.error('[Receipt Scan Error]', error.message);
    const status = error.status === 429 ? 429 : 502;
    return res.status(status).json({
      error: status === 429
        ? 'The receipt reader is busy. Please try again in a minute.'
        : "Couldn't read the receipt right now. Please try again."
    });
  }
}
