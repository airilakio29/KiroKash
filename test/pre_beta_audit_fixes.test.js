import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getLocalDateString,
  getLocalMonthKey,
  getMonthlyAggregates,
  calculateCategorySpending,
  sortTransactionsByDateDesc
} from '../src/services/transactionService.js';
import { calculateBudgetStatus } from '../src/services/budgetService.js';
import { formatGroqMessages } from '../functions/src/ai/groqProvider.js';
import { createPendingAction, executeAction, ACTION_TYPES } from '../functions/src/ai/actionService.js';

const root = process.cwd();

describe('Pre-Beta Audit Regression Suite (Waves 1-4)', () => {
  it('Wave 1: firestore.rules locks down wallets, admin escalation, groups, conversations, challenges, and communities', () => {
    const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
    assert.ok(rules.includes('hasNoAdminEscalationKeys'), 'users rules must block client-writable isAdmin/role');
    assert.ok(!rules.includes('allow read: if true;'), 'publicProfiles/handles/QR/threads must require isSignedIn()');
    assert.ok(rules.includes('request.resource.data.requestId is string'), 'friendships creation must verify accepted friendRequest');
    assert.ok(rules.includes('request.resource.data.pricePerMeal is number'), 'communityThreads rules must accept pricePerMeal');
    assert.ok(rules.includes("!(request.resource.data.type in ['wallet_received', 'wallet_transfer', 'system_admin'])"), 'notifications must block forged wallet notifications');
    assert.ok(rules.includes('request.resource.data.reporterId == request.auth.uid'), 'communityReports must verify reporterId');
    assert.ok(!rules.includes("'system', 'payment'"), 'client messages must forbid system/payment types');
    assert.ok(rules.includes('.toSet().difference('), 'connectGroups/communities must enforce set-difference self-join/leave');
  });

  it('Wave 1: aiService removes unsigned alg:"none" JWT fallback and AuthContext always signs out Firebase on logout', () => {
    const aiService = fs.readFileSync(path.join(root, 'src/services/aiService.js'), 'utf8');
    assert.ok(!aiService.includes("alg: 'none'"), 'aiService must never mint alg:none JWTs');

    const authCtx = fs.readFileSync(path.join(root, 'src/context/AuthContext.jsx'), 'utf8');
    assert.ok(authCtx.includes('!user?.isDemoUser || auth?.currentUser'), 'logout must sign out Firebase even after Pitch Mode switch');

    const appConstants = fs.readFileSync(path.join(root, 'src/config/appConstants.js'), 'utf8');
    assert.ok(!appConstants.includes('export const PITCH_MODE_ENABLED = true;'), 'PITCH_MODE_ENABLED must be dev/env gated');
  });

  it('Wave 2: BudgetModal and SavingsModal allow round numbers (step="0.01") and local timezone math aligns current month', () => {
    const budgetModal = fs.readFileSync(path.join(root, 'src/components/BudgetModal.jsx'), 'utf8');
    const savingsModal = fs.readFileSync(path.join(root, 'src/components/SavingsModal.jsx'), 'utf8');
    assert.ok(budgetModal.includes('step="0.01"'), 'BudgetModal must use step="0.01"');
    assert.ok(!budgetModal.includes('step="10"'), 'BudgetModal must not use step="10"');
    assert.ok(savingsModal.includes('step="0.01"'), 'SavingsModal must use step="0.01"');
    assert.ok(!savingsModal.includes('step="10"'), 'SavingsModal must not use step="10"');

    // Verify local month aggregate includes current local month (no UTC+8 off-by-one shift)
    const todayLocal = getLocalDateString(new Date());
    const thisMonthKey = getLocalMonthKey(new Date());
    const aggregates = getMonthlyAggregates([{ date: todayLocal, amount: 42.5, type: 'expense' }], 3);
    const currentBucket = aggregates.find((m) => m.key === thisMonthKey);
    assert.ok(currentBucket, `Expected current local month bucket ${thisMonthKey}`);
    assert.equal(currentBucket.expense, 42.5);
  });

  it('Wave 2: Monthly budgets filter out prior-month expenses and savings deposits use cat-savings', () => {
    const thisMonthKey = getLocalMonthKey(new Date());
    const budget = { categoryId: 'cat-6', monthlyLimit: 300 };
    const txs = [
      { type: 'expense', categoryId: 'cat-6', amount: 250, date: '2024-01-15' },
      { type: 'expense', categoryId: 'cat-6', amount: 80, date: `${thisMonthKey}-05` }
    ];
    const status = calculateBudgetStatus(budget, txs, thisMonthKey);
    assert.equal(status.spent, 80);
    assert.equal(status.isOver, false);

    const financeCtx = fs.readFileSync(path.join(root, 'src/context/FinanceContext.jsx'), 'utf8');
    assert.ok(financeCtx.includes("categoryId: 'cat-savings'"), 'depositToSavingsGoal must log under cat-savings');
  });

  it('Wave 2: Invisible Onyx Monochrome 1.0:1 surfaces are fixed and dead Login.jsx is removed', () => {
    const authSrc = fs.readFileSync(path.join(root, 'src/Auth.jsx'), 'utf8');
    assert.ok(!authSrc.includes("background: 'var(--primary-light)'"), 'Auth.jsx must not use var(--primary-light) behind var(--accent-fg)');
    assert.equal(fs.existsSync(path.join(root, 'src/components/Login.jsx')), false, 'Dead Login.jsx should be deleted');
  });

  it('Wave 3: Prompt injection separation, strict action ownership, date sorting, and Uncategorized chart bucket', () => {
    const msgs = formatGroqMessages('SYSTEM', 'User balance RM100', [{ role: 'user', content: 'Hi' }]);
    assert.equal(msgs[0].role, 'system');
    assert.ok(!msgs[0].content.includes('User balance RM100'), 'Untrusted financial context must not be concatenated into system prompt');
    assert.ok(msgs.some((m) => m.role === 'user' && m.content.includes('<USER_FINANCIAL_DATA>')), 'Financial context should be delimited in user data block');

    const guestAction = createPendingAction({
      type: ACTION_TYPES.CREATE_BUDGET,
      payload: { categoryId: 'cat-6', monthlyLimit: 200 },
      userId: 'guest',
      summary: 'Test'
    });
    const crossUserAttempt = executeAction({ actionId: guestAction.actionId, userId: 'other-user', userData: {} });
    assert.equal(crossUserAttempt.success, false, 'Must not allow cross-user execution even for guest actions');

    const sorted = sortTransactionsByDateDesc([
      { id: 'old', date: '2026-01-01', createdAt: '2026-01-01T10:00:00Z' },
      { id: 'new', date: '2026-05-10', createdAt: '2026-05-10T10:00:00Z' }
    ]);
    assert.equal(sorted[0].id, 'new');

    const spending = calculateCategorySpending(
      [{ type: 'expense', categoryId: 'deleted-cat', amount: 55 }],
      [{ id: 'cat-6', name: 'Food & Dining', type: 'expense', color: '#8B5CF6' }]
    );
    assert.equal(spending.length, 1);
    assert.equal(spending[0].name, 'Uncategorized');
    assert.equal(spending[0].amount, 55);
  });
});
