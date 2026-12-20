/**
 * KampusKash Tutorial Service
 * Central definition of tour steps, walkthrough milestones, and helpers.
 */
import { PRESET_THEMES } from '../utils/themeEngine.js';

export const TOUR_THEME_NAMES = PRESET_THEMES.map((theme) => theme.name);

const formattedThemeList = TOUR_THEME_NAMES.join(', ');

export const TOUR_STEPS = [
  {
    id: 'welcome',
    targetSelector: '[data-tour="dashboard-metrics"]',
    tab: 'dashboard',
    title: 'Welcome to KampusKash',
    description:
      'Your all-in-one student financial command center. These are sample student numbers to show how your metrics look. Yours will fill up as you add everyday transactions.',
    iconName: 'LayoutDashboard',
    preferredPosition: 'bottom'
  },
  {
    id: 'student-identity',
    targetSelector: '[data-tour="profile-btn"]',
    tab: 'dashboard',
    title: 'Your Student Header & Quick Menu',
    description:
      'Tap your avatar in the header anytime to view your campus profile, switch themes, open Settings, or grab a PDF statement. Your notification bell sits right beside it.',
    iconName: 'Sparkles',
    preferredPosition: 'bottom'
  },
  {
    id: 'mobile-bottom-nav',
    targetSelector: '[data-tour="mobile-bottom-nav"]',
    tab: 'dashboard',
    mobileOnly: true,
    mobileSheetPosition: 'top',
    spotlightOffsetTop: 22,
    title: 'Mobile Bottom Bar',
    description:
      'Jump straight to Home, Explore, Spot Jimat, and Messages from the bottom bar, or tap the middle Scan Receipt button to snap a receipt fast. Use the bottom-left menu button for all other pages.',
    iconName: 'Compass',
    preferredPosition: 'top'
  },
  {
    id: 'my-accounts',
    targetSelector: '[data-tour="accounts-page-header"], [data-tour="accounts-add-btn"], [data-tour="accounts"]',
    tab: 'accounts',
    title: 'My Accounts & Balances',
    description:
      "View all your balances across Maybank, Touch 'n Go, and Cash right here on the Accounts page. Tap Add Account anytime to add another bank, e-wallet, or cash stash.",
    iconName: 'Landmark',
    preferredPosition: 'bottom'
  },
  {
    id: 'spending-breakdown',
    targetSelector: '[data-tour="category-chart"]',
    tab: 'reports',
    title: 'Category Spending Breakdown',
    description:
      'Your Spending by Category chart lives here in Reports. See where your duit goes across food, transport, books, and campus essentials with the interactive colour-coded chart.',
    iconName: 'PieChart',
    preferredPosition: 'right'
  },
  {
    id: 'export-pdf',
    targetSelector: '[data-tour="export-pdf-btn"]',
    tab: 'dashboard',
    requiresProfileDropdown: true,
    title: 'One-Click PDF Statement',
    description:
      'Open your profile menu anytime and tap Export PDF Report for a clean, printable statement to share with parents or scholarship sponsors. (Export is paused during tutorial mode).',
    iconName: 'FileText',
    preferredPosition: 'left'
  },
  {
    id: 'transactions-nav',
    targetSelector: '[data-tour="nav-transactions"]',
    tab: 'transactions',
    requiresMobileSidebar: true,
    title: 'Transaction Records & Smart Search',
    description:
      'Explore your complete transaction ledger. Notice how search and filters work with sample entries. You can filter expenses, income, or specific accounts with one click.',
    iconName: 'ReceiptText',
    preferredPosition: 'right'
  },
  {
    id: 'add-transaction',
    targetSelector: '[data-tour="transactions-actions"], [data-tour="transactions-add-btn"], [data-tour="add-transaction"]',
    tab: 'transactions',
    title: 'Record Income & Expenses',
    description:
      'Log spending four ways: manual entry with Add, Scan Receipt to auto-fill from a receipt photo, Import Statement to upload bank PDFs or CSVs in bulk, or chatting with Kash. Test entries stay safely in sample memory during the tour.',
    iconName: 'PlusCircle',
    preferredPosition: 'bottom'
  },
  {
    id: 'kash-ai',
    targetSelector: '[data-tour="kash-top-bar"]',
    tab: 'ai-chat',
    title: 'Chat with Kash AI',
    description:
      'Log expenses just by chatting with Kash, or switch tabs for spending insights and a monthly report. Your chat history is saved automatically so you can pick up anytime.',
    iconName: 'KashAI',
    preferredPosition: 'bottom'
  },
  {
    id: 'budgets-nav',
    targetSelector: '[data-tour="nav-budgets"]',
    tab: 'budgets',
    requiresMobileSidebar: true,
    title: 'Category Budgets & Limit Warnings',
    description:
      'Set monthly spending caps for food, transport, or leisure. Sample budgets illustrate active limits, approaching warnings (yellow 80%+), and over-budget alerts (red).',
    iconName: 'Target',
    preferredPosition: 'right'
  },
  {
    id: 'savings-nav',
    targetSelector: '[data-tour="nav-savings"]',
    tab: 'savings',
    requiresMobileSidebar: true,
    title: 'Student Savings Goals',
    description:
      'Save towards what matters most — a new laptop, emergency fund, or trip. Try depositing sample funds to see progress percentages and remaining targets update live.',
    iconName: 'PiggyBank',
    preferredPosition: 'right'
  },
  {
    id: 'reports-nav',
    targetSelector: '[data-tour="nav-reports"]',
    tab: 'reports',
    requiresMobileSidebar: true,
    title: 'Reports & Trend Analytics',
    description:
      'Gain deep financial insights with multi-month cashflow bar charts, net savings calculations, and spending breakdown across all your linked student accounts.',
    iconName: 'BarChart3',
    preferredPosition: 'right'
  },
  {
    id: 'connect-messages',
    targetSelector: '[data-tour="connect-header"]',
    tab: 'connect',
    title: 'Connect & Messages',
    description:
      'Meet campus friends in Connect across Discover, Friends, Groups, savings challenges, communities, and leaderboards. Hop into Messages anytime for real-time chat with friends.',
    iconName: 'Users',
    preferredPosition: 'bottom'
  },
  {
    id: 'spot-jimat-explore',
    targetSelector: '[data-tour="spot-jimat-header"]',
    tab: 'community',
    title: 'Spot Jimat & Explore Map',
    description:
      'Browse Spot Jimat for student-shared cheap food, thrift finds, study spots, and student discounts across campus. Tap Peta or Explore for a campus map with cafés, restaurants, mamak, and live location.',
    iconName: 'UtensilsCrossed',
    preferredPosition: 'bottom'
  },
  {
    id: 'profile-customization',
    targetSelector: '[data-tour="settings-profile-summary"], [data-tour="settings-profile-card"], [data-tour="sidebar-profile-card"], [data-tour="profile-btn"]',
    tab: 'settings',
    title: 'Student Profile & Avatar Customizer',
    description:
      'Express your campus persona! Pick from 8 modern preset avatars (Scholar, Techie, Smart Saver, Creative, etc.) or upload your photo (<2MB). Your profile stays 100% real.',
    iconName: 'User',
    preferredPosition: 'bottom'
  },
  {
    id: 'theme-selector',
    targetSelector: '[data-tour="theme-selector-header"], [data-tour="theme-selector"]',
    tab: 'settings',
    title: 'Themes & Custom Colours',
    description: `Switch between ${PRESET_THEMES.length} themes (${formattedThemeList}) or fine-tune your own accent colours anytime.`,
    iconName: 'Palette',
    preferredPosition: 'top'
  },
  {
    id: 'data-backup-replay',
    targetSelector: '[data-tour="replay-tutorial-btn"], [data-tour="backup-manager"]',
    tab: 'settings',
    title: 'Data Backup & Tutorial Replay',
    description:
      'Keep full control of your financial data with JSON export and import. You can replay this interactive tutorial anytime from Settings whenever you need a tour.',
    iconName: 'BookOpen',
    preferredPosition: 'top'
  },
  {
    id: 'install-app',
    targetSelector: '[data-tour="install-app-btn"]',
    tab: 'settings',
    requiresMobileSidebar: true,
    requiresNotInstalled: true,
    mobileSheetPosition: 'top',
    title: 'Install KampusKash on Your Phone',
    description:
      'Tap Install App to add KampusKash to your home screen as a fast, full-screen app on iOS or Android. Quick access anytime, even between lectures.',
    iconName: 'Smartphone',
    preferredPosition: 'right'
  },
  {
    id: 'finish',
    targetSelector: null,
    tab: 'dashboard',
    title: "You're all set! 🎓",
    description:
      "Tutorial finished. We're switching you back to your real account, which starts empty. Add your first transaction to get started.",
    iconName: 'Check',
    preferredPosition: 'center'
  }
];

export function getTourStepById(id) {
  return TOUR_STEPS.find((step) => step.id === id);
}

export function getTotalTourSteps() {
  return TOUR_STEPS.length;
}
