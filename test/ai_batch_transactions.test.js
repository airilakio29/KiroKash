import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { buildSystemPrompt } from '../functions/src/ai/systemPrompt.js';
import { buildGroqTools, formatGroqMessages } from '../functions/src/ai/groqProvider.js';
import {
  ACTION_TYPES,
  resolveCategory,
  resolveDefaultAccount,
  validateActionProposal,
  createPendingAction,
  executeAction
} from '../functions/src/ai/actionService.js';
import { extractAndStripActionBlocks } from '../functions/src/ai/actionParser.js';
import { extractAndStripActionBlocks as clientExtract } from '../src/utils/aiActionParser.js';
import { handleAIChatRequest, handleExecuteActionRequest } from '../functions/src/ai/chatFunction.js';

const ROOT = process.cwd();
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

const sampleAccounts = [
  { accountId: 'acc-mae', accountName: 'MAE Savings', institution: 'Maybank', accountType: 'savings', balance: 650.0 },
  { accountId: 'acc-cimb', accountName: 'CIMB OCTO Savings', institution: 'CIMB', accountType: 'savings', balance: 420.0 },
  { accountId: 'acc-cash', accountName: 'Cash', institution: 'Wallet', accountType: 'cash', balance: 85.0 }
];

const sampleCategories = [
  { id: 'cat-1', name: 'Allowance', type: 'income' },
  { id: 'cat-2', name: 'Scholarship / Loan', type: 'income' },
  { id: 'cat-6', name: 'Food & Dining', type: 'expense' },
  { id: 'cat-8', name: 'Transport & Commute', type: 'expense' },
  { id: 'cat-9', name: 'Entertainment & Leisure', type: 'expense' },
  { id: 'cat-other', name: 'Other', type: 'expense' }
];

// ---------------------------------------------------------------------------
// 1. Dynamic prompt & tool schema injection
// ---------------------------------------------------------------------------
test('buildSystemPrompt injects exact user accounts, valid category enum, and no-follow-up batch rules', () => {
  const prompt = buildSystemPrompt({
    accounts: sampleAccounts,
    categories: sampleCategories,
    defaultAccount: sampleAccounts[1],
    today: '2026-12-11'
  });

  assert.match(prompt, /MAE Savings/);
  assert.match(prompt, /CIMB OCTO Savings/);
  assert.match(prompt, /Cash/);
  assert.match(prompt, /Food & Dining/);
  assert.match(prompt, /Other/);
  assert.match(prompt, /NEVER invent/i);
  assert.match(prompt, /Allowance/);
  assert.match(prompt, /create_transactions/);
  assert.match(prompt, /DO NOT ASK BACK-AND-FORTH/i);
});

test('buildGroqTools defines create_transactions with transactions array and strict valid category enum', () => {
  const tools = buildGroqTools({ accounts: sampleAccounts, categories: sampleCategories });
  const txTool = tools.find((t) => t.function?.name === 'create_transactions');
  assert.ok(txTool, 'create_transactions tool must exist');

  const txItemsProps = txTool.function.parameters.properties.transactions.items.properties;
  assert.ok(Array.isArray(txItemsProps.category.enum));
  assert.ok(txItemsProps.category.enum.includes('Food & Dining'));
  assert.ok(txItemsProps.category.enum.includes('Other'));
  assert.ok(!txItemsProps.category.enum.includes('Vape & Accessories'));
  assert.deepEqual(txItemsProps.accountId.enum, ['acc-mae', 'acc-cimb', 'acc-cash']);
});

