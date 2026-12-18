import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { SocialWalletProvider, useSocialWallet } from './context/SocialWalletContext';
import { DEMO_WALLET } from './config/appConstants';
import { missingFirebaseKeys } from './firebase';
import { scheduleIdlePreloads } from './utils/viewPreloader';

import FullScreenLoader from './components/FullScreenLoader';
import OfflineBanner from './components/OfflineBanner';
import PWAInstallPrompt from './components/PWAInstallPrompt';
import ResetPassword from './components/ResetPassword';
import GlitterBackground from './components/GlitterBackground';
import AmbientParticles from './components/AmbientParticles';
import Auth from './Auth';
import LandingPage from './components/LandingPage';
import { setThemeMode } from './utils/themeEngine';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import Tutorial from './components/Tutorial';
import WelcomeIntroModal from './components/WelcomeIntroModal';
import ErrorBoundary from './components/ErrorBoundary';
import { DashboardSkeleton } from './components/Skeleton';
import { ToastProvider } from './context/ToastContext';

import DashboardView from './views/DashboardView';
import TransactionsView from './views/TransactionsView';
import BudgetsView from './views/BudgetsView';
import SavingsView from './views/SavingsView';
import AccountsView from './views/AccountsView';
import ReportsView from './views/ReportsView';
import SettingsView from './views/SettingsView';
import ExploreView from './views/ExploreView';
import CommunityView from './views/CommunityView';
import AIChatView from './views/AIChatView';
import PayView from './views/PayView';
import ConnectView from './views/ConnectView';
import MessagesView from './views/MessagesView';
import PhonicsLevel1View from './views/PhonicsLevel1View';
import FloatingChatButton from './components/AIChat/FloatingChatButton';
import FloatingNavButton from './components/FloatingNavButton';

import TransactionModal from './components/TransactionModal';
import ReceiptScannerModal from './components/ReceiptScannerModal';
import BudgetModal from './components/BudgetModal';
import SavingsModal from './components/SavingsModal';
import CategoryModal from './components/CategoryModal';
import AccountModal from './components/AccountModal';
import ProfileModal from './components/ProfileModal';
import PublicProfileModal from './components/social/PublicProfileModal';
import StatusComposerModal from './components/social/StatusComposerModal';
import StatusViewerModal from './components/social/StatusViewerModal';
import WalletReceiptModal from './components/wallet/WalletReceiptModal';
import ScanPaySheet from './components/wallet/ScanPaySheet';
import OnboardingWizard from './components/OnboardingWizard';
import { DemoModeProvider } from './context/DemoModeProvider';
import TutorialDemoBanner from './components/TutorialDemoBanner';

function getInitialRouteInfo() {
  try {
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const search = (window.location.search || '').toLowerCase();
    if (
      pathname.includes('/scan-user') ||
      hash.includes('scan-user') ||
      /[?&]id=kkid_[a-z0-9]{12,32}/.test(search)
    ) {
      return DEMO_WALLET ? { tab: 'pay', subroute: 'scan' } : { tab: 'dashboard', subroute: null };
    }
    if (pathname.includes('/ai-chat') || hash === '#ai-chat' || pathname.includes('/chat')) {
      return { tab: 'ai-chat', subroute: null };
    }
    if (
      pathname.includes('/community') ||
      pathname.includes('/spot-jimat') ||
      pathname.includes('/spots') ||
      pathname.includes('/makan-murah') ||
      hash === '#community' ||
      hash === '#spot-jimat'
    ) {
      return { tab: 'community', subroute: null };
    }
    if (
      pathname.includes('/pay') ||
      hash.startsWith('#pay') ||
      hash.startsWith('#/pay')
    ) {
      if (!DEMO_WALLET) {
        return { tab: 'dashboard', subroute: null };
      }
      let subroute = null;
      if (pathname.includes('/pay/scan') || hash.includes('scan')) subroute = 'scan';
      else if (pathname.includes('/pay/my-qr') || pathname.includes('/pay/myqr') || hash.includes('my-qr') || hash.includes('myqr')) subroute = 'my-qr';
      else if (pathname.includes('/pay/transfer') || hash.includes('transfer')) subroute = 'transfer';
      else if (pathname.includes('/pay/request') || hash.includes('request')) subroute = 'request';
      else if (pathname.includes('/pay/history') || hash.includes('history')) subroute = 'history';
      return { tab: 'pay', subroute };
    }
    if (
      pathname.includes('/connect') ||
      hash.startsWith('#connect') ||
      hash.startsWith('#/connect')
    ) {
      return { tab: 'connect', subroute: null };
    }
    if (
      pathname.includes('/messages') ||
      pathname.includes('/messenger') ||
      hash.startsWith('#messages') ||
      hash.startsWith('#/messages')
    ) {
      return { tab: 'messages', subroute: null };
    }
    if (pathname.includes('/explore') || hash === '#explore') return { tab: 'explore', subroute: null };
    if (pathname.includes('/transactions') || hash === '#transactions') return { tab: 'transactions', subroute: null };
    if (pathname.includes('/budgets') || hash === '#budgets') return { tab: 'budgets', subroute: null };
    if (pathname.includes('/savings') || hash === '#savings') return { tab: 'savings', subroute: null };
    if (pathname.includes('/accounts') || hash === '#accounts' || pathname.includes('/wallet') || hash === '#wallet') return { tab: 'accounts', subroute: null };
    if (pathname.includes('/reports') || hash === '#reports') return { tab: 'reports', subroute: null };
    if (pathname.includes('/settings') || hash === '#settings') return { tab: 'settings', subroute: null };
  } catch {}
  return { tab: 'dashboard', subroute: null };
}

