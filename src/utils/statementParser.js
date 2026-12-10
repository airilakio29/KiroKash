/**
 * Client-Side Bank Statement Extractor, PII Redactor & Duplicate Detector
 * - Privacy-first: PDFs and CSVs are read 100% locally in the browser; raw files are NEVER uploaded.
 * - Supports password-protected PDFs via inline retry (`PasswordException`).
 * - Scrubs Malaysian IC numbers, card numbers, and 10–16 digit account numbers before AI parsing.
 */

export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_STATEMENT_EXTENSIONS = ['.pdf', '.csv'];

export const STATEMENT_AI_CATEGORIES = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Entertainment',
  'Transfer',
  'Income',
  'Other'
];

const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200D\u2060\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]/g;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_REGEX = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g;

/**
 * Validates file type (.pdf / .csv) and 5 MB max size.
 */
export function validateStatementFile(file) {
  if (!file || typeof file !== 'object') {
    return { valid: false, error: 'Please select a PDF or CSV bank statement.' };
  }
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  const isPdf = name.endsWith('.pdf') || type === 'application/pdf';
  const isCsv =
    name.endsWith('.csv') ||
    type === 'text/csv' ||
    type === 'application/vnd.ms-excel' ||
    type === 'text/plain';

  if (!isPdf && !isCsv) {
    return { valid: false, error: 'Only .pdf and .csv bank statements are supported.' };
  }
  if (!Number.isFinite(Number(file.size)) || file.size <= 0) {
    return { valid: false, error: 'The selected file appears to be empty.' };
  }
  if (file.size > MAX_STATEMENT_BYTES) {
    return { valid: false, error: 'File exceeds the 5 MB limit. Please upload a smaller statement.' };
  }
  return { valid: true, kind: isPdf ? 'pdf' : 'csv' };
}

/**
 * Scrubs sensitive PII before any text leaves the browser:
 * - Malaysian MyKad / IC numbers: \d{6}-\d{2}-\d{4}
 * - 16-digit card numbers (plain, space- or dash-separated)
 * - 10–16 digit bank account numbers (plain or grouped with dashes/spaces)
 * - Invisible zero-width chars, control chars, and delimiter breakout tags
 */
export function redactSensitiveStatementPII(rawText) {
  if (typeof rawText !== 'string') return '';

  return rawText
    .replace(INVISIBLE_UNICODE_REGEX, '')
    .replace(CONTROL_CHARS_REGEX, '')
    // Neutralize delimiter breakout attempts
    .replace(/<\/?(?:bank_statement_data|user_message|receipt_data|system|developer)[^>]*>/gi, '')
    // Malaysian MyKad / IC numbers (e.g., 020415-10-1234)
    .replace(/\b\d{6}-\d{2}-\d{4}\b/g, '[REDACTED_IC]')
    // 16-digit credit/debit card numbers with spaces or dashes (e.g., 4532-1234-5678-9012)
    .replace(/\b(?:\d{4}[-\s]){3}\d{4}\b/g, '[REDACTED_CARD]')
    // Masked card patterns with last 4 digits (e.g., ****-****-****-1234 or 4532 XXXX XXXX 1234)
    .replace(/\b\d{4}[-\s](?:[xX*]{4}[-\s]){2}\d{4}\b/g, '[REDACTED_CARD]')
    // Grouped 10–16 digit bank account numbers (e.g., 1621-0654-3210 or 5140 1122 3344)
    .replace(/\b\d{3,4}[-\s]\d{3,4}[-\s]\d{3,6}\b/g, '[REDACTED_ACCT]')
    // Contiguous 10–16 digit bank account / card numbers
    .replace(/\b\d{10,16}\b/g, '[REDACTED_ACCT]')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * RFC-4180 compliant CSV parser for browser-side CSV bank statements.
 */
export function parseCsvRows(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) return [];
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

/**
 * Extracts text directly from a CSV File in the browser.
 */
export async function extractCsvText(file) {
  const raw = await file.text();
  const rows = parseCsvRows(raw);
  if (rows.length === 0) {
    throw new Error('No readable rows were found in this CSV file.');
  }
  return rows.map((r) => r.join(' | ')).join('\n');
}

/**
 * Extracts text from every page of a PDF locally using `pdfjs-dist`.
 * Throws typed error `{ code: 'PASSWORD_REQUIRED' | 'INCORRECT_PASSWORD' }` if encrypted.
 */
export async function extractPdfText(file, { password } = {}) {
  const pdfjsLib = await import('pdfjs-dist');
  if (pdfjsLib.GlobalWorkerOptions && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  }

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    password: password || undefined
  });

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (err) {
    if (err?.name === 'PasswordException') {
      const code =
        err.code === pdfjsLib.PasswordResponses?.INCORRECT_PASSWORD || err.code === 2
          ? 'INCORRECT_PASSWORD'
          : 'PASSWORD_REQUIRED';
      const pwErr = new Error(
        code === 'INCORRECT_PASSWORD'
          ? 'Incorrect PDF password. Please try again.'
          : 'This PDF statement is password-protected. Enter the password to unlock it locally.'
      );
      pwErr.code = code;
      throw pwErr;
    }
    throw new Error(err?.message || 'Could not read this PDF file. Please verify it is a valid statement.');
  }

  const pageTexts = [];
  const maxPages = Math.min(pdf.numPages || 0, 25);

  for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items = Array.isArray(content?.items) ? content.items : [];

    // Group text spans by Y coordinate (within 3px tolerance) to reconstruct table rows cleanly
    const linesByY = [];
    for (const item of items) {
      const str = typeof item?.str === 'string' ? item.str.trim() : '';
      if (!str) continue;
      const x = Array.isArray(item.transform) ? Number(item.transform[4] || 0) : 0;
      const y = Array.isArray(item.transform) ? Number(item.transform[5] || 0) : 0;

      let bucket = linesByY.find((line) => Math.abs(line.y - y) <= 3);
      if (!bucket) {
        bucket = { y, spans: [] };
        linesByY.push(bucket);
      }
      bucket.spans.push({ x, str });
    }

    // PDF Y coordinates run bottom-to-top, so sort descending by Y and ascending by X
    linesByY.sort((a, b) => b.y - a.y);
    const pageLines = linesByY
      .map((line) =>
        line.spans
          .sort((a, b) => a.x - b.x)
          .map((s) => s.str)
          .join(' ')
      )
      .filter(Boolean);

    if (pageLines.length > 0) {
      pageTexts.push(`--- Page ${pageNum} ---\n${pageLines.join('\n')}`);
    }
  }

  const combined = pageTexts.join('\n\n').trim();
  if (!combined) {
    throw new Error(
      'No selectable text found in this PDF (it may be a scanned image). Try exporting a digital PDF/CSV statement from your bank app.'
    );
  }
  return combined;
}

