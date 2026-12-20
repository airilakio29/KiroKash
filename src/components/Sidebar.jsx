import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard,
  ReceiptText,
  Target,
  PiggyBank,
  Settings,
  PlusCircle,
  Plus,
  LogOut,
  X,
  Landmark,
  BarChart3,
  User as UserIcon,
  Users,
  Compass,
  UtensilsCrossed,
  QrCode,
  Download,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import KashLogoIcon from './KashLogoIcon';
import KashAIIcon from './AIChat/KashAIIcon';
import UserAvatar from './UserAvatar';
import { triggerInstallPrompt } from './PWAInstallPrompt';
import { isPWAInstalled } from '../registerServiceWorker';
import { SPOT_FEED_NAME, PAY_SECTION_NAME, CONNECT_SECTION_NAME, MESSAGES_SECTION_NAME, DEMO_WALLET } from '../config/appConstants';
import { useSocialWallet } from '../context/SocialWalletContext';
import { getAuthLabel } from '../utils/authLabels';
import { useAnimatedPresence, lockBodyScroll } from '../hooks/useAnimatedPresence';
import { preloadTab } from '../utils/viewPreloader';

const t = (key) => getAuthLabel(key);

// Mobile drawer hides routes already directly accessible on the bottom bar / floating AI button
const MOBILE_DRAWER_ITEM_IDS = [
  'accounts',
  'transactions',
  'budgets',
  'savings',
  'reports',
  'connect',
  'settings'
];