function getInitialTabFromUrl() {
  return getInitialRouteInfo().tab;
}

function AppLayout({
  activeTab,
  setActiveTab,
  paySubroute,
  onTabChange,
  isMobileOpen,
  setIsMobileOpen,
  isProfileModalOpen,
  setIsProfileModalOpen,
  isOnboardingActive,
  onboardingStep,
  updateOnboardingStep,
  isTourActive,
  onExitTour,
  onReplayTutorial,
  isWelcomeIntroOpen,
  onCompleteWelcomeIntro,
  onSkipWelcomeIntro,
  isLoading,
  loadError
}) {
  const { user } = useAuth();
  const { activeReceiptModal, setActiveReceiptModal, activeConversationId } = useSocialWallet();
  const isScanQrScreen = DEMO_WALLET && activeTab === 'pay' && paySubroute === 'scan';
  const isMobileFullScreenChat = activeTab === 'messages' && Boolean(activeConversationId);
  const hideFloatingAiFab = activeTab === 'ai-chat' || isScanQrScreen || isMobileFullScreenChat;
  const hideMobileBottomNav = activeTab === 'ai-chat' || isMobileFullScreenChat;

  // Collapsible desktop sidebar preference (persisted in localStorage; auto-collapses on /messages like IG DM)
  const [userSidebarCollapsed, setUserSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('kampuskash_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [messagesManualExpand, setMessagesManualExpand] = useState(false);

  const isDesktopSidebarCollapsed = activeTab === 'messages' ? !messagesManualExpand : userSidebarCollapsed;

  const handleToggleSidebarCollapse = () => {
    if (activeTab === 'messages') {
      setMessagesManualExpand((prev) => !prev);
      return;
    }
    setUserSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('kampuskash_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // Hide floating PWA install banner while inside Messages or Kash AI so it never overlaps the composer
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return undefined;
    const shouldHideBanner = activeTab === 'messages' || activeTab === 'ai-chat';
    if (shouldHideBanner) {
      document.body.setAttribute('data-hide-pwa-banner', 'true');
    } else {
      document.body.removeAttribute('data-hide-pwa-banner');
    }
    return () => {
      document.body.removeAttribute('data-hide-pwa-banner');
    };
  }, [activeTab]);

  // Block route navigation during Step A profile setup & auto-collapse desktop sidebar on /messages
  const handleTabChange = (newTab, sub = null) => {
    if (isOnboardingActive && onboardingStep === 'profile') {
      return; // Route blocked until profile setup is complete
    }
    if (!DEMO_WALLET && newTab === 'pay') {
      newTab = 'dashboard';
      sub = null;
    }
    if (newTab === 'messages') {
      setMessagesManualExpand(false);
    }
    if (onTabChange) {
      onTabChange(newTab, sub);
      return;
    }
    setActiveTab(newTab);
    try {
      const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
      let urlSlug = newTab === 'community' ? 'spot-jimat' : newTab;
      if (newTab === 'pay') {
        urlSlug = sub ? `pay/${sub}` : 'pay';
      }
      const targetUrl = newTab === 'dashboard' ? (basePath || '/') : `${basePath}/${urlSlug}`;
      window.history.pushState({ tab: newTab, subroute: sub }, document.title, targetUrl);
    } catch {}
  };

  // Scroll main area to top when active tab changes
  useEffect(() => {
    const mainWrapper = document.querySelector('.main-wrapper');
    if (mainWrapper) {
      mainWrapper.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  const handleOpenProfileModal = () => {
    if (isOnboardingActive && onboardingStep === 'profile') return;
    setIsProfileModalOpen(true);
  };

  // Modal Control States
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);

  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  
  const [isSavingsModalOpen, setIsSavingsModalOpen] = useState(false);
  const [savingsModalMode, setSavingsModalMode] = useState('create');
  const [selectedSavingsGoalId, setSelectedSavingsGoalId] = useState(null);
  const [editingSavings, setEditingSavings] = useState(null);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState(null);

  // Floating AI Assistant State & Live Receipt Camera Modal State
  const [isAiChatOpen, setIsAiChatOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);

  // Prefetch heavy lazy chunks (e.g., Leaflet ExploreMap) during browser idle time
  useEffect(() => scheduleIdlePreloads(), []);

  const handleOpenAddTransaction = (prefill = null) => {
    // Buttons wired as onClick={onOpenAddTransaction} pass a click event; that is not prefill data
    const isPrefill = prefill && typeof prefill === 'object' && !prefill.nativeEvent && !(prefill instanceof Event);
    setEditingTransaction(isPrefill ? prefill : null);
    setIsTransactionModalOpen(true);
  };

  const handleEditTransaction = (tx) => {
    setEditingTransaction(tx);
    setIsTransactionModalOpen(true);
  };

  const handleOpenAddBudget = () => {
    setEditingBudget(null);
    setIsBudgetModalOpen(true);
  };

  const handleEditBudget = (budget) => {
    setEditingBudget(budget);
    setIsBudgetModalOpen(true);
  };

  const handleOpenAddSavings = () => {
    setSavingsModalMode('create');
    setSelectedSavingsGoalId(null);
    setEditingSavings(null);
    setIsSavingsModalOpen(true);
  };

  const handleEditSavings = (goal) => {
    setSavingsModalMode('edit');
    setSelectedSavingsGoalId(goal.id);
    setEditingSavings(goal);
    setIsSavingsModalOpen(true);
  };

  const handleOpenDepositSavings = (goalId) => {
    setSavingsModalMode('deposit');
    setSelectedSavingsGoalId(goalId);
    setEditingSavings(null);
    setIsSavingsModalOpen(true);
  };

  const handleOpenAddCategory = () => {
    setIsCategoryModalOpen(true);
  };

  const handleOpenAddAccount = () => {
    setEditingAccount(null);
    setIsAccountModalOpen(true);
  };

  const handleEditAccount = (account) => {
    setEditingAccount(account);
    setIsAccountModalOpen(true);
  };

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardView
            onOpenAddTransaction={handleOpenAddTransaction}
            onOpenAddBudget={handleOpenAddBudget}
            onOpenAddSavings={handleOpenAddSavings}
            onOpenAddAccount={handleOpenAddAccount}
            onOpenAIChat={() => setIsAiChatOpen(true)}
            onNavigateTab={handleTabChange}
          />
        );
      case 'transactions':
        return (
          <TransactionsView
            onOpenAddTransaction={handleOpenAddTransaction}
            onEditTransaction={handleEditTransaction}
            onOpenReceiptScanner={() => setIsReceiptScannerOpen(true)}
          />
        );
      case 'budgets':
        return (
          <BudgetsView
            onOpenAddBudget={handleOpenAddBudget}
            onEditBudget={handleEditBudget}
          />
        );
      case 'savings':
        return (
          <SavingsView
            onOpenAddSavings={handleOpenAddSavings}
            onOpenDepositSavings={handleOpenDepositSavings}
            onEditSavings={handleEditSavings}
          />
        );
      case 'accounts':
        return (
          <AccountsView
            onOpenAddAccount={handleOpenAddAccount}
            onEditAccount={handleEditAccount}
            onNavigateTab={handleTabChange}
          />
        );
      case 'pay':
        if (!DEMO_WALLET) {
          return (
            <DashboardView
              onOpenAddTransaction={handleOpenAddTransaction}
              onOpenAddBudget={handleOpenAddBudget}
              onOpenAddSavings={handleOpenAddSavings}
              onOpenAddAccount={handleOpenAddAccount}
              onOpenAIChat={() => setIsAiChatOpen(true)}
              onNavigateTab={handleTabChange}
            />
          );
        }
        return (
          <PayView
            subroute={paySubroute}
            onNavigateSubroute={(sub) => handleTabChange('pay', sub)}
            onNavigateTab={handleTabChange}
          />
        );
      case 'community':
        return (
          <CommunityView
            onNavigateToExplore={() => handleTabChange('explore')}
          />
        );
      case 'connect':
        return (
          <ConnectView
            onOpenProfileModal={handleOpenProfileModal}
            onNavigateTab={handleTabChange}
          />
        );
      case 'messages':
        return <MessagesView />;
      case 'explore':
        return (
          <ExploreView
            onOpenAddTransaction={handleOpenAddTransaction}
            onNavigateToBudgets={() => handleTabChange('budgets')}
            onNavigateToCommunity={() => handleTabChange('community')}
          />
        );
      case 'ai-chat':
        return (
          <AIChatView
            onBack={() => handleTabChange('dashboard')}
            onOpenMobileMenu={() => setIsMobileOpen(true)}
            onOpenAddTransaction={handleOpenAddTransaction}
          />
        );
      case 'reports':
        return <ReportsView />;
      case 'settings':
      case 'profile':
        return (
          <SettingsView
            onOpenAddCategory={handleOpenAddCategory}
            onReplayTutorial={onReplayTutorial}
            onOpenProfileModal={handleOpenProfileModal}
          />
        );
      default:
        return (
          <DashboardView
            onOpenAddTransaction={handleOpenAddTransaction}
            onOpenAddBudget={handleOpenAddBudget}
            onOpenAddSavings={handleOpenAddSavings}
            onOpenAddAccount={handleOpenAddAccount}
            onOpenAIChat={() => setIsAiChatOpen(true)}
          />
        );
    }
  };

  return (
    <div className={`app-container ${isScanQrScreen ? 'scan-qr-locked-mode' : ''} ${isDesktopSidebarCollapsed ? 'sidebar-collapsed' : ''} ${activeTab === 'messages' ? 'messages-edge-mode' : ''}`}>
      <GlitterBackground />
      <AmbientParticles />

      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        onOpenAddTransaction={handleOpenAddTransaction}
        onOpenProfileModal={handleOpenProfileModal}
        onOpenReceiptScanner={() => setIsReceiptScannerOpen(true)}
        isMobileOpen={isMobileOpen}
        setIsMobileOpen={setIsMobileOpen}
        hideMobileBottomNav={hideMobileBottomNav}
        isCollapsed={isDesktopSidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
      />

      <div className="main-wrapper">
        <Header
          onOpenMobileMenu={() => setIsMobileOpen(true)}
          onOpenProfileModal={handleOpenProfileModal}
          onNavigateTab={handleTabChange}
        />

        <main className="content-area">
          <TutorialDemoBanner onExitTour={onExitTour} />

          {isLoading ? (
            <DashboardSkeleton />
          ) : (
            <>
              {loadError && (
                <div style={{
                  padding: '0.75rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--warning-bg)',
                  color: 'var(--warning)',
                  fontWeight: 600,
                  fontSize: '0.85rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}>
                  ⚠️ {loadError}
                </div>
              )}
              <div key={activeTab} className="page-transition-wrapper">
                {renderActiveView()}
              </div>
            </>
          )}
        </main>
      </div>

      <TransactionModal
        isOpen={isTransactionModalOpen}
        onClose={() => setIsTransactionModalOpen(false)}
        initialData={editingTransaction}
      />

      <ReceiptScannerModal
        isOpen={isReceiptScannerOpen}
        onClose={() => setIsReceiptScannerOpen(false)}
        onCapture={(file, previewUrl) => {
          handleOpenAddTransaction({
            type: 'expense',
            receiptFile: file,
            receiptPreviewUrl: previewUrl
          });
        }}
      />

      <BudgetModal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        initialData={editingBudget}
      />

      <SavingsModal
        isOpen={isSavingsModalOpen}
        onClose={() => setIsSavingsModalOpen(false)}
        mode={savingsModalMode}
        goalId={selectedSavingsGoalId}
        initialData={editingSavings}
      />

      <CategoryModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
      />

      <AccountModal
        isOpen={isAccountModalOpen}
        onClose={() => setIsAccountModalOpen(false)}
        initialData={editingAccount}
      />

      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />

      {/* Global Social Public Profile Modal */}
      <PublicProfileModal />

      {/* Global 24-Hour Status Composer & Full-Screen Status Viewer */}
      <StatusComposerModal />
      <StatusViewerModal />

      {/* Global Scan / Pay & Transfer Sheet */}
      {DEMO_WALLET && <ScanPaySheet />}

      {/* Global KampusKash Demo Wallet Receipt Modal */}
      {DEMO_WALLET && (
        <WalletReceiptModal
          receipt={activeReceiptModal}
          currentUserId={user?.id}
          onClose={() => setActiveReceiptModal(null)}
        />
      )}

      {/* Floating Kash Assistant Button & Popup Panel (hidden on Kash, Scan QR, and open Messages chat) */}
      {!hideFloatingAiFab && (
        <FloatingChatButton
          isOpen={isAiChatOpen}
          onToggle={setIsAiChatOpen}
          onOpenAddTransaction={handleOpenAddTransaction}
        />
      )}

      {/* Floating Mobile More / Menu Button (Bottom-Left, hidden inside full-screen Messages, AI Assistant, and Scan QR) */}
      {!hideFloatingAiFab && !isAiChatOpen && (
        <FloatingNavButton
          isOpen={isMobileOpen}
          onOpen={() => setIsMobileOpen(true)}
        />
      )}

      {/* Step A: Profile Setup Wizard (shown after WelcomeIntroModal finishes so modals never overlap) */}
      {isOnboardingActive && onboardingStep === 'profile' && !isWelcomeIntroOpen && (
        <OnboardingWizard
          onCompleteProfile={() => {
            updateOnboardingStep('tutorial');
            setActiveTab('dashboard');
          }}
        />
      )}

      {/* Step A-2: 3-Screen Welcome Introduction */}
      <WelcomeIntroModal
        isOpen={Boolean(isWelcomeIntroOpen)}
        onComplete={onCompleteWelcomeIntro}
        onSkip={onSkipWelcomeIntro}
      />

      {/* Step B / Replay: Modern Contextual Product Tour */}
      {isTourActive && !isWelcomeIntroOpen && (
        <Tutorial
          onComplete={onExitTour}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          isTransactionModalOpen={isTransactionModalOpen}
          onOpenAddTransaction={handleOpenAddTransaction}
          isProfileModalOpen={isProfileModalOpen}
          onOpenProfileModal={handleOpenProfileModal}
          onCloseProfileModal={() => setIsProfileModalOpen(false)}
        />
      )}
    </div>
  );
}

function AppContent() {
  const { user, logout } = useAuth();
  const {
    completeTutorial,
    onboardingCompleted,
    onboardingStep,
    updateOnboardingStep,
    completeOnboarding,
    isLoading,
    loadError
  } = useFinance();
  const [activeTab, setActiveTab] = useState(getInitialTabFromUrl);
  const [paySubroute, setPaySubroute] = useState(() => getInitialRouteInfo().subroute);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isReplayingTutorial, setIsReplayingTutorial] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isWelcomeIntroOpen, setIsWelcomeIntroOpen] = useState(() => {
    try {
      if (user?.isDemoUser) return false;
      const uid = user?.id || user?.uid;
      if (!uid) return false;
      const seen = localStorage.getItem(`kampuskash_welcome_seen_${uid}`);
      return !seen;
    } catch {
      return false;
    }
  });

  // Synchronize on browser history popstate / back-forward navigation
  useEffect(() => {
    const redirectDisabledPayUrl = () => {
      if (DEMO_WALLET) return;
      try {
        const pathname = window.location.pathname.toLowerCase();
        const hash = window.location.hash.toLowerCase();
        const search = (window.location.search || '').toLowerCase();
        const isPayUrl =
          pathname.includes('/pay') ||
          hash.startsWith('#pay') ||
          hash.startsWith('#/pay') ||
          pathname.includes('/scan-user') ||
          hash.includes('scan-user') ||
          /[?&]id=kkid_[a-z0-9]{12,32}/.test(search);
        if (isPayUrl) {
          const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
          window.history.replaceState({ tab: 'dashboard', subroute: null }, document.title, basePath || '/');
        }
      } catch {}
    };

    redirectDisabledPayUrl();

    const handlePopState = () => {
      redirectDisabledPayUrl();
      const { tab, subroute } = getInitialRouteInfo();
      setActiveTab(tab);
      setPaySubroute(subroute);
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Mandatory Onboarding Flow:
  // Step A: Profile setup (required first, blocks app routes)
  // Step B: Guided interactive tutorial on Dashboard
  const isDemo = Boolean(user?.isDemoUser);
  const isOnboardingActive = !onboardingCompleted && !isDemo;
  const isTourActive = (isOnboardingActive && onboardingStep === 'tutorial') || isReplayingTutorial;
  const isDemoDataActive = isDemo || isTourActive;

  const handleTabChange = (newTab, sub = null) => {
    if (isOnboardingActive && onboardingStep === 'profile') {
      return; // Route blocked until profile setup is complete
    }
    if (!DEMO_WALLET && newTab === 'pay') {
      newTab = 'dashboard';
      sub = null;
    }
    setActiveTab(newTab);
    setPaySubroute(sub || null);
    try {
      const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
      let urlSlug = newTab === 'community' ? 'spot-jimat' : newTab;
      if (newTab === 'pay') {
        urlSlug = sub ? `pay/${sub}` : 'pay';
      }
      const targetUrl = newTab === 'dashboard' ? (basePath || '/') : `${basePath}/${urlSlug}`;
      window.history.pushState({ tab: newTab, subroute: sub }, document.title, targetUrl);
    } catch {}
  };

  const handleCompleteWelcomeIntro = () => {
    try {
      const uid = user?.id || user?.uid;
      if (uid) localStorage.setItem(`kampuskash_welcome_seen_${uid}`, 'true');
    } catch {}
    setIsWelcomeIntroOpen(false);
  };

  const handleSkipWelcomeIntro = () => {
    try {
      const uid = user?.id || user?.uid;
      if (uid) localStorage.setItem(`kampuskash_welcome_seen_${uid}`, 'true');
    } catch {}
    setIsWelcomeIntroOpen(false);
  };

  const handleExitTour = () => {
    try {
      localStorage.removeItem('kampuskash_tutorial_current_step');
    } catch {}
    if (user?.isDemoUser) {
      if (logout) logout();
      return;
    }
    if (isOnboardingActive) {
      completeOnboarding();
    } else {
      completeTutorial();
    }
    setIsReplayingTutorial(false);
    setActiveTab('dashboard');
  };

  return (
    <DemoModeProvider isTourActive={isDemoDataActive} onExitTour={handleExitTour}>
      <SocialWalletProvider onNavigateTab={handleTabChange}>
        <AppLayout
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          paySubroute={paySubroute}
          onTabChange={handleTabChange}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
          isProfileModalOpen={isProfileModalOpen}
          setIsProfileModalOpen={setIsProfileModalOpen}
          isOnboardingActive={isOnboardingActive}
          onboardingStep={onboardingStep}
          updateOnboardingStep={updateOnboardingStep}
          isTourActive={isTourActive}
          onExitTour={handleExitTour}
          onReplayTutorial={() => {
            try {
              const uid = user?.id || user?.uid;
              if (uid) {
                localStorage.setItem(`kampuskash_tutorial_step_${uid}`, '0');
                localStorage.setItem('kampuskash_tutorial_current_step', '0');
              }
            } catch {}
            setIsWelcomeIntroOpen(true);
            setIsReplayingTutorial(true);
            setActiveTab('dashboard');
          }}
          isWelcomeIntroOpen={isWelcomeIntroOpen}
          onCompleteWelcomeIntro={handleCompleteWelcomeIntro}
          onSkipWelcomeIntro={handleSkipWelcomeIntro}
          isLoading={isLoading}
          loadError={loadError}
        />
      </SocialWalletProvider>
    </DemoModeProvider>
  );
}

function FirebaseSetupNotice({ onBack }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '1.5rem'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '520px',
        padding: '2.5rem 2rem',
        background: 'var(--bg-card, rgba(54, 40, 68, 0.85))',
        borderRadius: '16px',
        border: '1px solid var(--border-light, rgba(255, 255, 255, 0.15))',
        boxShadow: '0 32px 64px -16px rgba(0, 0, 0, 0.6)'
      }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.75rem' }}>
          Firebase setup required
        </h1>
        <p style={{ fontSize: '0.9rem', lineHeight: 1.6, color: 'var(--text-muted, rgba(255,255,255,0.65))' }}>
          Add your Firebase web app credentials to the <code>.env</code> file, then restart the dev server.
        </p>
        <ul style={{ margin: '1rem 0 0', paddingLeft: '1.25rem', fontSize: '0.85rem', lineHeight: 1.9 }}>
          {missingFirebaseKeys.map((key) => (
            <li key={key}><code>{key}</code></li>
          ))}
        </ul>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="btn btn-secondary"
            style={{ marginTop: '1.5rem', width: '100%' }}
          >
            ← Back to Landing Page / Demo
          </button>
        )}
      </div>
    </div>
  );
}

function handleRootResetRedirect() {
  try {
    if (typeof window === 'undefined') return false;
    const searchParams = new URLSearchParams(window.location.search);
    const mode = searchParams.get('mode');
    const oobCode = searchParams.get('oobCode');
    const pathname = window.location.pathname.toLowerCase();

    if ((mode === 'resetPassword' || oobCode) && oobCode) {
      if (!pathname.includes('/reset-password')) {
        const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
        const targetUrl = `${basePath}/reset-password?${searchParams.toString()}`;
        window.history.replaceState({ fromRootRedirect: true }, document.title, targetUrl);
        return true;
      }
    }
  } catch (err) {
    console.error('Failed to perform root resetPassword redirect:', err);
  }
  return false;
}

handleRootResetRedirect();

function checkPasswordResetRoute() {
  try {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.toLowerCase();
    const searchParams = new URLSearchParams(window.location.search);
    const mode = searchParams.get('mode');
    const oobCode = searchParams.get('oobCode');

    if (pathname.includes('/reset-password') || pathname.endsWith('reset-password')) {
      return true;
    }
    if (mode === 'resetPassword' || Boolean(oobCode)) {
      return true;
    }
    const hash = window.location.hash;
    if (hash.includes('reset-password') || hash.includes('oobCode')) {
      return true;
    }
  } catch {
    // Fallback
  }
  return false;
}

function DataLoaderReporter({ onDataReady }) {
  const { isLoading } = useFinance();
  useEffect(() => {
    if (!isLoading && typeof onDataReady === 'function') {
      onDataReady();
    }
  }, [isLoading, onDataReady]);
  return null;
}

function checkPhonicsLevelRoute() {
  try {
    if (typeof window === 'undefined') return false;
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    return (
      pathname.includes('/level-1') ||
      pathname.includes('/phonics') ||
      pathname.includes('/lumina') ||
      hash.includes('level-1') ||
      hash.includes('phonics') ||
      hash.includes('lumina')
    );
  } catch {
    return false;
  }
}

function AppAuthenticator() {
  const { user, isAuthenticated, isAuthResolved, isFirebaseConfigured, loginAsDemo, redirectError, pendingLinkCredential } = useAuth();
  const wasAuthenticatedRef = useRef(isAuthenticated);
  const [inPhonicsRoute, setInPhonicsRoute] = useState(checkPhonicsLevelRoute);
  const [inResetFlow, setInResetFlow] = useState(() => {
    handleRootResetRedirect();
    return checkPasswordResetRoute();
  });
  const [authInitialMode, setAuthInitialMode] = useState(() => {
    try {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname.includes('/login') || pathname.endsWith('login')) return 'login';
    } catch {}
    return 'signup';
  });
  const [showAuthForm, setShowAuthForm] = useState(() => {
    try {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname.includes('/login') || pathname.includes('/signup') || pathname.includes('/auth')) return true;
    } catch {}
    return false;
  });
  const [currentTheme, setCurrentTheme] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') || 'dark';
    }
    return 'dark';
  });

  const [loaderDone, setLoaderDone] = useState(() => {
    try {
      return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('skipLoader') === '1';
    } catch {
      return false;
    }
  });
  const [isDataReady, setIsDataReady] = useState(false);

  useEffect(() => {
    handleRootResetRedirect();

    const handleUrlChange = () => {
      handleRootResetRedirect();
      setInPhonicsRoute(checkPhonicsLevelRoute());
      setInResetFlow(checkPasswordResetRoute());
      const path = window.location.pathname.toLowerCase();
      if (path.includes('/login')) {
        setAuthInitialMode('login');
        setShowAuthForm(true);
      } else if (path.includes('/signup')) {
        setAuthInitialMode('signup');
        setShowAuthForm(true);
      }
    };
    window.addEventListener('popstate', handleUrlChange);
    window.addEventListener('hashchange', handleUrlChange);
    return () => {
      window.removeEventListener('popstate', handleUrlChange);
      window.removeEventListener('hashchange', handleUrlChange);
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setLoaderDone(false);
      setIsDataReady(false);
      // Only return to LandingPage on an actual signed-in -> signed-out transition;
      // preserve direct /login, /signup, /auth routes and OAuth redirect error / account-linking states.
      if (wasAuthenticatedRef.current) {
        setShowAuthForm(false);
      } else if (redirectError || pendingLinkCredential) {
        setShowAuthForm(true);
      }
      try {
        if (typeof window !== 'undefined') {
          const path = window.location.pathname.toLowerCase();
          if ((DEMO_WALLET && path.includes('/pay')) || path.includes('/community') || path.includes('/spot-jimat')) {
            sessionStorage.setItem('kampuskash_redirect_after_auth', window.location.pathname + window.location.search + window.location.hash);
          }
        }
      } catch {}
    }
    wasAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated, redirectError, pendingLinkCredential]);

  useEffect(() => {
    if (isAuthenticated && loaderDone) {
      const handlePopStateGuard = () => {
        setLoaderDone(true);
      };
      window.addEventListener('popstate', handlePopStateGuard);
      return () => window.removeEventListener('popstate', handlePopStateGuard);
    }
  }, [isAuthenticated, loaderDone]);

  const handleBackToLogin = () => {
    setInResetFlow(false);
    setAuthInitialMode('login');
    setShowAuthForm(true);
    try {
      const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
      const loginUrl = `${basePath}/login`;
      window.history.replaceState(null, document.title, loginUrl);
    } catch {}
  };

  if (inPhonicsRoute) {
    return (
      <PhonicsLevel1View
        onBack={() => {
          setInPhonicsRoute(false);
          try {
            const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
            window.history.pushState(null, document.title, basePath || '/');
          } catch {}
        }}
      />
    );
  }

  if (inResetFlow) {
    const oobCode = (() => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get('oobCode') || searchParams.get('code');
        if (code) return code;
        if (window.location.hash) {
          const match = window.location.hash.match(/[?&#](?:oobCode|code)=([^&#]+)/);
          if (match && match[1]) return decodeURIComponent(match[1]);
        }
      } catch {}
      return '';
    })();

    return (
      <ResetPassword oobCode={oobCode} onBackToLogin={handleBackToLogin} />
    );
  }

  if (!isAuthResolved) {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'var(--bg-app-gradient, var(--bg-app))',
          backgroundColor: 'var(--bg-app)',
          zIndex: 99999
        }}
      />
    );
  }

  if (!isAuthenticated) {
    if (!showAuthForm) {
      return (
        <LandingPage
          onOpenLogin={() => {
            setAuthInitialMode('login');
            setShowAuthForm(true);
          }}
          onOpenSignup={() => {
            setAuthInitialMode('signup');
            setShowAuthForm(true);
          }}
          onTryDemo={() => {
            loginAsDemo();
          }}
          currentTheme={currentTheme}
          onToggleTheme={() => {
            const next = currentTheme === 'dark' ? 'light' : 'dark';
            setThemeMode(next);
            setCurrentTheme(next);
          }}
        />
      );
    }

    if (!isFirebaseConfigured) {
      return <FirebaseSetupNotice onBack={() => setShowAuthForm(false)} />;
    }

    return (
      <Auth
        initialMode={authInitialMode}
        onBackToLanding={() => setShowAuthForm(false)}
      />
    );
  }

  if (!isFirebaseConfigured && !user?.isDemoUser) {
    return <FirebaseSetupNotice onBack={() => setShowAuthForm(false)} />;
  }

  if (!loaderDone) {
    return (
      <FinanceProvider key={user.id}>
        <DataLoaderReporter onDataReady={() => setIsDataReady(true)} />
        <FullScreenLoader
          isDataReady={isDataReady}
          isDemo={Boolean(user?.isDemoUser)}
          onComplete={() => {
            setLoaderDone(true);
            try {
              const redirect = sessionStorage.getItem('kampuskash_redirect_after_auth');
              if (redirect) {
                sessionStorage.removeItem('kampuskash_redirect_after_auth');
                window.history.replaceState({ appReady: true }, document.title, redirect);
                window.dispatchEvent(new PopStateEvent('popstate'));
              } else {
                const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
                const currentPath = window.location.pathname.toLowerCase();
                if (currentPath.includes('/login') || currentPath.includes('/signup') || currentPath === basePath || currentPath === `${basePath}/`) {
                  window.history.replaceState({ appReady: true }, document.title, basePath || '/');
                }
              }
            } catch {}
          }}
        />
      </FinanceProvider>
    );
  }

  return (
    <FinanceProvider key={user.id}>
      <AppContent />
    </FinanceProvider>
  );
}

function AppRoot() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <OfflineBanner />
        <PWAInstallPrompt />
        <AppAuthenticator />
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default function App() {
  useEffect(() => {
    handleRootResetRedirect();
  }, []);

  return (
    <AuthProvider>
      <AppRoot />
    </AuthProvider>
  );
}
