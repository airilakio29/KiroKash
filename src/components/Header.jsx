import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Menu, ShieldCheck, FileText, LogOut, ChevronDown, User, Settings, Sparkles, Globe, Palette } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { DEFAULT_PRESET_ID, PRESET_THEMES, readSavedThemeConfig, saveTheme } from '../utils/themeEngine';
import UserAvatar from './UserAvatar';
import KashLogoIcon from './KashLogoIcon';
import NotificationBell from './social/NotificationBell';
import { useAnimatedPresence } from '../hooks/useAnimatedPresence';

export default function Header({ onOpenMobileMenu, onOpenProfileModal, onNavigateTab, tourOpenProfileMenu = false }) {
  const { user, logout } = useAuth();
  const { exportToPDF } = useFinance();
  const {
    publicProfile,
    setSelectedPublicProfileId,
    pitchModeLoaded,
    switchPitchDemoAccount
  } = useSocialWallet();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isDesktopMenuOpen, setIsDesktopMenuOpen] = useState(false);
  const [isThemeSectionOpen, setIsThemeSectionOpen] = useState(false);
  const [isMobileHeaderViewport, setIsMobileHeaderViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 960 : false
  );
  const effectiveProfileOpen = isProfileOpen || (tourOpenProfileMenu && isMobileHeaderViewport);
  const effectiveDesktopMenuOpen = isDesktopMenuOpen || (tourOpenProfileMenu && !isMobileHeaderViewport);
  const { shouldRender: renderProfileDropdown, state: profileDropdownState } = useAnimatedPresence(effectiveProfileOpen, 200);
  const { shouldRender: renderDesktopDropdown, state: desktopDropdownState } = useAnimatedPresence(effectiveDesktopMenuOpen, 180);
  const [currentThemeId, setCurrentThemeId] = useState(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme-preset') || readSavedThemeConfig()?.presetId || DEFAULT_PRESET_ID;
    }
    return DEFAULT_PRESET_ID;
  });

  const dropdownRef = useRef(null);
  const desktopDropdownRef = useRef(null);

  useEffect(() => {
    const handleThemeChange = (e) => {
      if (e.detail?.presetId) {
        setCurrentThemeId(e.detail.presetId);
      }
    };
    window.addEventListener('themeChanged', handleThemeChange);
    return () => window.removeEventListener('themeChanged', handleThemeChange);
  }, []);

  const handleSelectTheme = (presetId) => {
    saveTheme({ presetId, customColors: null });
    setCurrentThemeId(presetId);
    setIsThemeSectionOpen(false);
  };

  const currentTheme = PRESET_THEMES.find(t => t.id === currentThemeId)
    || PRESET_THEMES.find(t => t.id === DEFAULT_PRESET_ID)
    || PRESET_THEMES[0];

  // Derive a clean display name — never show UID or technical identifiers
  const displayName = (() => {
    const name = publicProfile?.displayName || user?.username;
    if (!name) return 'Student';
    if (/^[a-f0-9]{20,}$/i.test(name.replace(/[\s-]/g, ''))) return 'Student';
    return name;
  })();

  const handleStr = publicProfile?.handle || user?.handle;

  // Track header desktop/mobile breakpoint so tourOpenProfileMenu opens the active menu
  useEffect(() => {
    const syncViewport = () => {
      setIsMobileHeaderViewport(window.innerWidth <= 960);
    };
    window.addEventListener('resize', syncViewport, { passive: true });
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  // Handle click outside to close dropdowns
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (tourOpenProfileMenu && event.target?.closest?.('[data-tour-ui="true"]')) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
      if (desktopDropdownRef.current && !desktopDropdownRef.current.contains(event.target)) {
        setIsDesktopMenuOpen(false);
        setIsThemeSectionOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsProfileOpen(false);
        setIsDesktopMenuOpen(false);
        setIsThemeSectionOpen(false);
      }
    };

    if (effectiveProfileOpen || effectiveDesktopMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [effectiveProfileOpen, effectiveDesktopMenuOpen, tourOpenProfileMenu]);

  const handleExportPDF = () => {
    setIsProfileOpen(false);
    setIsDesktopMenuOpen(false);
    exportToPDF(user);
  };

  const handleLogout = () => {
    setIsProfileOpen(false);
    setIsDesktopMenuOpen(false);
    logout();
  };

  return (
    <header className="app-header">
      {/* Left: Mobile-Only KampusKash Brand Header (hidden on desktop where sidebar shows brand) */}
      <div className="header-left-group" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0, flexShrink: 0 }}>
        <button
          onClick={onOpenMobileMenu}
          className="btn btn-secondary btn-icon header-mobile-menu"
          aria-label="Open navigation menu"
          title="Open menu"
        >
          <Menu size={20} />
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab && onNavigateTab('dashboard')}
          className="header-brand-btn lg:hidden"
          data-tour="header-greeting"
          aria-label="KampusKash — Go to Dashboard"
          title="Go to Dashboard"
        >
          <KashLogoIcon size={26} glow={true} decorative={true} />
          <span className="header-brand-text">KampusKash</span>
        </button>
      </div>

      {/* Right Desktop: Minimal Top-Right Essentials (Notifications + Profile Dropdown) */}
      <div className="header-desktop-actions">
        {/* Pitch Mode Live Account Switcher Pill */}
        {(pitchModeLoaded || user?.isPitchDemo) && (
          <div className="header-pitch-switcher" title="Pitch Mode Quick Account Switcher">
            <Sparkles size={13} />
            <button
              type="button"
              className={`header-pitch-btn ${user?.id === 'demo_user_aiman' ? 'active' : ''}`}
              onClick={() => switchPitchDemoAccount('demo_user_aiman')}
            >
              @aiman_utp
            </button>
            <button
              type="button"
              className={`header-pitch-btn ${user?.id === 'demo_user_sarah' ? 'active' : ''}`}
              onClick={() => switchPitchDemoAccount('demo_user_sarah')}
            >
              @sarah_um
            </button>
          </div>
        )}

        {/* Notifications Bell */}
        <NotificationBell onNavigateTab={onNavigateTab} />

        {/* Desktop Profile Avatar Dropdown (Theme Switcher, Public Profile, Export PDF, Settings, Log Out) */}
        <div style={{ position: 'relative' }} ref={desktopDropdownRef}>
          <button
            type="button"
            data-tour="profile-btn"
            onClick={() => setIsDesktopMenuOpen(prev => !prev)}
            className="desktop-profile-trigger"
            aria-expanded={effectiveDesktopMenuOpen}
            aria-label="Account menu"
            title={`${displayName} — Account & Preferences`}
          >
            <UserAvatar avatar={publicProfile?.avatarId || user?.avatar} name={displayName} size={28} showBorder={false} />
            <ChevronDown
              size={14}
              style={{
                color: 'var(--text-muted)',
                transition: 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
                transform: effectiveDesktopMenuOpen ? 'rotate(180deg)' : 'none'
              }}
            />
          </button>

          {renderDesktopDropdown && (
            <div className="desktop-profile-dropdown kk-dropdown-panel" data-state={desktopDropdownState}>
              {/* Identity Summary */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.7rem',
                padding: '0.8rem 0.9rem',
                borderBottom: '1px solid var(--border-light)'
              }}>
                <UserAvatar avatar={publicProfile?.avatarId || user?.avatar} name={displayName} size={36} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {displayName}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {handleStr ? `@${handleStr}` : (user?.university || 'Student')}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div style={{ padding: '0.4rem' }}>
                {onOpenProfileModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopMenuOpen(false);
                      onOpenProfileModal();
                    }}
                    className="dropdown-action-btn"
                  >
                    <User size={15} color="var(--primary-light, var(--primary))" />
                    <span>Edit Profile &amp; Avatar</span>
                  </button>
                )}

                {user?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopMenuOpen(false);
                      setSelectedPublicProfileId(user.id);
                    }}
                    className="dropdown-action-btn"
                  >
                    <Globe size={15} color="var(--primary-light, var(--primary))" />
                    <span>Public Profile</span>
                  </button>
                )}

                <button
                  type="button"
                  data-tour="export-pdf-btn"
                  onClick={handleExportPDF}
                  className="dropdown-action-btn"
                >
                  <FileText size={15} color="var(--primary-light, var(--primary))" />
                  <span>Export PDF Report</span>
                </button>

                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDesktopMenuOpen(false);
                      onNavigateTab('settings');
                    }}
                    className="dropdown-action-btn"
                  >
                    <Settings size={15} color="var(--primary-light, var(--primary))" />
                    <span>Settings</span>
                  </button>
                )}

                {/* Collapsible Theme Switcher inside Profile Dropdown */}
                <button
                  type="button"
                  onClick={() => setIsThemeSectionOpen(prev => !prev)}
                  className="dropdown-action-btn"
                  aria-expanded={isThemeSectionOpen}
                >
                  <Palette size={15} color="var(--primary-light, var(--primary))" />
                  <span style={{ flex: 1 }}>Theme</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    {currentTheme?.name || 'Onyx'}
                  </span>
                  <ChevronDown
                    size={13}
                    style={{
                      color: 'var(--text-muted)',
                      transform: isThemeSectionOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 150ms ease'
                    }}
                  />
                </button>

                {isThemeSectionOpen && (
                  <div style={{
                    padding: '0.25rem 0.35rem 0.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.15rem',
                    background: 'rgba(255, 255, 255, 0.03)',
                    borderRadius: 'var(--radius-sm)',
                    margin: '0.15rem 0.25rem 0.25rem'
                  }}>
                    {PRESET_THEMES.map(t => {
                      const isSelected = currentThemeId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTheme(t.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '0.38rem 0.55rem',
                            border: 'none',
                            borderRadius: '6px',
                            background: isSelected ? 'color-mix(in srgb, var(--primary) 18%, transparent)' : 'transparent',
                            color: isSelected ? 'var(--accent-fg)' : 'var(--text-main)',
                            fontSize: '0.78rem',
                            fontWeight: isSelected ? 700 : 500,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <span>{t.name}</span>
                          <span
                            style={{
                              width: '10px',
                              height: '10px',
                              borderRadius: '50%',
                              background: t.tokens['--primary'],
                              boxShadow: isSelected ? `0 0 6px ${t.tokens['--primary']}` : 'none',
                              border: '1px solid var(--border-light)'
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                <div
                  style={{
                    height: '1px',
                    background: 'var(--border-light)',
                    margin: '0.3rem 0.45rem'
                  }}
                  role="separator"
                />

                <button
                  type="button"
                  onClick={handleLogout}
                  className="dropdown-action-btn dropdown-action-danger"
                >
                  <LogOut size={15} />
                  <span>Log Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Mobile: Notifications + Avatar / Profile Dropdown Trigger */}
      <div className="header-mobile-actions" ref={dropdownRef}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <NotificationBell onNavigateTab={onNavigateTab} />
          <button
            data-tour="profile-btn"
            onClick={() => setIsProfileOpen(prev => !prev)}
            className="mobile-profile-trigger"
            aria-expanded={effectiveProfileOpen}
            aria-label="User profile and quick actions menu"
          >
            <UserAvatar avatar={publicProfile?.avatarId || user?.avatar} name={displayName} size={28} showBorder={false} />
            <ChevronDown
              size={14}
              style={{
                transition: 'transform var(--transition-fast)',
                transform: effectiveProfileOpen ? 'rotate(180deg)' : 'none'
              }}
            />
          </button>
        </div>

        {/* Mobile Dropdown Menu (smooth open & close) */}
        {renderProfileDropdown && (
          <div className="mobile-profile-dropdown kk-dropdown-panel" data-state={profileDropdownState}>
            {/* User Details */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.85rem 1rem',
              borderBottom: '1px solid var(--border-light)'
            }}>
              <UserAvatar avatar={publicProfile?.avatarId || user?.avatar} name={displayName} size={40} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {displayName} {handleStr ? `(@${handleStr})` : ''}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {publicProfile?.bio || user?.bio || user?.university || 'Student'}
                </div>
              </div>
              <span className="badge badge-income" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }}>
                <ShieldCheck size={11} /> Active
              </span>
            </div>

            {/* Pitch Mode Account Switcher inside Mobile Dropdown */}
            {(pitchModeLoaded || user?.isPitchDemo) && (
              <div style={{
                padding: '0.6rem 0.85rem',
                borderBottom: '1px solid var(--border-light)',
                display: 'flex',
                gap: '0.4rem'
              }}>
                <button
                  type="button"
                  className={`header-pitch-btn ${user?.id === 'demo_user_aiman' ? 'active' : ''}`}
                  onClick={() => {
                    switchPitchDemoAccount('demo_user_aiman');
                    setIsProfileOpen(false);
                  }}
                >
                  @aiman_utp
                </button>
                <button
                  type="button"
                  className={`header-pitch-btn ${user?.id === 'demo_user_sarah' ? 'active' : ''}`}
                  onClick={() => {
                    switchPitchDemoAccount('demo_user_sarah');
                    setIsProfileOpen(false);
                  }}
                >
                  @sarah_um
                </button>
              </div>
            )}

            {/* Compact Actions List */}
            <div style={{ padding: '0.45rem' }}>
              {onOpenProfileModal && (
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    onOpenProfileModal();
                  }}
                  className="dropdown-action-btn"
                  aria-label="Edit Profile & Avatar"
                >
                  <User size={16} color="var(--primary-light, var(--primary))" />
                  <span>Edit Profile &amp; Avatar</span>
                </button>
              )}

              {user?.id && (
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    setSelectedPublicProfileId(user.id);
                  }}
                  className="dropdown-action-btn"
                  aria-label="Public Profile"
                >
                  <Globe size={16} color="var(--primary-light, var(--primary))" />
                  <span>Public Profile</span>
                </button>
              )}

              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    onNavigateTab('settings');
                  }}
                  className="dropdown-action-btn"
                  aria-label="Settings"
                >
                  <Settings size={16} color="var(--primary-light, var(--primary))" />
                  <span>Settings</span>
                </button>
              )}

              <button
                type="button"
                data-tour="export-pdf-btn"
                onClick={handleExportPDF}
                className="dropdown-action-btn"
                aria-label="Export PDF"
              >
                <FileText size={16} color="var(--primary-light, var(--primary))" />
                <span>Export PDF Report</span>
              </button>

              <div
                style={{
                  height: '1px',
                  background: 'var(--border-light)',
                  margin: '0.35rem 0.5rem'
                }}
                role="separator"
              />

              <button
                type="button"
                onClick={handleLogout}
                className="dropdown-action-btn dropdown-action-danger"
                aria-label="Log Out"
              >
                <LogOut size={16} />
                <span>Log Out</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <style>{`
        .app-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: nowrap;
          gap: 0.75rem;
          min-height: calc(56px + env(safe-area-inset-top, 0px));
          padding: 0 1.5rem;
          padding-top: env(safe-area-inset-top, 0px);
          padding-left: max(1.5rem, env(safe-area-inset-left, 0px));
          padding-right: max(1.5rem, env(safe-area-inset-right, 0px));
          background: color-mix(in srgb, var(--bg-app, #09090B) 92%, transparent);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          position: sticky;
          top: 0;
          z-index: 90;
          width: 100%;
          box-sizing: border-box;
        }

        [data-theme="light"] .app-header {
          border-bottom-color: var(--border-light);
        }

        .header-brand-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.55rem;
          padding: 0.25rem 0.4rem 0.25rem 0.1rem;
          margin: 0;
          background: transparent;
          border: none;
          border-radius: var(--radius-md, 10px);
          cursor: pointer;
          color: var(--text-main, #FFFFFF);
          text-decoration: none;
          transition: transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1)), opacity 150ms ease;
        }

        /* Hide top header brand lockup on desktop where the left sidebar is visible */
        @media (min-width: 901px) {
          .header-left-group,
          .header-brand-btn {
            display: none !important;
          }
        }

        .header-brand-btn:hover {
          opacity: 0.9;
        }

        .header-brand-btn:active {
          transform: scale(0.97);
        }

        .header-brand-btn:focus-visible {
          outline: 2px solid var(--primary);
          outline-offset: 2px;
        }

        .header-brand-text {
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 1.05rem;
          font-weight: 700;
          letter-spacing: -0.025em;
          color: #FFFFFF;
          line-height: 1;
          white-space: nowrap;
        }

        [data-theme="light"] .header-brand-text {
          color: var(--text-main);
        }

        .header-desktop-actions {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          flex-wrap: nowrap;
          gap: 0.4rem;
          margin-left: auto;
          min-width: 0;
          max-width: 100%;
          overflow: visible;
        }

        .header-desktop-actions::-webkit-scrollbar {
          display: none;
        }

        .header-pitch-switcher {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          padding: 0.25rem 0.5rem;
          border-radius: 999px;
          background: var(--bg-card-subtle);
          border: 1px solid var(--border-light);
          color: var(--text-main);
          font-size: 0.74rem;
        }

        .header-pitch-btn {
          border: 1px solid transparent;
          background: transparent;
          color: var(--text-muted);
          font-size: 0.74rem;
          font-weight: 700;
          padding: 0.2rem 0.5rem;
          border-radius: 999px;
          cursor: pointer;
          transition: transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1)), background-color 150ms ease, color 150ms ease;
        }

        .header-pitch-btn.active {
          background: var(--primary);
          color: var(--text-on-primary, #FFFFFF);
        }

        .desktop-profile-trigger {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.2rem 0.5rem 0.2rem 0.25rem;
          border-radius: 999px;
          background: var(--bg-card-subtle);
          border: 1px solid var(--border-light);
          color: var(--text-main);
          cursor: pointer;
          min-height: 36px;
          transition: background-color 150ms ease, transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1));
        }

        .desktop-profile-trigger:hover {
          background: color-mix(in srgb, var(--text-main) 10%, transparent);
        }

        .desktop-profile-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          width: 256px;
          background: var(--surface-solid, var(--bg-card));
          border: 1px solid var(--border-light);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-modal, 0 18px 40px -6px rgba(0, 0, 0, 0.6));
          overflow: hidden;
          z-index: 1000;
        }

        .header-mobile-actions {
          display: none;
          position: relative;
        }

        .header-mobile-menu {
          display: none;
        }

        .mobile-profile-trigger {
          display: flex;
          align-items: center;
          gap: 0.3rem;
          background: var(--bg-card-subtle);
          border: 1px solid var(--border-light);
          padding: 0.22rem 0.5rem 0.22rem 0.28rem;
          border-radius: 999px;
          color: var(--text-main);
          cursor: pointer;
          min-height: 36px;
          transition: background-color 150ms ease, transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1));
        }

        .mobile-profile-trigger:hover,
        .mobile-profile-trigger:focus-visible {
          background: color-mix(in srgb, var(--text-main) 12%, transparent);
        }

        .mobile-profile-avatar {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          background: var(--primary);
          color: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 0.85rem;
          flex-shrink: 0;
        }

        .mobile-profile-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          width: 244px;
          background: var(--surface-solid, var(--bg-card));
          border: 1px solid var(--border-light);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-modal, 0 16px 36px -4px rgba(0, 0, 0, 0.55));
          overflow: hidden;
          z-index: 1000;
        }

        .dropdown-action-btn {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 0.7rem;
          padding: 0.65rem 0.8rem;
          border: none;
          background: transparent;
          color: var(--text-main);
          font-family: var(--font-sans);
          font-size: 0.86rem;
          font-weight: 600;
          border-radius: var(--radius-sm);
          cursor: pointer;
          min-height: 44px;
          transition: background var(--transition-fast);
          text-align: left;
        }

        .dropdown-action-btn:hover {
          background: var(--bg-card-subtle, rgba(255, 255, 255, 0.08));
        }

        .dropdown-action-danger {
          color: var(--expense, #FCA5A5);
        }

        .dropdown-action-danger:hover {
          background: var(--expense-bg, rgba(231, 76, 60, 0.2));
        }

        @media (max-width: 1440px) {
          .header-date-pill {
            display: none !important;
          }
        }

        @media (max-width: 960px) {
          .app-header {
            min-height: calc(56px + env(safe-area-inset-top, 0px));
            padding: 0 1rem;
            padding-top: env(safe-area-inset-top, 0px);
            padding-left: max(1rem, env(safe-area-inset-left, 0px));
            padding-right: max(1rem, env(safe-area-inset-right, 0px));
          }
          .header-mobile-menu {
            display: none !important;
          }
          .header-desktop-actions {
            display: none;
          }
          .desktop-profile-trigger {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.2rem 0.5rem 0.2rem 0.25rem;
          border-radius: 999px;
          background: var(--bg-card-subtle);
          border: 1px solid var(--border-light);
          color: var(--text-main);
          cursor: pointer;
          min-height: 36px;
          transition: background-color 150ms ease, transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1));
        }

        .desktop-profile-trigger:hover {
          background: color-mix(in srgb, var(--text-main) 10%, transparent);
        }

        .desktop-profile-dropdown {
          position: absolute;
          top: calc(100% + 8px);
          right: 0;
          width: 256px;
          background: var(--surface-solid, var(--bg-card));
          border: 1px solid var(--border-light);
          border-radius: var(--radius-lg);
          box-shadow: var(--shadow-modal, 0 18px 40px -6px rgba(0, 0, 0, 0.6));
          overflow: hidden;
          z-index: 1000;
        }

        .header-mobile-actions {
            display: block;
            flex-shrink: 0;
            margin-left: auto;
          }
        }

        @media (max-width: 480px) {
          .app-header {
            min-height: calc(56px + env(safe-area-inset-top, 0px));
            padding: 0 0.85rem;
            padding-top: env(safe-area-inset-top, 0px);
            padding-left: max(0.85rem, env(safe-area-inset-left, 0px));
            padding-right: max(0.85rem, env(safe-area-inset-right, 0px));
            gap: 0.5rem;
          }
          .header-brand-text {
            font-size: 1rem;
          }
          .mobile-profile-trigger {
            padding: 0.2rem 0.45rem 0.2rem 0.25rem;
          }
        }
      `}</style>
    </header>
  );
}
