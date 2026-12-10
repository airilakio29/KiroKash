import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. Root html/body/#root scroll hierarchy never traps wheel or touch-swipe chaining', () => {
  const css = read('src/index.css');

  // html is the document scroll container with overflow-x: clip (not hidden)
  assert.match(css, /html\s*\{[^}]*overflow-x:\s*clip;/);
  assert.match(css, /html\s*\{[^}]*overflow-y:\s*auto;/);

  // body must stay overflow: visible and must NOT declare overscroll-behavior-y: none
  // (combining overflow-x: hidden + overscroll-behavior-y: none on body traps wheel/touch scroll!)
  const bodyRule = css.match(/\nbody\s*\{([^}]*)\}/);
  assert.ok(bodyRule, 'body rule must exist in src/index.css');
  assert.ok(bodyRule[1].includes('overflow: visible;'), 'body must use overflow: visible');
  assert.ok(!bodyRule[1].includes('overflow-x: hidden'), 'body must not set overflow-x: hidden');
  assert.ok(!bodyRule[1].includes('overscroll-behavior-y: none'), 'body must not trap scroll chaining with overscroll-behavior-y: none');

  // #root stays naturally scrollable
  assert.match(css, /#root\s*\{[^}]*overflow:\s*visible;/);

  // Closed overlays, drawers, and dropdowns must never swallow pointer/wheel events
  assert.match(css, /\.kk-overlay-backdrop\[data-state="closed"\]\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.kk-overlay-panel\[data-state="closed"\]\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.kk-drawer-backdrop\[data-state="closed"\]\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.kk-drawer-panel\[data-state="closed"\]\s*\{[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.kk-dropdown-panel\[data-state="closed"\]\s*\{[^}]*pointer-events:\s*none;/);
});

test('2. Decorative backgrounds (DotMatrixWaveBackground & Landing hero layer) are strictly non-blocking', () => {
  const dotMatrix = read('src/components/DotMatrixWaveBackground.jsx');
  const landing = read('src/components/LandingPage.jsx');
  const auth = read('src/Auth.jsx');

  assert.ok(dotMatrix.includes("pointerEvents: 'none'"), 'DotMatrixWaveBackground wrapper & canvas must be pointer-events: none');
  assert.ok(!dotMatrix.includes('wheel'), 'DotMatrixWaveBackground must not attach wheel listeners');
  assert.ok(!dotMatrix.includes('touchmove'), 'DotMatrixWaveBackground must not attach touchmove listeners');
  assert.ok(landing.includes('<DotMatrixWaveBackground'), 'LandingPage must render DotMatrixWaveBackground behind hero');
  assert.ok(landing.includes('overflow-x: clip;'), 'LandingPage wrapper must use overflow-x: clip instead of hidden');
  assert.ok(auth.includes('<DotMatrixWaveBackground'), 'Auth must render DotMatrixWaveBackground behind Login/Sign Up');
  assert.ok(auth.includes("overflowX: 'clip'"), 'Auth page shell must allow vertical scrolling on short screens');
});

test('3. Shared ref-counted body scroll lock prevents permanently stuck overflow: hidden', () => {
  const presence = read('src/hooks/useAnimatedPresence.js');
  const createModal = read('src/components/community/CreateThreadModal.jsx');
  const detailModal = read('src/components/community/ThreadDetailModal.jsx');
  const sidebar = read('src/components/Sidebar.jsx');

  assert.ok(presence.includes('export function lockBodyScroll'), 'lockBodyScroll must live in shared hook module');
  assert.ok(presence.includes("currentOverflow === 'hidden' ? '' : currentOverflow"), 'lockBodyScroll must never snapshot hidden as previous overflow');
  assert.ok(!createModal.includes("document.body.style.overflow = 'hidden'"), 'CreateThreadModal must not duplicate AnimatedModal body scroll lock');
  assert.ok(!detailModal.includes("document.body.style.overflow = 'hidden'"), 'ThreadDetailModal must not duplicate AnimatedModal body scroll lock');
  assert.ok(sidebar.includes('lockBodyScroll()'), 'Sidebar mobile drawer must use shared ref-counted lockBodyScroll');
});

test('4. First-click animation entrances use true @keyframes, deferred heavy mounts, and preloaded chunks', () => {
  const css = read('src/index.css');
  const presence = read('src/hooks/useAnimatedPresence.js');
  const preloader = read('src/utils/viewPreloader.js');
  const floatingChat = read('src/components/AIChat/FloatingChatButton.jsx');
  const exploreView = read('src/views/ExploreView.jsx');
  const communityView = read('src/views/CommunityView.jsx');

  assert.ok(css.includes('@keyframes kkPanelEnter'), 'Modals must use true @keyframes entrance');
  assert.ok(css.includes('@keyframes kkSheetEnter'), 'Mobile sheets must use true @keyframes entrance');
  assert.ok(css.includes('@keyframes kkDropdownEnter'), 'Dropdowns must use true @keyframes entrance');
  assert.ok(css.includes('--ease-snappy: cubic-bezier(0.22, 1, 0.36, 1)'), 'Snappy easing token must be defined');
  assert.ok(!/transition:\s*all/.test(css), 'src/index.css must not use transition: all');

  assert.ok(presence.includes('useState(false)'), 'useAnimatedPresence must start closed so first mount always animates');
  assert.ok(presence.includes('export function useDeferredMount'), 'useDeferredMount must defer heavy internals by one frame');
  assert.ok(preloader.includes('requestIdleCallback'), 'viewPreloader must warm lazy chunks during idle time');
  assert.ok(floatingChat.includes('kashPopupEnter') && floatingChat.includes('useDeferredMount'), 'FloatingChatButton must animate cleanly on first click');
  assert.ok(exploreView.includes('loadExploreMap') && exploreView.includes('useDeferredMount'), 'ExploreView must use preloaded map and deferred mount');
  assert.ok(communityView.includes('useDeferredMount'), 'CommunityView (Spot Jimat) must defer heavy feed render until after shell frame 0');
});

test('5. Add Transaction modal locks horizontal scroll, clamps iOS date input width, and sits above bottom nav', () => {
  const txModal = fs.readFileSync(path.join(root, 'src/components/TransactionModal.jsx'), 'utf8');
  const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');

  // Vertical-only scroll containment on modal wrapper & panel
  assert.ok(txModal.includes('overflow-x-hidden') && txModal.includes('touch-pan-y') && txModal.includes('overscroll-contain'));
  assert.ok(txModal.includes("overflowX: 'hidden'") && txModal.includes("touchAction: 'pan-y'") && txModal.includes("overscrollBehavior: 'contain'"));
  assert.ok(txModal.includes('zIndex: 1250'), 'TransactionModal backdrop must layer above mobile bottom nav (950)');

  // iOS Safari <input type="date"> width clamp
  assert.ok(txModal.includes('w-full max-w-full min-w-0 block appearance-none'));
  assert.ok(indexCss.includes('input[type="date"].form-control'));
  assert.ok(indexCss.includes('-webkit-appearance: none;'));
  assert.ok(indexCss.includes('z-index: 1200;'));
});
