import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. Mobile bottom nav bar has Home, Explore, Scan Receipt, Spot Jimat, and Messages (with unread badge)', () => {
  const sidebar = read('src/components/Sidebar.jsx');
  const bottomNavStart = sidebar.indexOf('<nav className="mobile-bottom-nav"');
  const bottomNavEnd = sidebar.indexOf('</nav>', bottomNavStart);
  assert.ok(bottomNavStart !== -1 && bottomNavEnd !== -1, 'Mobile bottom nav markup must exist');

  const bottomNav = sidebar.slice(bottomNavStart, bottomNavEnd);

  // Required 4 tabs around center Scan Receipt FAB
  assert.ok(bottomNav.includes("setActiveTab('dashboard')") && bottomNav.includes('>Home<'), 'Tab 1 must be Home');
  assert.ok(bottomNav.includes("setActiveTab('explore')") && bottomNav.includes('>Explore<'), 'Tab 2 must be Explore');
  assert.ok(bottomNav.includes('onOpenReceiptScanner') && bottomNav.includes('mobile-bottom-qr-btn'), 'Center FAB must open Scan Receipt camera');
  assert.ok(bottomNav.includes("setActiveTab('community')") && bottomNav.includes('{SPOT_FEED_NAME}'), 'Tab 3 must remain Spot Jimat');
  assert.ok(bottomNav.includes("setActiveTab('messages')") && bottomNav.includes('{MESSAGES_SECTION_NAME}'), 'Tab 4 must be Messages');

  // Unread badge on Messages tab
  assert.ok(bottomNav.includes('totalUnreadMessages > 0'), 'Messages tab must conditionally render unread badge');
  assert.ok(bottomNav.includes('mobile-bottom-nav-badge'), 'Messages tab must style unread badge');

  // Removed Accounts & More tabs from bottom bar
  assert.ok(!bottomNav.includes("setActiveTab('accounts')"), 'Accounts must no longer be on the bottom nav bar');
  assert.ok(!bottomNav.includes('>More<'), 'More must no longer be on the bottom nav bar');

  // Confirm tab order: Home -> Explore -> Scan Receipt -> Spot Jimat -> Messages
  const idxHome = bottomNav.indexOf("setActiveTab('dashboard')");
  const idxExplore = bottomNav.indexOf("setActiveTab('explore')");
  const idxScanReceipt = bottomNav.indexOf('onOpenReceiptScanner');
  const idxSpotJimat = bottomNav.indexOf("setActiveTab('community')");
  const idxMessages = bottomNav.indexOf("setActiveTab('messages')");
  assert.ok(
    idxHome < idxExplore && idxExplore < idxScanReceipt && idxScanReceipt < idxSpotJimat && idxSpotJimat < idxMessages,
    'Bottom nav tabs must be ordered: Home, Explore, Scan Receipt, Spot Jimat, Messages'
  );
});

test('2. Floating "More" button sits bottom-left on mobile mirroring AI FAB and both hide in full-screen chats', () => {
  const floatingNav = read('src/components/FloatingNavButton.jsx');
  const floatingChat = read('src/components/AIChat/FloatingChatButton.jsx');
  const app = read('src/App.jsx');

  // Hidden on desktop by default, enabled on mobile (<= 900px)
  assert.ok(floatingNav.includes('display: none;'), 'FloatingNavButton must stay hidden on desktop');
  assert.ok(floatingNav.includes('@media (max-width: 900px)'), 'FloatingNavButton must define mobile media query');
  const mobileBlock = floatingNav.slice(floatingNav.indexOf('@media (max-width: 900px)'));
  assert.ok(mobileBlock.includes('display: flex;'), 'FloatingNavButton must be displayed on mobile');
  assert.ok(
    mobileBlock.includes('bottom: calc(var(--mobile-nav-height, 66px) + 0.9rem + env(safe-area-inset-bottom, 0px));'),
    'FloatingNavButton must sit cleanly above the bottom nav bar matching AI FAB vertical offset'
  );
  assert.ok(
    mobileBlock.includes('left: max(0.85rem, env(safe-area-inset-left, 0.85rem));'),
    'FloatingNavButton must sit on bottom-left mirroring AI FAB on bottom-right'
  );
  assert.ok(mobileBlock.includes('width: 46px;') && mobileBlock.includes('height: 46px;'), 'FloatingNavButton size must match mobile AI FAB (46px)');

  // Verify AI FAB mirrors on bottom-right with exact same vertical offset and size
  assert.ok(
    floatingChat.includes('bottom: calc(var(--mobile-nav-height, 66px) + 0.9rem + env(safe-area-inset-bottom, 0px));') &&
    floatingChat.includes('right: max(0.85rem, env(safe-area-inset-right, 0.85rem));'),
    'FloatingChatButton must mirror FloatingNavButton on bottom-right'
  );

  // Both FABs hidden inside full-screen Messages, AI Assistant, and Scan QR
  assert.ok(app.includes("const isMobileFullScreenChat = activeTab === 'messages' && Boolean(activeConversationId);"));
  assert.ok(app.includes("const hideFloatingAiFab = activeTab === 'ai-chat' || isScanQrScreen || isMobileFullScreenChat;"));
  assert.ok(app.includes('{!hideFloatingAiFab && (') && app.includes('<FloatingChatButton'));
  assert.ok(app.includes('{!hideFloatingAiFab && !isAiChatOpen && (') && app.includes('<FloatingNavButton'));
});

