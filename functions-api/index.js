/**
 * KampusKash AI assistant API (separate "api" functions codebase).
 *
 * Firebase Hosting rewrites /api/** to this function, so the web app's
 * relative /api/ai/... calls work on the live site. Routes match server.js.
 *
 * The handlers in functions/src/ai only decode the ID token. Here every
 * /api/ai request is first checked with Firebase Admin verifyIdToken, so a
 * forged token cannot use the Groq key.
 *
 * Deploy:  npx firebase deploy --only functions:api --project kampuskash-82b7c
 * Key:     npx firebase functions:secrets:set GROQ_API_KEY --project kampuskash-82b7c
 *          (redeploy after changing it)
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import express from 'express';
import {
  handleAIChatRequest,
  handleFinancialInsightsRequest,
  handleBudgetRecommendationRequest,
  handleSavingsPlanRequest,
  handleExecuteActionRequest,
  handleCancelActionRequest,
  handleActionHistoryRequest
} from './src/ai/chatFunction.js';
import { handleReceiptScanRequest } from './src/ai/receiptScan.js';
import { handleStatementParseRequest } from './src/ai/statementParser.js';

const groqApiKey = defineSecret('GROQ_API_KEY');

if (getApps().length === 0) initializeApp();

const app = express();

app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    appName: 'KampusKash API',
    aiProvider: 'groq',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/ai', async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing or invalid Bearer token.' });
  }
  try {
    req.verifiedUser = await getAuth().verifyIdToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired sign-in. Please log in again.' });
  }
});

app.post('/api/ai/chat', (req, res) => handleAIChatRequest(req, res));
app.post('/api/ai/insights', (req, res) => handleFinancialInsightsRequest(req, res));
app.post('/api/ai/budget-recommendation', (req, res) => handleBudgetRecommendationRequest(req, res));
app.post('/api/ai/savings-plan', (req, res) => handleSavingsPlanRequest(req, res));
app.post('/api/ai/action/execute', (req, res) => handleExecuteActionRequest(req, res));
app.post('/api/ai/action/cancel', (req, res) => handleCancelActionRequest(req, res));
app.get('/api/ai/action/history', (req, res) => handleActionHistoryRequest(req, res));
app.post('/api/ai/receipt', (req, res) => handleReceiptScanRequest(req, res));
app.post('/api/ai/statement', (req, res) => handleStatementParseRequest(req, res));

app.use((req, res) => {
  res.status(404).json({ error: 'API route not found' });
});

export const api = onRequest(
  {
    region: 'asia-southeast1',
    memory: '256MiB',
    timeoutSeconds: 60,
    // Pending AI actions and rate limits are kept in memory, so all requests
    // must reach the same instance between proposing and approving an action.
    maxInstances: 1,
    concurrency: 40,
    secrets: [groqApiKey]
  },
  app
);