// ---------------------------------------------------------------------------
// 2. Strict category resolution (NEVER falls back to Allowance for expenses)
// ---------------------------------------------------------------------------
test('resolveCategory never assigns Allowance to an expense and maps unknown/hallucinated categories to Other', () => {
  // Note: Allowance is index 0 in sampleCategories!
  const vapeCat = resolveCategory('Vape & Accessories', sampleCategories, 'expense');
  assert.equal(vapeCat.id, 'cat-other');
  assert.equal(vapeCat.name, 'Other');

  const emptyExpenseCat = resolveCategory('', sampleCategories, 'expense');
  assert.equal(emptyExpenseCat.id, 'cat-other');
  assert.notEqual(emptyExpenseCat.name, 'Allowance');

  const gepukCat = resolveCategory('Ayam Gepuk V2', sampleCategories, 'expense');
  assert.equal(gepukCat.id, 'cat-6');
  assert.equal(gepukCat.name, 'Food & Dining');

  const incomeCat = resolveCategory('Parent Allowance', sampleCategories, 'income');
  assert.equal(incomeCat.id, 'cat-1');
  assert.equal(incomeCat.name, 'Allowance');
});

test('resolveDefaultAccount selects last-used account from recent transactions or primary account', () => {
  const recentTxs = [
    { id: 't1', date: '2026-12-09', accountId: 'acc-mae' },
    { id: 't2', date: '2026-12-11', accountId: 'acc-cimb' }
  ];
  const def = resolveDefaultAccount(sampleAccounts, recentTxs);
  assert.equal(def.accountId, 'acc-cimb');

  const primaryDef = resolveDefaultAccount(sampleAccounts, []);
  assert.equal(primaryDef.accountId, 'acc-mae');
});

