import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. Reusable delayed-unmount AnimatedModal & AnimatedDrawer wrappers with GPU-only iOS transitions', () => {
  const presenceCode = read('src/hooks/useAnimatedPresence.js');
  const overlayCode = read('src/components/AnimatedOverlay.jsx');
  const css = read('src/index.css');

  // Delayed unmount (~220ms) + double rAF + reduced-motion support
  assert.ok(presenceCode.includes('exitDurationMs = 220'));
  assert.ok(presenceCode.includes('requestAnimationFrame'));
  assert.ok(presenceCode.includes('prefers-reduced-motion: reduce'));
  assert.ok(presenceCode.includes('export function useCachedValue'));

  // Exports both AnimatedModal and AnimatedDrawer
  assert.ok(overlayCode.includes('export function AnimatedModal'));
  assert.ok(overlayCode.includes('export function AnimatedDrawer'));
  assert.ok(overlayCode.includes('data-state={state}'));

  // GPU-accelerated iOS easing cubic-bezier(0.32, 0.72, 0, 1), 260ms open, 200ms close, backdrop opacity fade
  assert.ok(css.includes('--ease-ios: cubic-bezier(0.32, 0.72, 0, 1)'));
  assert.ok(css.includes('.kk-overlay-backdrop'));
  assert.ok(css.includes('transition: opacity 200ms ease-out'));
  assert.ok(css.includes('backdrop-filter: blur(4px)'));
  assert.ok(css.includes('transform: translate3d(0, 100%, 0)'));
  assert.ok(css.includes('transform 260ms var(--ease-ios'));
  assert.ok(css.includes('transform 200ms var(--ease-ios'));
  assert.ok(css.includes('scale(0.97)'));
  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'));
});

test('2. Profile, core modals, drawers, and overlays use delayed-unmount exit animations', () => {
  const modalFiles = [
    'src/components/ProfileModal.jsx',
    'src/components/social/PublicProfileModal.jsx',
    'src/components/TransactionModal.jsx',
    'src/components/BudgetModal.jsx',
    'src/components/SavingsModal.jsx',
    'src/components/CategoryModal.jsx',
    'src/components/AccountModal.jsx',
    'src/components/ConfirmModal.jsx',
    'src/components/ReceiptSourceSheet.jsx',
    'src/components/community/ThreadDetailModal.jsx',
    'src/components/community/CreateThreadModal.jsx',
    'src/components/explore/CafeDetailsModal.jsx',
    'src/components/explore/DealSuggestionModal.jsx',
    'src/components/wallet/WalletReceiptModal.jsx',
    'src/components/wallet/ScanPaySheet.jsx',
    'src/components/WelcomeIntroModal.jsx'
  ];

  for (const file of modalFiles) {
    const code = read(file);
    assert.ok(
      code.includes('AnimatedModal'),
      `${file} should wrap its overlay in AnimatedModal for smooth open & close animations`
    );
  }

  // Drawers & backdrops
  assert.ok(read('src/components/AIChat/ConversationDrawer.jsx').includes('AnimatedDrawer'));
  assert.ok(read('src/components/AIChat/ActionHistoryDrawer.jsx').includes('AnimatedDrawer'));
  assert.ok(read('src/components/Sidebar.jsx').includes('useAnimatedPresence'));
  assert.ok(read('src/components/Header.jsx').includes('useAnimatedPresence'));
  assert.ok(read('src/components/AIChat/FloatingChatButton.jsx').includes('useAnimatedPresence'));
});

test('3. Mobile chat keyboard smoothness: interactive-widget=resizes-content, rAF CSS vars, no teleporting', () => {
  const indexHtml = read('index.html');
  const vvHook = read('src/hooks/useVisualViewport.js');
  const aiChatView = read('src/views/AIChatView.jsx');
  const floatingChat = read('src/components/AIChat/FloatingChatButton.jsx');
  const chatWindow = read('src/components/AIChat/ChatWindow.jsx');
  const chatInput = read('src/components/AIChat/ChatInput.jsx');
  const messagesView = read('src/views/MessagesView.jsx');
  const css = read('src/index.css');

  // Viewport meta tag includes interactive-widget=resizes-content
  assert.ok(
    indexHtml.includes('interactive-widget=resizes-content'),
    'index.html viewport meta tag must include interactive-widget=resizes-content'
  );

  // useVisualViewport uses rAF CSS vars (--app-height, --app-offset-top) without window.scrollTo(0, 0) loops
  assert.ok(vvHook.includes('requestAnimationFrame'));
  assert.ok(vvHook.includes("'--app-height'"));
  assert.ok(vvHook.includes("'--app-offset-top'"));
  assert.ok(!vvHook.includes('window.scrollTo(0, 0)'), 'Must not run window.scrollTo(0, 0) loops fighting iOS keyboard');

  // Chat containers bind to CSS variables via flex column layout
  assert.ok(aiChatView.includes("var(--app-height, 100dvh)"));
  assert.ok(aiChatView.includes("var(--app-offset-top, 0px)"));
  assert.ok(floatingChat.includes("var(--app-height, 100dvh)"));
  assert.ok(messagesView.includes("var(--app-height, 100dvh)"));
  assert.ok(messagesView.includes("var(--app-offset-top, 0px)"));

  // Smooth CSS grid collapse instead of abrupt unmount on focus (stops teleporting)
  assert.ok(css.includes('.chat-collapsible-slot'));
  assert.ok(css.includes('grid-template-rows: 1fr'));
  assert.ok(css.includes('grid-template-rows: 0fr'));
  assert.ok(chatWindow.includes('chat-collapsible-slot'));
  assert.ok(messagesView.includes('chat-collapsible-slot'));

  // Smooth scrollTo on keyboard resize/focus + 16px inputs on mobile
  assert.ok(chatWindow.includes('listEl.scrollTo'));
  assert.ok(messagesView.includes('el.scrollTo'));
  assert.ok(chatInput.includes("fontSize: '16px'"));
  assert.ok(messagesView.includes("fontSize: '16px'"));
  assert.ok(css.includes('font-size: 16px !important;'));
});