export default function Sidebar({
  activeTab,
  setActiveTab,
  onOpenAddTransaction,
  onOpenProfileModal,
  onOpenReceiptScanner,
  isMobileOpen,
  setIsMobileOpen,
  hideMobileBottomNav = false,
  isCollapsed = false,
  onToggleCollapse
}) {
  const { user, logout } = useAuth();
  const { incomingFriendRequests = [], totalUnreadMessages = 0 } = useSocialWallet() || {};
  const { shouldRender: renderMobileBackdrop, state: mobileBackdropState } = useAnimatedPresence(isMobileOpen, 220);
  const [isMobileViewport, setIsMobileViewport] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 900px)').matches;
  });
  const [hasVisitedPay, setHasVisitedPay] = useState(() => {
    try {
      return localStorage.getItem('kampuskash_visited_pay_tab') === 'true';
    } catch {
      return false;
    }
  });

  // Track mobile breakpoint (<= 900px) so desktop keeps all sidebar links while mobile drawer stays uncluttered
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 900px)');
    const handleChange = (e) => setIsMobileViewport(e.matches);
    if (mq.addEventListener) {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Lock body scroll via shared ref-counted lock when mobile drawer is open
  useEffect(() => {
    if (!isMobileOpen) return undefined;
    return lockBodyScroll();
  }, [isMobileOpen]);

  // Close drawer on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isMobileOpen) {
        setIsMobileOpen(false);
      }
    };
    if (isMobileOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, setIsMobileOpen]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ...(DEMO_WALLET
      ? [
          {
            id: 'pay',
            label: PAY_SECTION_NAME,
            icon: QrCode,
            badge: hasVisitedPay ? null : 'New',
            isHighlight: true
          }
        ]
      : []),
    { id: 'ai-chat', label: 'Kash', icon: KashAIIcon, badge: 'AI' },
    {
      id: 'connect',
      label: CONNECT_SECTION_NAME,
      icon: Users,
      badge: incomingFriendRequests.length > 0 ? String(incomingFriendRequests.length) : 'Connect'
    },
    {
      id: 'messages',
      label: MESSAGES_SECTION_NAME,
      icon: MessageSquare,
      badge: totalUnreadMessages > 0 ? String(totalUnreadMessages) : null
    },
    { id: 'community', label: SPOT_FEED_NAME, icon: UtensilsCrossed },
    { id: 'transactions', label: 'Transactions', icon: ReceiptText },
    { id: 'accounts', label: 'Accounts', icon: Landmark },
    { id: 'budgets', label: 'Budgets', icon: Target },
    { id: 'savings', label: 'Savings Goals', icon: PiggyBank },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // Keep full sidebar on desktop; remove redundant bottom-bar / AI FAB routes from the mobile drawer
  const displayedNavItems = isMobileViewport
    ? MOBILE_DRAWER_ITEM_IDS
        .map((id) => navItems.find((item) => item.id === id))
        .filter(Boolean)
    : navItems;

  // Derive a clean display name — never show UID or technical identifiers
  const displayName = (() => {
    const name = user?.username;
    if (!name) return 'Student';
    if (/^[a-f0-9]{20,}$/i.test(name.replace(/[\s-]/g, ''))) return 'Student';
    return name;
  })();

  return (
    <>
      {/* Mobile Backdrop Overlay (smooth open & close fade) */}
      {renderMobileBackdrop && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="sidebar-mobile-overlay"
          data-state={mobileBackdropState}
          aria-label="Close sidebar overlay"
        />
      )}

      <aside className={`sidebar ${isMobileOpen ? 'mobile-open' : ''} ${!isMobileViewport && isCollapsed ? 'sidebar--collapsed' : ''}`}>
        <div className="sidebar-content-top">
          {/* Brand Logo & Header (Unified Mascot + Solid White KampusKash Wordmark) */}
          <div className="sidebar-brand-wrapper">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: !isMobileViewport && isCollapsed ? 'center' : 'space-between', width: '100%' }}>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('dashboard');
                  if (isMobileOpen) setIsMobileOpen(false);
                }}
                className="sidebar-logo-btn"
                aria-label="KampusKash - Go to Dashboard"
                title="KampusKash — Dashboard"
              >
                <KashLogoIcon size={!isMobileViewport && isCollapsed ? 30 : 28} glow={true} decorative={true} />
                {(!isCollapsed || isMobileViewport) && (
                  <span className="sidebar-brand-text">KampusKash</span>
                )}
              </button>

              <button
                onClick={() => setIsMobileOpen(false)}
                className="mobile-close-btn"
                aria-label="Close navigation drawer"
                title="Close menu"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Quick Add Button (shrinks to sleek centered violet + icon when collapsed on desktop) */}
          <button
            data-tour="add-transaction"
            onClick={() => {
              onOpenAddTransaction();
              if (isMobileOpen) setIsMobileOpen(false);
            }}
            className="btn sidebar-add-btn"
            title="Add Transaction"
            aria-label="Add Transaction"
          >
            {!isMobileViewport && isCollapsed ? (
              <Plus size={20} strokeWidth={2.4} />
            ) : (
              <>
                <PlusCircle size={18} />
                <span className="sidebar-label">+ Add Transaction</span>
              </>
            )}
          </button>

          {/* Navigation Links with Accessible Touch Targets (min 44px) */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', marginBottom: '1rem' }}>
            {displayedNavItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const desktopCollapsed = !isMobileViewport && isCollapsed;
              return (
                <button
                  key={item.id}
                  data-tour={`nav-${item.id}`}
                  onPointerEnter={() => preloadTab(item.id)}
                  onTouchStart={() => preloadTab(item.id)}
                  onClick={() => {
                    if (item.id === 'pay' && !hasVisitedPay) {
                      try {
                        localStorage.setItem('kampuskash_visited_pay_tab', 'true');
                      } catch {}
                      setHasVisitedPay(true);
                    }
                    setActiveTab(item.id);
                    if (isMobileOpen) setIsMobileOpen(false);
                  }}
                  className={`sidebar-nav-item ${isActive ? 'active' : ''} ${item.isHighlight && !isActive ? 'highlight-nav' : ''}`}
                  aria-label={item.label}
                  title={desktopCollapsed ? item.label : undefined}
                >
                  <span className="sidebar-nav-icon-slot">
                    {item.id === 'ai-chat' ? (
                      <KashAIIcon size={22} glow={isActive} decorative={true} />
                    ) : (
                      <Icon size={20} color={isActive ? 'var(--sidebar-active-text)' : 'var(--sidebar-text-muted)'} />
                    )}
                    {desktopCollapsed && item.badge && (
                      <span
                        className={`sidebar-collapsed-dot ${/^\d+$/.test(String(item.badge)) ? 'sidebar-collapsed-count' : ''}`}
                        aria-hidden="true"
                      >
                        {/^\d+$/.test(String(item.badge)) ? (Number(item.badge) > 9 ? '9+' : item.badge) : ''}
                      </span>
                    )}
                  </span>
                  {!desktopCollapsed && <span className="sidebar-label">{item.label}</span>}
                  {!desktopCollapsed && item.badge && (
                    <span
                      className="sidebar-nav-badge"
                      style={{
                        marginLeft: 'auto',
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.45rem',
                        borderRadius: '6px',
                        background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-badge) 100%)',
                        color: 'var(--text-on-primary)',
                        letterSpacing: '0.05em',
                        flexShrink: 0
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                  {desktopCollapsed && (
                    <span className="sidebar-tooltip" role="tooltip">
                      {item.label}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer User Profile, Collapse Toggle & Logout */}
        <div className="sidebar-content-footer" style={{
          paddingTop: '0.9rem',
          borderTop: '1px solid rgba(var(--sidebar-overlay-rgb), 0.1)',
          marginTop: 'auto',
          flexShrink: 0
        }}>
          <div
            data-tour="sidebar-profile-card"
            onClick={() => {
              if (onOpenProfileModal) {
                onOpenProfileModal();
                if (isMobileOpen) setIsMobileOpen(false);
              }
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                if (onOpenProfileModal) onOpenProfileModal();
                if (isMobileOpen) setIsMobileOpen(false);
              }
            }}
            title={!isMobileViewport && isCollapsed ? `${displayName} — Edit Profile` : 'Edit Profile & Avatar'}
            aria-label="Edit Profile & Avatar"
            className="sidebar-profile-card"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: !isMobileViewport && isCollapsed ? 'center' : 'space-between',
              padding: !isMobileViewport && isCollapsed ? '0.4rem' : '0.65rem',
              background: !isMobileViewport && isCollapsed ? 'transparent' : 'rgba(var(--sidebar-overlay-rgb), 0.08)',
              borderRadius: 'var(--radius-md)',
              cursor: onOpenProfileModal ? 'pointer' : 'default',
              transition: 'background-color 150ms ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: !isMobileViewport && isCollapsed ? 'center' : 'flex-start', gap: '0.65rem', minWidth: 0, flex: 1 }}>
              <UserAvatar avatar={user?.avatar} name={displayName} size={!isMobileViewport && isCollapsed ? 32 : 34} />
              {(!isCollapsed || isMobileViewport) && (
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--sidebar-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {displayName}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--sidebar-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.bio || user?.university || 'Student'}
                  </div>
                </div>
              )}
            </div>
            {onOpenProfileModal && (!isCollapsed || isMobileViewport) && (
              <span style={{ color: 'var(--sidebar-text-muted)', display: 'flex', alignItems: 'center', marginLeft: '0.35rem' }}>
                <UserIcon size={14} />
              </span>
            )}
          </div>

          {!isPWAInstalled() && (!isCollapsed || isMobileViewport) && (
            <button
              data-tour="install-app-btn"
              onClick={() => {
                triggerInstallPrompt();
                if (isMobileOpen) setIsMobileOpen(false);
              }}
              title="Install KampusKash Mobile Application"
              aria-label="Install KampusKash Mobile Application"
              className="sidebar-install-btn"
            >
              <Download size={15} />
              <span className="sidebar-label">Install App</span>
            </button>
          )}

          {/* Desktop-only Collapse / Expand Sidebar Toggle */}
          {typeof onToggleCollapse === 'function' && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="sidebar-collapse-toggle"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              {!isCollapsed && <span className="sidebar-label">Collapse</span>}
            </button>
          )}

          <button
            onClick={logout}
            title="Log Out"
            aria-label="Log Out"
            className="sidebar-logout-btn"
          >
            <LogOut size={15} />
            {(!isCollapsed || isMobileViewport) && <span className="sidebar-label">Log Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation with CIMB OCTO-Style Raised Center Scan QR Button */}
      {!hideMobileBottomNav && (
      <nav className="mobile-bottom-nav" data-tour="mobile-bottom-nav" aria-label="Mobile Primary Navigation">
        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <span className="mobile-nav-indicator" />
          <span className="mobile-bottom-nav-icon" aria-hidden="true">
            <LayoutDashboard size={20} strokeWidth={2.1} />
          </span>
          <span className="mobile-bottom-nav-label">Home</span>
        </button>

        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === 'explore' ? 'active' : ''}`}
          onPointerEnter={() => preloadTab('explore')}
          onTouchStart={() => preloadTab('explore')}
          onClick={() => setActiveTab('explore')}
          aria-label="Explore"
        >
          <span className="mobile-nav-indicator" />
          <span className="mobile-bottom-nav-icon" aria-hidden="true">
            <Compass size={20} strokeWidth={2.1} />
          </span>
          <span className="mobile-bottom-nav-label">Explore</span>
        </button>

        <div className="mobile-bottom-qr-slot">
          {/* Smooth arched notch collar above the bar — keeps labels completely clear */}
          <div className="mobile-bottom-qr-cutout" aria-hidden="true" />
          <button
            type="button"
            data-tour="mobile-scan-pay-btn"
            className="mobile-bottom-qr-btn"
            onClick={() => {
              if (typeof onOpenReceiptScanner === 'function') {
                onOpenReceiptScanner();
              }
            }}
            title={t('scanReceiptBtnLabel') || 'Scan Receipt'}
            aria-label={t('scanReceiptBtnLabel') || 'Scan Receipt'}
          >
            <span className="mobile-bottom-qr-circle">
              {/* Sleek Receipt-in-Camera-Frame Scanner Icon */}
              <svg
                className="mobile-bottom-qr-icon"
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8" />
                <path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8" />
                <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16" />
                <path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
                <path d="M8.5 7.5h7v9l-1.75-1.15L12 16.5l-1.75-1.15L8.5 16.5v-9z" strokeWidth="1.8" />
                <path d="M10.5 10.5h3" strokeWidth="1.7" />
                <path d="M10.5 13h2" strokeWidth="1.7" />
              </svg>
            </span>
            <span className="mobile-bottom-qr-label">{t('scanReceiptBtnLabel') || 'Scan Receipt'}</span>
          </button>
        </div>

        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === 'community' ? 'active' : ''}`}
          onClick={() => setActiveTab('community')}
        >
          <span className="mobile-nav-indicator" />
          <span className="mobile-bottom-nav-icon" aria-hidden="true">
            <UtensilsCrossed size={20} strokeWidth={2.1} />
          </span>
          <span className="mobile-bottom-nav-label">{SPOT_FEED_NAME}</span>
        </button>

        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === 'messages' ? 'active' : ''}`}
          onClick={() => setActiveTab('messages')}
          aria-label={totalUnreadMessages > 0 ? `${MESSAGES_SECTION_NAME} (${totalUnreadMessages} unread)` : MESSAGES_SECTION_NAME}
        >
          <span className="mobile-nav-indicator" />
          <span className="mobile-bottom-nav-icon" aria-hidden="true">
            <MessageSquare size={20} strokeWidth={2.1} />
            {totalUnreadMessages > 0 && (
              <span className="mobile-bottom-nav-badge">
                {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
              </span>
            )}
          </span>
          <span className="mobile-bottom-nav-label">{MESSAGES_SECTION_NAME}</span>
        </button>
      </nav>
      )}

      <style>{`
        .sidebar {
          width: 240px;
          min-width: 240px;
          background: var(--bg-sidebar);
          color: var(--sidebar-text);
          border-right: 1px solid rgba(255, 255, 255, 0.06);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 1.25rem 1rem;
          flex-shrink: 0;
          z-index: 100;
          transition: width 250ms cubic-bezier(0.22, 1, 0.36, 1), min-width 250ms cubic-bezier(0.22, 1, 0.36, 1), padding 250ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
          position: fixed;
          top: 0;
          left: 0;
          height: 100vh;
          height: 100dvh;
          max-height: 100vh;
          max-height: 100dvh;
          box-sizing: border-box;
          overflow-y: auto;
          overflow-x: hidden;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: thin;
          scrollbar-color: rgba(var(--sidebar-overlay-rgb), 0.2) transparent;
        }

        @media (min-width: 901px) {
          .sidebar.sidebar--collapsed {
            width: 72px;
            min-width: 72px;
            padding: 1.1rem 0.65rem;
            overflow-x: visible;
          }

          .sidebar.sidebar--collapsed .sidebar-brand-wrapper {
            align-items: center;
            padding-bottom: 1rem;
          }

          .sidebar.sidebar--collapsed .sidebar-add-btn {
            width: 44px;
            height: 44px;
            min-height: 44px;
            padding: 0;
            margin: 0 auto 1rem;
            border-radius: 14px;
          }

          .sidebar.sidebar--collapsed .sidebar-nav-item {
            justify-content: center;
            padding: 0.65rem 0;
            gap: 0;
          }

          .sidebar.sidebar--collapsed .sidebar-logout-btn,
          .sidebar.sidebar--collapsed .sidebar-collapse-toggle {
            padding: 0.6rem 0;
            justify-content: center;
          }
        }

        .sidebar-label {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: opacity 160ms ease;
        }

        .sidebar-nav-icon-slot {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .sidebar-collapsed-dot {
          position: absolute;
          top: -3px;
          right: -5px;
          width: 7px;
          height: 7px;
          border-radius: 999px;
          background: var(--primary, #7C3AED);
          border: 1.5px solid var(--bg-sidebar, #09090B);
        }

        .sidebar-collapsed-dot.sidebar-collapsed-count {
          width: auto;
          min-width: 16px;
          height: 16px;
          padding: 0 4px;
          top: -6px;
          right: -9px;
          font-size: 0.58rem;
          font-weight: 800;
          color: #FFFFFF;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          line-height: 1;
        }

        .sidebar-tooltip {
          position: absolute;
          left: calc(100% + 12px);
          top: 50%;
          transform: translateY(-50%) translateX(-4px);
          background: #18181B;
          color: #FAFAFA;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 8px;
          padding: 0.35rem 0.65rem;
          font-size: 0.78rem;
          font-weight: 600;
          white-space: nowrap;
          pointer-events: none;
          opacity: 0;
          z-index: 300;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
          transition: opacity 150ms ease, transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
        }

        .sidebar.sidebar--collapsed .sidebar-nav-item:hover .sidebar-tooltip,
        .sidebar.sidebar--collapsed .sidebar-nav-item:focus-visible .sidebar-tooltip {
          opacity: 1;
          transform: translateY(-50%) translateX(0);
        }

        .sidebar-collapse-toggle {
          width: 100%;
          min-height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          margin-top: 0.6rem;
          padding: 0.5rem 0.75rem;
          background: rgba(var(--sidebar-overlay-rgb), 0.05);
          color: var(--sidebar-text-muted);
          border: 1px solid rgba(var(--sidebar-overlay-rgb), 0.09);
          border-radius: var(--radius-sm);
          font-size: 0.8rem;
          font-weight: 600;
          font-family: var(--font-sans);
          cursor: pointer;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease, color 150ms ease;
        }

        .sidebar-collapse-toggle:hover {
          background: rgba(var(--sidebar-overlay-rgb), 0.11);
          color: var(--sidebar-text);
        }

        @media (max-width: 900px) {
          .sidebar-collapse-toggle,
          .sidebar-tooltip {
            display: none !important;
          }
        }

        .sidebar::-webkit-scrollbar {
          width: 5px;
        }

        .sidebar::-webkit-scrollbar-track {
          background: transparent;
        }

        .sidebar::-webkit-scrollbar-thumb {
          background: rgba(var(--sidebar-overlay-rgb), 0.2);
          border-radius: 4px;
        }

        .sidebar::-webkit-scrollbar-thumb:hover {
          background: rgba(var(--sidebar-overlay-rgb), 0.35);
        }

        .sidebar-content-top {
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
        }

        .sidebar-content-footer {
          padding-top: 1.25rem;
          border-top: 1px solid rgba(var(--sidebar-overlay-rgb), 0.12);
          margin-top: auto;
          flex-shrink: 0;
        }

        .sidebar-brand-wrapper {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          padding-top: 0.25rem;
          padding-bottom: 1.25rem;
          margin-bottom: 0.25rem;
        }

        .sidebar-logo-btn {
          background: transparent;
          border: none;
          padding: 0.15rem 0;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 0.6rem;
          text-align: left;
          border-radius: 8px;
          transition: transform 0.2s ease, opacity 0.2s ease;
        }

        .sidebar-brand-text {
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 1.12rem;
          font-weight: 700;
          letter-spacing: -0.025em;
          color: #FFFFFF;
          line-height: 1;
          white-space: nowrap;
        }

        [data-theme="light"] .sidebar-brand-text,
        [data-theme="paper"] .sidebar-brand-text,
        [data-theme="pastel"] .sidebar-brand-text {
          color: var(--sidebar-text, var(--text-main));
        }

        .sidebar-logo-btn:hover {
          transform: scale(1.02);
          opacity: 0.95;
        }

        .sidebar-logo-btn:focus-visible {
          outline: 2px solid var(--primary);
          outline-offset: 4px;
        }

        .sidebar-logo-img {
          width: 160px;
          max-width: 175px;
          height: auto;
          max-height: 65px;
          object-fit: contain;
          display: block;
        }

        .sidebar-tagline {
          font-size: 0.74rem;
          color: var(--sidebar-text-muted);
          font-weight: 500;
          margin-top: 0.5rem;
          letter-spacing: 0.01em;
          display: block;
        }

        .sidebar-add-btn {
          width: 100%;
          min-height: 44px;
          background: linear-gradient(135deg, var(--primary), var(--primary-hover));
          color: var(--text-on-primary, #FFFFFF);
          margin-bottom: 1.5rem;
          box-shadow: 0 4px 14px rgba(var(--shadow-rgb), 0.25);
          font-weight: 600;
        }

        .sidebar-nav-item.highlight-nav {
          border: 1px solid color-mix(in srgb, var(--primary) 35%, transparent);
          background: color-mix(in srgb, var(--primary) 8%, transparent);
          color: var(--text-main);
        }

        .mobile-bottom-nav {
          display: none;
        }

        .sidebar-nav-item {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          width: 100%;
          min-height: 44px;
          padding: 0.65rem 1rem;
          border-radius: var(--radius-md);
          border: none;
          background: transparent;
          color: var(--sidebar-text-muted);
          font-weight: 500;
          font-size: 0.92rem;
          position: relative;
          cursor: pointer;
          transition: transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1)), background-color 150ms ease, color 150ms ease;
          text-align: left;
        }

        .sidebar-nav-item:hover {
          background: rgba(var(--sidebar-overlay-rgb), 0.08);
          color: var(--sidebar-text);
        }

        .sidebar-nav-item.active {
          background: var(--bg-sidebar-active);
          color: var(--sidebar-active-text);
          font-weight: 600;
        }

        .sidebar-logout-btn {
          width: 100%;
          min-height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          margin-top: 0.75rem;
          padding: 0.6rem;
          background: rgba(244, 63, 94, 0.2);
          color: #FFE4E6;
          border: 1px solid rgba(253, 164, 175, 0.34);
          border-radius: var(--radius-sm);
          font-size: 0.85rem;
          font-weight: 600;
          font-family: var(--font-sans);
          cursor: pointer;
          transition: background var(--transition-fast), border-color var(--transition-fast);
        }

        .sidebar-install-btn {
          width: 100%;
          min-height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          margin-top: 0.75rem;
          padding: 0.6rem;
          background: rgba(var(--sidebar-overlay-rgb), 0.12);
          color: var(--sidebar-text);
          border: 1px solid rgba(var(--sidebar-overlay-rgb), 0.22);
          border-radius: var(--radius-sm);
          font-size: 0.85rem;
          font-weight: 600;
          font-family: var(--font-sans);
          cursor: pointer;
          transition: transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1)), background-color 150ms ease, color 150ms ease, border-color 150ms ease;
        }

        .sidebar-install-btn:hover {
          background: var(--bg-sidebar-active);
          color: var(--sidebar-active-text);
          border-color: rgba(var(--sidebar-overlay-rgb), 0.3);
        }

        .sidebar-logout-btn:hover {
          filter: brightness(0.95);
        }

        .mobile-close-btn {
          display: none;
          background: rgba(var(--sidebar-overlay-rgb), 0.1);
          border: none;
          color: var(--sidebar-text);
          width: 44px;
          height: 44px;
          border-radius: 50%;
          cursor: pointer;
          align-items: center;
          justify-content: center;
          transition: background var(--transition-fast);
        }

        .mobile-close-btn:hover {
          background: rgba(var(--sidebar-overlay-rgb), 0.2);
        }

        .sidebar-mobile-overlay {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100vh;
          height: 100dvh;
          background: var(--scrim, rgba(10, 5, 15, 0.68));
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          z-index: 998;
          opacity: 0;
          transition: opacity 200ms ease-out;
          will-change: opacity;
        }

        .sidebar-mobile-overlay[data-state="open"] {
          opacity: 1;
        }

        .sidebar-mobile-overlay[data-state="closed"] {
          opacity: 0;
          pointer-events: none;
        }

        @media (max-width: 900px) {
          .sidebar {
            position: fixed !important;
            top: 0;
            left: 0;
            height: 100vh;
            height: 100dvh;
            max-height: 100vh;
            max-height: 100dvh;
            width: 280px;
            max-width: 85vw;
            padding-top: max(1.5rem, calc(env(safe-area-inset-top, 0px) + 0.75rem));
            padding-bottom: max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 0.75rem));
            padding-left: max(1.25rem, calc(env(safe-area-inset-left, 0px) + 0.5rem));
            transform: translate3d(-100%, 0, 0);
            box-shadow: none;
            transition: transform 220ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)), box-shadow 220ms ease;
            will-change: transform;
            z-index: 999;
            align-self: auto;
            overflow-y: auto;
            -webkit-overflow-scrolling: touch;
          }

          .sidebar.mobile-open {
            transform: translate3d(0, 0, 0);
            transition: transform 260ms var(--ease-ios, cubic-bezier(0.32, 0.72, 0, 1)), box-shadow 260ms ease;
            box-shadow: 10px 0 32px rgba(0, 0, 0, 0.65);
          }

          .mobile-close-btn {
            display: flex !important;
          }

          .sidebar-logo-img {
            width: 115px;
            max-width: 125px;
          }

          .mobile-bottom-nav {
            display: grid;
            grid-template-columns: repeat(5, minmax(0, 1fr));
            grid-template-rows: var(--mobile-nav-height, 66px);
            align-items: stretch;
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            width: 100%;
            box-sizing: border-box;
            min-height: calc(var(--mobile-nav-height, 66px) + env(safe-area-inset-bottom, 0px));
            padding-bottom: env(safe-area-inset-bottom, 0px);
            padding-left: env(safe-area-inset-left, 0px);
            padding-right: env(safe-area-inset-right, 0px);
            background: var(--bg-sidebar);
            border-top: 1px solid rgba(var(--sidebar-overlay-rgb), 0.16);
            box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.28);
            z-index: 950;
            overflow: visible;
            transform: translate3d(0, 0, 0);
            -webkit-transform: translate3d(0, 0, 0);
            touch-action: manipulation;
          }

          .mobile-bottom-nav-item {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-end;
            gap: 5px;
            width: 100%;
            height: 100%;
            min-width: 44px;
            min-height: 44px;
            min-inline-size: 0;
            background: transparent;
            border: none;
            color: var(--sidebar-text-muted);
            cursor: pointer;
            padding: 10px 2px 8px;
            margin: 0;
            position: relative;
            box-sizing: border-box;
            transition: color 0.15s ease;
            -webkit-tap-highlight-color: transparent;
          }

          .mobile-bottom-nav-item:active .mobile-bottom-nav-icon {
            transform: scale(0.9);
            transition: transform 0.12s ease;
          }

          .mobile-bottom-nav-item.active {
            color: var(--sidebar-active-text, var(--sidebar-text));
          }

          .mobile-bottom-nav-icon {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            flex-shrink: 0;
          }

          .mobile-bottom-nav-badge {
            position: absolute;
            top: -4px;
            right: -8px;
            min-width: 16px;
            height: 16px;
            padding: 0 4px;
            border-radius: 999px;
            background: var(--expense, #EF4444);
            color: var(--text-on-expense, #040207);
            font-size: 0.6rem;
            font-weight: 800;
            line-height: 1;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 1.5px solid var(--bg-sidebar);
            box-sizing: border-box;
            pointer-events: none;
          }

          .mobile-bottom-nav-label,
          .mobile-bottom-qr-label {
            display: block;
            max-width: 100%;
            font-size: 0.68rem;
            line-height: 14px;
            height: 14px;
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            letter-spacing: 0.005em;
            text-align: center;
          }

          .mobile-bottom-nav-item.active .mobile-bottom-nav-label {
            font-weight: 700;
          }

          .mobile-nav-indicator {
            display: none;
            position: absolute;
            top: 0;
            left: 50%;
            transform: translateX(-50%);
            width: 30px;
            height: 3px;
            border-radius: 0 0 4px 4px;
            background: var(--primary-light, var(--sidebar-active-text, var(--sidebar-text)));
          }

          .mobile-bottom-nav-item.active .mobile-nav-indicator {
            display: block;
          }

          .mobile-bottom-qr-slot {
            display: flex;
            align-items: stretch;
            justify-content: center;
            position: relative;
            width: 100%;
            height: 100%;
            min-width: 0;
            overflow: visible;
          }

          /* Concentric upper arch crest that blends into the bottom bar without cutting through labels */
          .mobile-bottom-qr-cutout {
            position: absolute;
            top: -23px;
            left: 50%;
            transform: translateX(-50%);
            width: 64px;
            height: 24px;
            overflow: hidden;
            pointer-events: none;
            z-index: 951;
          }

          .mobile-bottom-qr-cutout::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            width: 64px;
            height: 64px;
            border-radius: 50%;
            background: var(--bg-sidebar);
            border: 1px solid rgba(var(--sidebar-overlay-rgb), 0.16);
            box-sizing: border-box;
          }

          .mobile-bottom-qr-btn {
            position: relative;
            width: 100%;
            height: 100%;
            min-width: 44px;
            min-height: 44px;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: flex-end;
            background: transparent;
            border: none;
            cursor: pointer;
            padding: 0 2px 8px;
            margin: 0;
            z-index: 952;
            overflow: visible;
            box-sizing: border-box;
            -webkit-tap-highlight-color: transparent;
          }

          .mobile-bottom-qr-circle {
            position: absolute;
            top: -17px;
            left: 50%;
            transform: translateX(-50%);
            width: 52px;
            height: 52px;
            min-width: 52px;
            min-height: 52px;
            border-radius: 50%;
            background: linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%);
            color: var(--text-on-primary, #FFFFFF);
            display: flex;
            align-items: center;
            justify-content: center;
            border: 2.5px solid var(--bg-sidebar);
            box-shadow: 0 0 0 1px rgba(var(--sidebar-overlay-rgb), 0.26), 0 6px 18px rgba(var(--shadow-rgb), 0.36);
            transition: transform 0.16s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.16s ease;
          }

          .mobile-bottom-qr-btn.active .mobile-bottom-qr-circle {
            box-shadow: 0 0 0 2px var(--primary-light, #FFFFFF), 0 8px 22px rgba(var(--shadow-rgb), 0.45);
          }

          .mobile-bottom-qr-btn:active .mobile-bottom-qr-circle {
            transform: translateX(-50%) scale(0.92);
            box-shadow: 0 0 0 1px rgba(var(--sidebar-overlay-rgb), 0.2), 0 3px 10px rgba(var(--shadow-rgb), 0.28);
          }

          .mobile-bottom-qr-label {
            font-weight: 700;
            color: var(--sidebar-text);
          }

          .mobile-bottom-qr-btn.active .mobile-bottom-qr-label {
            color: var(--sidebar-active-text, var(--sidebar-text));
            font-weight: 800;
          }

          @media (max-width: 365px) {
            .mobile-bottom-nav-item {
              padding: 10px 1px 8px;
              gap: 5px;
            }

            .mobile-bottom-nav-icon svg {
              width: 18px;
              height: 18px;
            }

            .mobile-bottom-nav-label,
            .mobile-bottom-qr-label {
              font-size: 0.61rem;
              letter-spacing: -0.015em;
            }

            .mobile-bottom-qr-cutout {
              top: -19px;
              width: 56px;
              height: 20px;
            }

            .mobile-bottom-qr-cutout::before {
              width: 56px;
              height: 56px;
            }

            .mobile-bottom-qr-circle {
              top: -14px;
              width: 46px;
              height: 46px;
              min-width: 46px;
              min-height: 46px;
            }

            .mobile-bottom-qr-icon {
              width: 21px;
              height: 21px;
            }
          }
        }
      `}</style>
    </>
  );
}