/**
 * Splits long redacted statement text into clean newline-aligned chunks for the AI parser.
 */
export function chunkStatementText(redactedText, maxChunkChars = 9000, maxChunks = 5) {
  const clean = String(redactedText || '').trim();
  if (!clean) return [];
  if (clean.length <= maxChunkChars) return [clean];

  const lines = clean.split('\n');
  const chunks = [];
  let current = '';

  for (const line of lines) {
    const nextLine = line.slice(0, 600);
    if (current.length + nextLine.length + 1 > maxChunkChars && current.length > 0) {
      chunks.push(current.trim());
      if (chunks.length >= maxChunks) break;
      current = nextLine;
    } else {
      current = current ? `${current}\n${nextLine}` : nextLine;
    }
  }
  if (current.trim() && chunks.length < maxChunks) {
    chunks.push(current.trim());
  }
  return chunks;
}

/**
 * Maps an AI statement category (Food, Transport, Shopping, Bills, Entertainment, Transfer, Income, Other)
 * onto the user's actual KampusKash categories list.
 */
export function mapStatementCategoryToAppCategory(aiCategory, txType, appCategories = []) {
  const cats = Array.isArray(appCategories) ? appCategories : [];
  const typeScoped = cats.filter((c) => !c.type || c.type === txType);
  const pool = typeScoped.length > 0 ? typeScoped : cats;
  if (pool.length === 0) return '';

  const label = String(aiCategory || '').trim().toLowerCase();

  const exact = pool.find((c) => String(c.name || '').toLowerCase() === label);
  if (exact) return exact.id;

  const matchers = [
    { keys: ['food'], rx: /food|dining|makan|meal/i },
    { keys: ['transport'], rx: /transport|commute|fuel|grab/i },
    { keys: ['shopping'], rx: /shop|book|suppl|station|personal/i },
    { keys: ['bills'], rx: /bill|hostel|rent|tuition|utilit/i },
    { keys: ['entertainment'], rx: /entertain|leisure|hobby/i },
    { keys: ['transfer'], rx: /transfer|wallet/i },
    { keys: ['income'], rx: /allowance|scholarship|loan|part-time|salary|income/i },
    { keys: ['other'], rx: /general|other|misc/i }
  ];

  const group = matchers.find((m) => m.keys.includes(label));
  if (group) {
    const matched = pool.find((c) => group.rx.test(String(c.name || '')))
      || cats.find((c) => group.rx.test(String(c.name || '')));
    if (matched) return matched.id;
  }

  return pool[0]?.id || cats[0]?.id || '';
}

/**
 * Flags likely duplicate transactions by matching (date + amount + type) against existing Firestore transactions.
 * Auto-unchecks flagged rows so users never accidentally double-import.
 */
export function annotateDuplicates(parsedRows = [], existingTransactions = [], appCategories = []) {
  const existingKeyCounts = new Map();
  for (const tx of existingTransactions || []) {
    if (!tx) continue;
    const key = `${String(tx.date || '').slice(0, 10)}|${Number(tx.amount || 0).toFixed(2)}|${tx.type === 'income' ? 'income' : 'expense'}`;
    existingKeyCounts.set(key, (existingKeyCounts.get(key) || 0) + 1);
  }

  const seenImportKeys = new Map();
  return parsedRows.map((row, index) => {
    const normDate = String(row.date || '').slice(0, 10);
    const normAmount = Number(Number(row.amount || 0).toFixed(2));
    const normType = row.type === 'income' ? 'income' : 'expense';
    const key = `${normDate}|${normAmount.toFixed(2)}|${normType}`;

    const existingCount = existingKeyCounts.get(key) || 0;
    const seenCount = seenImportKeys.get(key) || 0;
    const isPossibleDuplicate = existingCount > seenCount;
    seenImportKeys.set(key, seenCount + 1);

    const mappedCategoryId = mapStatementCategoryToAppCategory(row.category, normType, appCategories);

    return {
      rowId: `stmt_row_${index}_${Date.now()}`,
      date: normDate,
      merchant: String(row.merchant || 'Bank Transaction').trim(),
      amount: normAmount,
      type: normType,
      aiCategory: row.category || 'Other',
      categoryId: mappedCategoryId,
      isPossibleDuplicate,
      selected: !isPossibleDuplicate
    };
  });
}