test('3. Top-right mobile Profile dropdown is compact & focused without Theme Preset or redundant nav links', () => {
  const header = read('src/components/Header.jsx');
  const dropdownStart = header.indexOf('className="mobile-profile-dropdown');
  const dropdownEnd = header.indexOf('<style>', dropdownStart);
  assert.ok(dropdownStart !== -1 && dropdownEnd !== -1, 'Mobile profile dropdown markup must exist');

  const dropdown = header.slice(dropdownStart, dropdownEnd);

  // Keeps compact user header
  assert.ok(dropdown.includes('<UserAvatar'), 'Dropdown must keep user avatar');
  assert.ok(dropdown.includes('{displayName}'), 'Dropdown must keep user display name');
  assert.ok(dropdown.includes('Active'), 'Dropdown must keep active status badge');

  // Removed Theme Preset & redundant nav links
  assert.ok(!dropdown.includes('Theme Preset'), 'Dropdown must remove Theme Preset section');
  assert.ok(!dropdown.includes('PRESET_THEMES'), 'Dropdown must not render theme preset buttons');
  assert.ok(!dropdown.includes('KampusKash Connect'), 'Dropdown must remove redundant KampusKash Connect link');
  assert.ok(!dropdown.includes('Messages (Real-Time Chat)'), 'Dropdown must remove redundant Messages link');

  // Keeps focused actions: Profile (Edit + Public), Settings, Export PDF Report, Log Out
  assert.ok(dropdown.includes('Edit Profile &amp; Avatar'), 'Dropdown must include Edit Profile & Avatar');
  assert.ok(dropdown.includes('Public Profile'), 'Dropdown must include Public Profile');
  assert.ok(dropdown.includes("onNavigateTab('settings')") && dropdown.includes('>Settings<'), 'Dropdown must include Settings link');
  assert.ok(dropdown.includes('Export PDF Report'), 'Dropdown must include Export PDF Report');
  assert.ok(dropdown.includes('Log Out') && dropdown.includes('handleLogout'), 'Dropdown must include Log Out at the bottom');

  // Desktop header is decluttered: NotificationBell + Profile dropdown housing Theme, Public Profile, Export PDF, Log Out
  const desktopSection = header.slice(header.indexOf('className="header-desktop-actions"'), dropdownStart);
  assert.ok(desktopSection.includes('desktop-profile-dropdown'), 'Desktop header must render minimal Profile dropdown');
  assert.ok(desktopSection.includes('PRESET_THEMES'), 'Desktop Profile dropdown must preserve Theme switcher');
  assert.ok(desktopSection.includes('Public Profile'), 'Desktop Profile dropdown must preserve Public Profile');
  assert.ok(desktopSection.includes('Export PDF Report'), 'Desktop Profile dropdown must preserve Export PDF Report');
});

test('4. Mobile left drawer removes bottom-bar redundant links while preserving full desktop sidebar', () => {
  const sidebar = read('src/components/Sidebar.jsx');

  // Mobile drawer order contains only the 7 non-redundant tools
  assert.ok(sidebar.includes('const MOBILE_DRAWER_ITEM_IDS = ['), 'Sidebar must define explicit mobile drawer items');
  const mobileIdsBlock = sidebar.slice(
    sidebar.indexOf('const MOBILE_DRAWER_ITEM_IDS = ['),
    sidebar.indexOf('];', sidebar.indexOf('const MOBILE_DRAWER_ITEM_IDS = [')) + 2
  );

  for (const keepId of ['accounts', 'transactions', 'budgets', 'savings', 'reports', 'connect', 'settings']) {
    assert.ok(mobileIdsBlock.includes(`'${keepId}'`), `Mobile drawer must include ${keepId}`);
  }
  for (const dropId of ['dashboard', 'pay', 'messages', 'explore', 'community', 'ai-chat']) {
    assert.ok(!mobileIdsBlock.includes(`'${dropId}'`), `Mobile drawer must exclude redundant route ${dropId}`);
  }

  // + Add Transaction button stays at top of sidebar/drawer
  assert.ok(sidebar.includes('+ Add Transaction'), 'Sidebar/drawer must retain + Add Transaction button');

  // Desktop sidebar retains all links intact
  const navItemsBlock = sidebar.slice(
    sidebar.indexOf('const navItems = ['),
    sidebar.indexOf('];', sidebar.indexOf('const navItems = [')) + 2
  );
  for (const desktopId of [
    'dashboard', 'pay', 'ai-chat', 'connect', 'messages', 'community',
    'transactions', 'accounts', 'budgets', 'savings', 'explore', 'reports', 'settings'
  ]) {
    assert.ok(navItemsBlock.includes(`id: '${desktopId}'`), `Desktop sidebar must retain ${desktopId}`);
  }

  // Responsive matchMedia toggle uses displayedNavItems
  assert.ok(sidebar.includes("window.matchMedia('(max-width: 900px)')"), 'Sidebar must track <= 900px mobile viewport');
  assert.ok(sidebar.includes('displayedNavItems.map'), 'Sidebar nav must render displayedNavItems');
});