// ---------------------------------------------------------------------------
// 3. No naive regex fallback on raw user messages + multi-transaction batch merging
// ---------------------------------------------------------------------------
test('groqProvider.executeAIChat does NOT run naive regex extractActionIntent on raw user messages', () => {
  const groqSrc = readText('functions/src/ai/groqProvider.js');
  const execStart = groqSrc.indexOf('export async function executeAIChat');
  const execEnd = groqSrc.indexOf('export function generateLocalFallbackResponse');
  const execBody = groqSrc.slice(execStart, execEnd);
  assert.doesNotMatch(execBody, /extractActionIntent\s*\(/, 'executeAIChat must not invoke naive regex extractActionIntent');
});

test('handleAIChatRequest merges multi-item transaction proposal into ONE CREATE_TRANSACTIONS_BATCH card with strict valid categories & default account', async () => {
  let receivedSystemPrompt = '';
  const req = {
    verifiedUser: { uid: 'uid-batch-1' },
    body: {
      message: 'i bought vape flavour for rm23 and then for lunch i had ayam gepuk V2 for rm9.90',
      conversationId: 'conv-batch-1',
      userData: {
        accounts: sampleAccounts,
        categories: sampleCategories,
        transactions: [
          { id: 't-last', date: '2026-12-10', amount: 15, type: 'expense', accountId: 'acc-cimb', categoryId: 'cat-6', title: 'Dinner' }
        ]
      }
    }
  };
  const res = createMockRes();

  await handleAIChatRequest(req, res, {
    skipCooldown: true,
    executeAIChat: async ({ systemPrompt }) => {
      receivedSystemPrompt = systemPrompt;
      return {
        reply: 'I prepared both items for you. Adjust any category or account inline and click **Confirm & Save All** below.',
        proposedActions: [
          {
            type: 'CREATE_TRANSACTIONS_BATCH',
            payload: {
              transactions: [
                // Intentionally simulate a hallucinated category from the model — backend MUST map it to Other!
                { title: 'Vape Flavour', amount: 23, type: 'expense', category: 'Vape & Accessories' },
                { title: 'Ayam Gepuk V2', amount: 9.9, type: 'expense', category: 'Food & Dining' }
              ]
            },
            summary: 'Record 2 transactions totaling RM32.90'
          }
        ],
        provider: 'groq'
      };
    }
  });

  assert.equal(res.statusCode, 200);
  assert.match(receivedSystemPrompt, /MAE Savings/);
  assert.match(receivedSystemPrompt, /CIMB OCTO Savings/);
  assert.equal(res.body.proposedActions.length, 1);

  const batchAction = res.body.proposedActions[0];
  assert.equal(batchAction.type, ACTION_TYPES.CREATE_TRANSACTIONS_BATCH);
  assert.equal(batchAction.payload.transactions.length, 2);

  // Item 1: hallucinated "Vape & Accessories" MUST be coerced to "Other" (NEVER "Allowance")
  assert.equal(batchAction.payload.transactions[0].title, 'Vape Flavour');
  assert.equal(batchAction.payload.transactions[0].amount, 23);
  assert.equal(batchAction.payload.transactions[0].categoryId, 'cat-other');
  assert.equal(batchAction.payload.transactions[0].categoryName, 'Other');
  assert.equal(batchAction.payload.transactions[0].accountId, 'acc-cimb'); // last-used default account!

  // Item 2: Food & Dining preserved cleanly
  assert.equal(batchAction.payload.transactions[1].title, 'Ayam Gepuk V2');
  assert.equal(batchAction.payload.transactions[1].amount, 9.9);
  assert.equal(batchAction.payload.transactions[1].categoryId, 'cat-6');
  assert.equal(batchAction.payload.transactions[1].categoryName, 'Food & Dining');
  assert.equal(batchAction.payload.transactions[1].accountId, 'acc-cimb');
});

test('actionParser extracts CREATE_TRANSACTIONS_BATCH from fenced ```action blocks cleanly on backend & client', () => {
  const reply = `Ready to save both items!\n\`\`\`action\n{"type":"CREATE_TRANSACTIONS_BATCH","payload":{"transactions":[{"title":"Vape Flavour","amount":23,"type":"expense","category":"Other"},{"title":"Ayam Gepuk V2","amount":9.9,"type":"expense","category":"Food & Dining"}]},"summary":"Record 2 transactions"}\n\`\`\``;
  for (const fn of [extractAndStripActionBlocks, clientExtract]) {
    const out = fn(reply);
    assert.equal(out.actions.length, 1);
    assert.equal(out.actions[0].type, 'CREATE_TRANSACTIONS_BATCH');
    assert.equal(out.actions[0].payload.transactions.length, 2);
    assert.doesNotMatch(out.cleanText, /CREATE_TRANSACTIONS_BATCH/);
  }
});

// ---------------------------------------------------------------------------
// 4. Atomic batch execution with inline user edits & executed: true history sync
// ---------------------------------------------------------------------------
test('executeAction saves ALL rows in CREATE_TRANSACTIONS_BATCH with per-row accounts and marks executed: true', async () => {
  const userData = {
    accounts: sampleAccounts.map((a) => ({ ...a })),
    categories: sampleCategories,
    transactions: []
  };

  const validation = validateActionProposal({
    type: ACTION_TYPES.CREATE_TRANSACTIONS_BATCH,
    payload: {
      transactions: [
        { title: 'Vape Flavour', amount: 23, type: 'expense', categoryId: 'cat-other', categoryName: 'Other', accountId: 'acc-mae', date: '2026-12-11' },
        { title: 'Ayam Gepuk V2', amount: 9.9, type: 'expense', categoryId: 'cat-6', categoryName: 'Food & Dining', accountId: 'acc-cash', date: '2026-12-11' }
      ]
    },
    userData
  });
  assert.equal(validation.valid, true);

  const pending = createPendingAction({
    type: ACTION_TYPES.CREATE_TRANSACTIONS_BATCH,
    payload: validation.payload,
    userId: 'uid-exec-1',
    summary: validation.summary,
    amount: validation.amount
  });

  // User edits row 1 account to CIMB and amount to 24.00 inline before confirming
  const req = {
    verifiedUser: { uid: 'uid-exec-1' },
    body: {
      actionId: pending.actionId,
      overrideTransactions: [
        { title: 'Vape Flavour', amount: 24, type: 'expense', categoryId: 'cat-other', categoryName: 'Other', accountId: 'acc-cimb', date: '2026-12-11' },
        { title: 'Ayam Gepuk V2', amount: 9.9, type: 'expense', categoryId: 'cat-6', categoryName: 'Food & Dining', accountId: 'acc-cash', date: '2026-12-11' }
      ],
      userData
    }
  };
  const res = createMockRes();
  await handleExecuteActionRequest(req, res);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.resultRecord.count, 2);
  assert.equal(res.body.updatedUserData.transactions.length, 2);
  assert.equal(res.body.updatedUserData.transactions[0].executed, true);
  assert.equal(res.body.updatedUserData.transactions[1].executed, true);

  const cimbAfter = res.body.updatedUserData.accounts.find((a) => a.accountId === 'acc-cimb');
  const cashAfter = res.body.updatedUserData.accounts.find((a) => a.accountId === 'acc-cash');
  assert.equal(cimbAfter.balance, 396.0); // 420 - 24
  assert.equal(cashAfter.balance, 75.1);  // 85 - 9.90

  // Direct anti-replay check
  const replay = executeAction({ actionId: pending.actionId, userId: 'uid-exec-1', userData });
  assert.equal(replay.success, false);
});

