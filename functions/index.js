/**
 * KampusKash Firebase Cloud Functions Entrypoint
 * Deploys chatFunction on Firebase v2 HTTPS with Secret Manager integration
 */

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { handleAIChatRequest } from './src/ai/chatFunction.js';
import { handleConnectRequest } from './src/connect/connectFunction.js';
import { handleDemoWalletRequest } from './src/connect/demoWalletFunction.js';
import { handleGroupCommunityRequest } from './src/connect/groupCommunityFunction.js';

// Secure Secret Manager declaration for GEMINI_API_KEY
export const geminiApiKey = defineSecret('GEMINI_API_KEY');

const ALLOWED_CORS_ORIGINS = [
  'https://kampuskash-82b7c.web.app',
  'https://kampuskash-82b7c.firebaseapp.com',
  'https://kampuskash.vercel.app',
  'https://kirokash.vercel.app',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
    : [])
];

/**
 * KampusKash AI Chat Cloud Function
 * Exposed securely with CORS allowlist and secret injection
 */
export const chatFunction = onRequest(
  {
    cors: ALLOWED_CORS_ORIGINS,
    secrets: [geminiApiKey],
    region: 'asia-southeast1', // Singapore (low latency for Malaysia)
    maxInstances: 10
  },
  async (req, res) => {
    const key = process.env.GEMINI_API_KEY || (typeof geminiApiKey.value === 'function' ? geminiApiKey.value() : null);
    await handleAIChatRequest(req, res, { apiKey: key });
  }
);

/**
 * KampusKash Connect — Friend Requests & Relationship Validation Cloud Function
 */
export const connectFunction = onRequest(
  {
    cors: ALLOWED_CORS_ORIGINS,
    region: 'asia-southeast1',
    maxInstances: 10
  },
  async (req, res) => {
    await handleConnectRequest(req, res);
  }
);

/**
 * KampusKash Connect — Phase 3: Atomic Demo Wallet & Simulated Transfers Cloud Function
 */
export const demoWalletFunction = onRequest(
  {
    cors: ALLOWED_CORS_ORIGINS,
    region: 'asia-southeast1',
    maxInstances: 10
  },
  async (req, res) => {
    await handleDemoWalletRequest(req, res);
  }
);

/**
 * KampusKash Connect — Phase 4: Groups, Savings Challenges & Community Moderation Cloud Function
 */
export const groupCommunityFunction = onRequest(
  {
    cors: ALLOWED_CORS_ORIGINS,
    region: 'asia-southeast1',
    maxInstances: 10
  },
  async (req, res) => {
    await handleGroupCommunityRequest(req, res);
  }
);

