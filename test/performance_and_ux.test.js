import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { runOptimisticMutation } from '../src/utils/optimisticSync.js';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. Optimistic UI helper updates immediately and rolls back with error callback on failure', async () => {
    let state = [{ id: '1', name: 'Nasi Lemak' }];
    let toastError = null;

    // Success case: immediate optimistic update, no rollback
    let snapshot1 = null;
    const okResult = await runOptimisticMutation({
        applyOptimistic: () => {
            snapshot1 = [...state];
            state = [...state, { id: '2', name: 'Teh Tarik' }];
        },
        syncRemote: async () => ({ synced: true }),
        rollback: () => {
            state = snapshot1;
        },
        onError: (msg) => {
            toastError = msg;
        },
        errorMessage: 'Failed to save transaction.'
    });

    assert.equal(okResult.ok, true);
    assert.equal(state.length, 2);
    assert.equal(toastError, null);

    // Failure case: applies immediately, then rolls back & calls toast error handler
    let stateDuringFlight = null;
    let snapshot2 = null;
    const failResult = await runOptimisticMutation({
        applyOptimistic: () => {
            snapshot2 = [...state];
            state = [...state, { id: '3', name: 'Kopi O' }];
        },
        syncRemote: async () => {
            stateDuringFlight = state.length;
            throw new Error('Firestore unavailable');
        },
        rollback: () => {
            state = snapshot2;
        },
        onError: (msg) => {
            toastError = msg;
        },
        errorMessage: 'Could not sync transaction. Reverted.'
    });

    assert.equal(stateDuringFlight, 3, 'Optimistic update must apply before remote sync settles');
    assert.equal(failResult.ok, false);
    assert.equal(state.length, 2, 'State must roll back to pre-mutation snapshot on failure');
    assert.equal(toastError, 'Could not sync transaction. Reverted.');
});

test('2. Main views and heavy libraries are lazy-loaded with React.lazy, Suspense, and skeleton fallbacks', () => {
    const appCode = read('src/App.jsx');
    const preloaderCode = read('src/utils/viewPreloader.js');
    const financeCode = read('src/context/FinanceContext.jsx');
    const monthlyReportCode = read('src/components/AIChat/MonthlyReportView.jsx');
    const txViewCode = read('src/views/TransactionsView.jsx');
    const txModalCode = read('src/components/TransactionModal.jsx');
    const statementParserCode = read('src/utils/statementParser.js');
    const landingCode = read('src/components/LandingPage.jsx');

    // Main views lazy-loaded in App.jsx
    for (const view of [
        'DashboardView',
        'TransactionsView',
        'ExploreView',
        'CommunityView',
        'AIChatView',
        'PayView',
        'ReportsView',
        'MessagesView'
    ]) {
        assert.ok(
            appCode.includes(`const ${view} = lazy(`),
            `${view} should be lazy-loaded in src/App.jsx`
        );
    }

    assert.ok(appCode.includes('<Suspense fallback={<ViewSkeletonFallback tab={activeTab} />}>'));
    assert.ok(appCode.includes('page-transition-stage'));
    assert.ok(appCode.includes('AppBootSkeleton'));

    // View preloader covers lazy tabs on hover/touch
    assert.ok(preloaderCode.includes("import('../views/MessagesView')"));
    assert.ok(preloaderCode.includes("import('../views/PayView')"));
    assert.ok(preloaderCode.includes("import('../views/ExploreView')"));
    assert.ok(preloaderCode.includes("import('../views/ReportsView')"));

    // Heavy libraries loaded dynamically only when needed
    assert.ok(financeCode.includes("await import('../utils/pdfExport')"));
    assert.ok(!financeCode.includes("from '../utils/pdfExport'"));
    assert.ok(monthlyReportCode.includes("await import('../../utils/pdfExport')"));
    assert.ok(statementParserCode.includes("await import('pdfjs-dist')"));
    assert.ok(txViewCode.includes("lazy(() => import('../components/StatementImportModal'))"));
    assert.ok(txModalCode.includes("lazy(() => import('./ReceiptScannerModal'))"));
    assert.ok(landingCode.includes("lazy(() => import('./MobilePhoneShowcase'))"));
});

test('3. Large views are modularized with React.memo, useMemo, useCallback, and list virtualization', () => {
    const messagesView = read('src/views/MessagesView.jsx');
    const messageBubble = read('src/components/messages/MessageBubbleItem.jsx');
    const convPane = read('src/components/messages/ConversationListPane.jsx');
    const messageModals = read('src/components/messages/MessageModals.jsx');
    const payView = read('src/views/PayView.jsx');
    const payModals = read('src/components/wallet/PayModals.jsx');
    const paySubviews = read('src/components/wallet/PaySubviews.jsx');
    const txView = read('src/views/TransactionsView.jsx');
    const communityView = read('src/views/CommunityView.jsx');
    const virtualList = read('src/components/VirtualList.jsx');

    // Line-count reduction for previously monolithic views (was ~4,525 and ~3,626 lines)
    assert.ok(
        messagesView.split('\n').length < 2500,
        'MessagesView should be broken up into smaller modules (< 2,500 lines)'
    );
    assert.ok(
        payView.split('\n').length < 2200,
        'PayView should be broken up into smaller modules (< 2,200 lines)'
    );

    // Memoization in extracted subcomponents
    assert.ok(messageBubble.includes('React.memo('));
    assert.ok(convPane.includes('React.memo('));
    assert.ok(messageModals.includes('React.memo('));
    assert.ok(payModals.includes('React.memo('));
    assert.ok(paySubviews.includes('React.memo('));

    // VirtualList wired into Transactions, Community feed, Messages, Conversations, and Pay history
    assert.ok(virtualList.includes('export function VirtualList'));
    assert.ok(virtualList.includes('export function chunkIntoRows'));
    assert.ok(txView.includes('<VirtualList'));
    assert.ok(communityView.includes('<VirtualList'));
    assert.ok(messagesView.includes('<VirtualList'));
    assert.ok(convPane.includes('<VirtualList'));
    assert.ok(paySubviews.includes('<VirtualList'));

    // Skeleton loaders replace plain loading text/spinners
    assert.ok(messagesView.includes('<MessagesListSkeleton'));
    assert.ok(communityView.includes('SkeletonBox'));
});

test('4. Instant tap feedback, optimistic rollback wiring, GPU-only transitions, and reduced-motion CSS', () => {
    const css = read('src/index.css');
    const financeCode = read('src/context/FinanceContext.jsx');
    const communityView = read('src/views/CommunityView.jsx');

    // Instant touch feedback & 300ms delay removal
    assert.ok(css.includes('touch-action: manipulation'));
    assert.ok(css.includes('scale(0.97)'));
    assert.ok(css.includes('100ms'));

    // Page transitions (200-250ms fade + slide, transform/opacity only) and reduced motion
    assert.ok(css.includes('.page-transition-stage'));
    assert.ok(css.includes('@keyframes pageFadeSlideIn'));
    assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));

    // Optimistic UI rollback wired into FinanceContext and CommunityView
    assert.ok(financeCode.includes('runOptimisticMutation'));
    assert.ok(financeCode.includes('showError'));
    assert.ok(communityView.includes('runOptimisticMutation'));
    assert.ok(communityView.includes('showError'));
});
