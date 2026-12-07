import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { extractAndStripActionBlocks as backendExtract } from '../functions/src/ai/actionParser.js';
import { extractAndStripActionBlocks as clientExtract, toClientConfirmationAction } from '../src/utils/aiActionParser.js';
import { handleAIChatRequest } from '../functions/src/ai/chatFunction.js';
import { SYSTEM_PROMPT } from '../functions/src/ai/systemPrompt.js';

const root = process.cwd();

describe('AI Action JSON Parser, Multi-Card Flow & Header Overflow Fixes', () => {
  it('1. Extracts & strips multiple ```json action blocks (CREATE_TRANSACTION + CREATE_BUDGET) cleanly', () => {
    const groqReply = `Sure! I've prepared both your lunch expense and your new monthly Food budget for review:

\`\`\`json
{
  "type": "CREATE_TRANSACTION",
  "payload": {
    "type": "expense",
    "amount": 12.5,
    "title": "Nasi Lemak Lunch",
    "categoryName": "Food & Dining",
    "accountName": "Touch 'n Go",
    "date": "2026-12-08"
  },
  "summary": "Record expense: RM12.50 for Nasi Lemak Lunch"
}
\`\`\`

\`\`\`json
{
  "type": "CREATE_BUDGET",
  "payload": {
    "categoryName": "Food & Dining",
    "monthlyLimit": 350,
    "period": "monthly"
  },
  "summary": "Create monthly Food & Dining budget of RM350.00"
}
\`\`\`

Please confirm below to save them.`;

    for (const extract of [backendExtract, clientExtract]) {
      const { cleanText, actions } = extract(groqReply);
      assert.equal(actions.length, 2, 'Must extract both actions');
      assert.equal(actions[0].type, 'CREATE_TRANSACTION');
      assert.equal(actions[0].payload.amount, 12.5);
      assert.equal(actions[0].payload.accountName, "Touch 'n Go");
      assert.equal(actions[1].type, 'CREATE_BUDGET');
      assert.equal(actions[1].payload.monthlyLimit, 350);
      assert.ok(!cleanText.includes('CREATE_TRANSACTION'), 'Raw JSON must be stripped from bubble');
      assert.ok(!cleanText.includes('CREATE_BUDGET'), 'Raw JSON must be stripped from bubble');
      assert.ok(!cleanText.includes('```json'), 'Markdown json fence must be stripped');
      assert.ok(cleanText.includes('Please confirm below to save them.'));
    }
  });

  it('2. Extracts unlabelled ``` fences, JSON arrays, and raw unfenced JSON while keeping normal code blocks intact', () => {
    const mixedReply = `Here is a quick tip:
\`\`\`javascript
const dailyCap = 300 / 30;
\`\`\`

And here are your actions:
\`\`\`
[
  {"type": "CREATE_TRANSACTION", "payload": {"type": "expense", "amount": 8, "title": "Teh Tarik", "categoryName": "Food & Dining"}, "summary": "Record Teh Tarik RM8.00"}
]
\`\`\`

{"type": "UPDATE_BUDGET", "payload": {"categoryName": "Food & Dining", "monthlyLimit": 400}, "summary": "Update Food budget to RM400.00"}`;

    const { cleanText, actions } = backendExtract(mixedReply);
    assert.equal(actions.length, 2);
    assert.equal(actions[0].type, 'CREATE_TRANSACTION');
    assert.equal(actions[1].type, 'UPDATE_BUDGET');
    assert.ok(cleanText.includes('const dailyCap = 300 / 30;'), 'Non-action javascript block must remain intact');
    assert.ok(!cleanText.includes('Teh Tarik'), 'Extracted array JSON must be stripped');
    assert.ok(!cleanText.includes('UPDATE_BUDGET'), 'Raw unfenced JSON must be stripped');
  });

  it('3. End-to-end handleAIChatRequest strips ```json blocks and registers multiple pending actions with unique actionIds', async () => {
    const req = {
      headers: { authorization: 'Bearer test-token' },
      body: {
        message: 'Log RM15 mamak dinner and set my food budget to RM300',
        conversationId: 'conv-multi-1',
        userData: {
          categories: [{ id: 'cat-6', name: 'Food & Dining', type: 'expense' }],
          accounts: [{ accountId: 'acc-tng', accountName: 'TnG eWallet', balance: 120 }]
        }
      }
    };

    let statusCode = null;
    let payload = null;
    const res = {
      status(code) { statusCode = code; return this; },
      json(data) { payload = data; return this; }
    };

    await handleAIChatRequest(req, res, {
      verifyToken: async () => ({ uid: 'student-multi-test', email: 'student@um.edu.my' }),
      executeAIChat: async () => ({
        reply: `I've prepared both items for your review:\n\`\`\`json\n{"type":"CREATE_TRANSACTION","payload":{"type":"expense","amount":15,"title":"Mamak Dinner","categoryName":"Food & Dining","accountName":"TnG"},"summary":"Record RM15.00 Mamak Dinner"}\n\`\`\`\n\`\`\`json\n{"type":"CREATE_BUDGET","payload":{"categoryName":"Food & Dining","monthlyLimit":300},"summary":"Create RM300.00 Food budget"}\n\`\`\``,
        proposedAction: null,
        proposedActions: [],
        provider: 'groq'
      })
    });

    assert.equal(statusCode, 200);
    assert.equal(payload.success, true);
    assert.ok(!payload.reply.includes('CREATE_TRANSACTION'), 'Reply sent to client must not contain raw JSON');
    assert.ok(!payload.reply.includes('```json'), 'Reply sent to client must not contain ```json fence');
    assert.ok(Array.isArray(payload.proposedActions), 'Response must include proposedActions array');
    assert.equal(payload.proposedActions.length, 2, 'Both actions must be registered');
    assert.notEqual(payload.proposedActions[0].actionId, payload.proposedActions[1].actionId);
    assert.equal(payload.proposedActions[0].status, 'pending');
    assert.equal(payload.proposedActions[1].status, 'pending');
    assert.equal(payload.proposedAction.actionId, payload.proposedActions[0].actionId, 'Backwards-compatible proposedAction must equal first action');
  });

  it('4. Client fallback action card normalizer preserves summary, amount, category, account, and date', () => {
    const card = toClientConfirmationAction({
      type: 'CREATE_TRANSACTION',
      payload: {
        type: 'expense',
        amount: 18.5,
        title: 'Campus Lunch',
        categoryName: 'Food & Dining',
        accountName: 'Maybank MAE',
        date: '2026-12-08'
      },
      summary: 'Record RM18.50 for Campus Lunch'
    }, 0, 'test');

    assert.equal(card.actionType, 'CREATE_TRANSACTION');
    assert.equal(card.amount, 18.5);
    assert.equal(card.category, 'Food & Dining');
    assert.equal(card.account, 'Maybank MAE');
    assert.equal(card.date, '2026-12-08');
    assert.equal(card.status, 'pending');
  });

  it('5. System prompt uses Kash identity, forbids ```json action blocks, and Kash UI implements minimalist Gemini-style layout', () => {
    assert.ok(SYSTEM_PROMPT.includes('You are Kash'), 'System prompt must identify as Kash');
    assert.ok(!SYSTEM_PROMPT.includes('You are KampusKash AI'), 'System prompt must be rebranded to Kash');
    assert.ok(SYSTEM_PROMPT.includes('NEVER use ```json code blocks for actions'), 'System prompt must forbid ```json for actions');
    assert.ok(SYSTEM_PROMPT.includes('NEVER tell the user to read, copy, or inspect JSON'), 'System prompt must forbid telling users to read JSON');

    const aiChatView = fs.readFileSync(path.join(root, 'src/views/AIChatView.jsx'), 'utf8');
    assert.ok(aiChatView.includes('KashTabPill'), 'AIChatView must use bottom floating KashTabPill');
    assert.ok(!aiChatView.includes('KampusKash Intelligence'), 'AIChatView must remove old KampusKash Intelligence branding');

    const chatWindow = fs.readFileSync(path.join(root, 'src/components/AIChat/ChatWindow.jsx'), 'utf8');
    assert.ok(chatWindow.includes('kash-top-bar'), 'ChatWindow must use minimalist kash-top-bar');
    assert.ok(chatWindow.includes('kash-ambient-glow'), 'ChatWindow must render subtle bottom violet/indigo radial glow');
    assert.ok(chatWindow.includes("let's get into it"), 'ChatWindow must render centered lightweight greeting');
    assert.ok(chatWindow.includes('KashSparkleIcon'), 'ChatWindow must render glowing 4-point sparkle icon');
    assert.ok(chatWindow.includes('proposedActions'), 'ChatWindow must handle multi-action proposedActions arrays');

    const chatInput = fs.readFileSync(path.join(root, 'src/components/AIChat/ChatInput.jsx'), 'utf8');
    assert.ok(chatInput.includes('Ask Kash'), 'ChatInput placeholder must be "Ask Kash"');
    assert.ok(chatInput.includes('kash-pill-input-bar'), 'ChatInput must render rounded-full floating pill bar');

    const suggested = fs.readFileSync(path.join(root, 'src/components/AIChat/SuggestedQuestions.jsx'), 'utf8');
    assert.ok(suggested.includes('Can I afford dinner tonight?'), 'Must include dinner prompt');
    assert.ok(suggested.includes('Roast my spending this week'), 'Must include roast spending prompt');
    assert.ok(suggested.includes('Log a RM12 lunch expense'), 'Must include RM12 lunch prompt');

    const chatMessage = fs.readFileSync(path.join(root, 'src/components/AIChat/ChatMessage.jsx'), 'utf8');
    assert.ok(chatMessage.includes('actionCards.map'), 'ChatMessage must render a confirmation card for every extracted action');
    assert.ok(chatMessage.includes("'Kash'"), 'ChatMessage role label must be Kash');
  });
});