test('formatGroqMessages syncs executed: true transaction state back to Kash on subsequent turns', () => {
  const formatted = formatGroqMessages('SYSTEM', 'CTX', [
    { role: 'user', content: 'vape flavour rm23 and ayam gepuk rm9.90' },
    {
      role: 'assistant',
      content: 'Prepared 2 transactions for your review.',
      executedActions: [
        {
          type: 'CREATE_TRANSACTIONS_BATCH',
          executed: true,
          summary: 'Record 2 transactions',
          transactions: [
            { title: 'Vape Flavour', amount: 23, type: 'expense', categoryName: 'Other', accountName: 'MAE Savings', date: '2026-12-11', executed: true },
            { title: 'Ayam Gepuk V2', amount: 9.9, type: 'expense', categoryName: 'Food & Dining', accountName: 'Cash', date: '2026-12-11', executed: true }
          ]
        }
      ]
    },
    { role: 'user', content: 'how much did I spend today?' }
  ]);

  const assistantMsg = formatted.find((m) => m.role === 'assistant');
  assert.ok(assistantMsg);
  assert.match(assistantMsg.content, /ALREADY EXECUTED IN FIRESTORE/);
  assert.match(assistantMsg.content, /\[executed: true\] EXPENSE RM23\.00 "Vape Flavour"/);
  assert.match(assistantMsg.content, /\[executed: true\] EXPENSE RM9\.90 "Ayam Gepuk V2"/);
});

// ---------------------------------------------------------------------------
// 5. Frontend wiring assertions
// ---------------------------------------------------------------------------
test('Editable batch card, writeBatch persistence, and chat history executed sync are wired in UI', () => {
  const card = readText('src/components/AIChat/ActionConfirmationCard.jsx');
  assert.match(card, /Proposed Transactions/);
  assert.match(card, /Confirm & Save All/);
  assert.match(card, /handleRemoveRow/);
  assert.match(card, /CREATE_TRANSACTIONS_BATCH/);

  const chatWindow = readText('src/components/AIChat/ChatWindow.jsx');
  assert.match(chatWindow, /addTransactionsBatch/);
  assert.match(chatWindow, /executed:\s*true/);
  assert.match(chatWindow, /defaultAccountId/);

  const aiService = readText('src/services/aiService.js');
  assert.match(aiService, /executedActions/);
  assert.match(aiService, /overrideTransactions/);

  const financeCtx = readText('src/context/FinanceContext.jsx');
  assert.match(financeCtx, /addTransactionsBatch/);
  assert.match(financeCtx, /cat-other/);
  assert.match(financeCtx, /writeBatch/);
});
