import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  LayoutDashboard,
  ReceiptText,
  PlusCircle,
  Target,
  PiggyBank,
  Palette,
  Landmark,
  BarChart3,
  Sparkles,
  User,
  FileText,
  BookOpen,
  PieChart as PieIcon,
  Compass,
  Users,
  UtensilsCrossed,
  Smartphone
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useAuth } from '../context/AuthContext';
import { db, doc, setDoc } from '../firebase';
import { TOUR_STEPS } from '../services/tutorialService';
import { isPWAInstalled } from '../registerServiceWorker';
import { preloadTab } from '../utils/viewPreloader';
import KashAIIcon from './AIChat/KashAIIcon';

const ICON_MAP = {
  LayoutDashboard,
  ReceiptText,
  PlusCircle,
  Target,
  PiggyBank,
  Palette,
  Landmark,
  BarChart3,
  Sparkles,
  User,
  FileText,
  BookOpen,
  PieChart: PieIcon,
  Compass,
  Users,
  UtensilsCrossed,
  Smartphone,
  KashAI: KashAIIcon,
  Check
};

const MOBILE_NAV_BREAKPOINT = 900;
const MOBILE_SHEET_BREAKPOINT = 768;
const TARGET_WAIT_TIMEOUT_MS = 1200;
const TARGET_WAIT_LOADING_TIMEOUT_MS = 2800;
const TARGET_POLL_INTERVAL_MS = 60;

function isPageLoadingFallbackVisible() {
  return Boolean(
    document.querySelector('.page-transition-stage [aria-busy="true"], .page-transition-stage .skeleton-shimmer')
  );
}

function isElementVisible(el, isMobileNav) {
  if (!el || !el.isConnected) return false;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    parseFloat(style.opacity) < 0.05
  ) {
    return false;
  }

  const dropdownPanel = el.closest('.kk-dropdown-panel');
  if (dropdownPanel && dropdownPanel.getAttribute('data-state') === 'closed') {
    return false;
  }

  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;

  // Reject elements translated horizontally off-screen (e.g. closed mobile sidebar)
  if (rect.right <= 2 || rect.left >= window.innerWidth - 2) return false;

  // Wait for mobile sidebar slide-in to settle before locking target coordinates
  if (isMobileNav) {
    const sidebar = el.closest('.sidebar');
    if (sidebar) {
      if (!sidebar.classList.contains('mobile-open')) return false;
      const sidebarRect = sidebar.getBoundingClientRect();
      if (sidebarRect.left < -4) return false;
    }
  }

  return true;
}

function findVisibleTargetElement(selectorList, isMobileNav) {
  if (!selectorList) return null;
  const selectors = selectorList.split(',').map((s) => s.trim()).filter(Boolean);
  for (const selector of selectors) {
    let matches = [];
    try {
      matches = document.querySelectorAll(selector);
    } catch {
      continue;
    }
    for (const el of matches) {
      if (isElementVisible(el, isMobileNav)) {
        return el;
      }
    }
  }
  return null;
}

function isFixedOrHeaderTarget(el) {
  let node = el;
  while (node && node !== document.body && node !== document.documentElement) {
    const pos = window.getComputedStyle(node).position;
    if (pos === 'fixed' || pos === 'sticky') {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function scrollTargetIntoSafeZone(el, isMobileSheet, preferredPosition = 'bottom') {
  if (!el) return;

  // Sidebar items scroll inside the sidebar container itself
  if (el.closest('.sidebar')) {
    el.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
    return;
  }

  // Fixed overlays (bottom bar, header, dropdowns) should not trigger page scroll
  if (isFixedOrHeaderTarget(el)) return;

  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight;
  const headerClearance = 74;

  if (isMobileSheet) {
    // Keep normal page elements cleanly below the sticky header and above the bottom sheet
    if (rect.top < headerClearance || rect.top > vh * 0.42 || rect.bottom > vh * 0.62) {
      const targetTop = Math.max(headerClearance, rect.height < vh * 0.35 ? 88 : headerClearance);
      const delta = rect.top - targetTop;
      if (Math.abs(delta) > 8) {
        window.scrollBy({ top: delta, behavior: 'auto' });
      }
    }
  } else {
    const mainWrapper = document.querySelector('.main-wrapper');
    const needsRoomAbove = preferredPosition === 'top' && rect.top < 330;
    const isInView =
      !needsRoomAbove &&
      rect.top >= headerClearance &&
      rect.bottom <= vh - 40 &&
      rect.left >= 0 &&
      rect.right <= window.innerWidth;
    if (!isInView) {
      if (mainWrapper && mainWrapper.contains(el)) {
        const wrapperRect = mainWrapper.getBoundingClientRect();
        const desiredTop = needsRoomAbove
          ? Math.min(Math.max(330, vh * 0.42), vh - rect.height - 80)
          : rect.height > vh * 0.55
            ? headerClearance
            : Math.max(headerClearance, (vh - rect.height) / 2);
        const delta = rect.top - Math.max(wrapperRect.top + 16, desiredTop);
        mainWrapper.scrollBy({ top: delta, behavior: 'auto' });
      } else {
        el.scrollIntoView({ behavior: 'auto', block: rect.height > vh * 0.55 ? 'start' : 'center', inline: 'nearest' });
      }
    }
  }
}

export default function Tutorial({
  onComplete,
  activeTab,
  setActiveTab,
  isTransactionModalOpen,
  onOpenAddTransaction,
  isProfileModalOpen,
  onOpenProfileModal,
  onCloseProfileModal,
  onSetProfileDropdownOpen,
  onSetMobileSidebarOpen
}) {
  const { completeTutorial } = useFinance();
  const { user } = useAuth();
  const userId = user?.id || 'guest';

  const [isMobileNavViewport, setIsMobileNavViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= MOBILE_NAV_BREAKPOINT : false
  );
  const [installedPwa, setInstalledPwa] = useState(() => isPWAInstalled());

  useEffect(() => {
    const handleViewport = () => {
      setIsMobileNavViewport(window.innerWidth <= MOBILE_NAV_BREAKPOINT);
    };
    const handleInstalled = () => setInstalledPwa(true);

    window.addEventListener('resize', handleViewport, { passive: true });
    window.addEventListener('pwa-installed', handleInstalled);
    return () => {
      window.removeEventListener('resize', handleViewport);
      window.removeEventListener('pwa-installed', handleInstalled);
    };
  }, []);

  const visibleSteps = useMemo(
    () =>
      TOUR_STEPS.filter((s) => {
        if (s.mobileOnly && !isMobileNavViewport) return false;
        if (s.requiresNotInstalled && installedPwa) return false;
        return true;
      }),
    [isMobileNavViewport, installedPwa]
  );

  const [currentStepIndex, setCurrentStepIndex] = useState(() => {
    try {
      const userSaved = localStorage.getItem(`kampuskash_tutorial_step_${userId}`);
      const fallback = localStorage.getItem('kampuskash_tutorial_current_step');
      const saved = userSaved !== null ? userSaved : fallback;
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed < TOUR_STEPS.length) {
        return parsed;
      }
    } catch {}
    return 0;
  });

  const safeStepIndex = Math.min(currentStepIndex, Math.max(0, visibleSteps.length - 1));
  const step = visibleSteps[safeStepIndex] || visibleSteps[0];
  const Icon = ICON_MAP[step?.iconName] || LayoutDashboard;
  const isFirstStep = safeStepIndex === 0;
  const isLastStep = safeStepIndex === visibleSteps.length - 1;

  const [located, setLocated] = useState({ stepId: null, rect: null, visible: false });
  const [cardPlacement, setCardPlacement] = useState({
    top: 100,
    left: 100,
    isMobileSheet: false,
    mobileDock: 'bottom',
    placement: 'bottom'
  });

  const targetRect = located.stepId === step?.id ? located.rect : null;
  const isElementVisibleState = located.stepId === step?.id ? located.visible : false;

  const cardRef = useRef(null);
  const navDirectionRef = useRef(1);

  // Ensure dropdowns & drawers always close when Tutorial unmounts
  useEffect(() => {
    return () => {
      if (onSetProfileDropdownOpen) onSetProfileDropdownOpen(false);
      if (onSetMobileSidebarOpen) onSetMobileSidebarOpen(false);
    };
  }, [onSetProfileDropdownOpen, onSetMobileSidebarOpen]);

  // Complete tour handler
  const handleFinish = useCallback(() => {
    try {
      localStorage.removeItem(`kampuskash_tutorial_step_${userId}`);
      localStorage.removeItem('kampuskash_tutorial_current_step');
    } catch {}

    if (userId && db) {
      setDoc(
        doc(db, 'users', userId),
        {
          tutorialCompleted: true,
          onboardingCompleted: true,
          tutorialStep: visibleSteps.length - 1
        },
        { merge: true }
      ).catch(() => {});
    }

    if (onSetProfileDropdownOpen) onSetProfileDropdownOpen(false);
    if (onSetMobileSidebarOpen) onSetMobileSidebarOpen(false);
    if (completeTutorial) completeTutorial();
    if (onCloseProfileModal) onCloseProfileModal();
    if (onComplete) onComplete();
  }, [
    completeTutorial,
    onCloseProfileModal,
    onComplete,
    onSetMobileSidebarOpen,
    onSetProfileDropdownOpen,
    userId,
    visibleSteps.length
  ]);

  // Navigate to step index
  const goToStep = useCallback(
    (index, direction = 1) => {
      if (index < 0 || index >= visibleSteps.length) return;
      navDirectionRef.current = direction;

      try {
        localStorage.setItem(`kampuskash_tutorial_step_${userId}`, String(index));
        localStorage.setItem('kampuskash_tutorial_current_step', String(index));
      } catch {}

      if (userId && db) {
        setDoc(
          doc(db, 'users', userId),
          { tutorialStep: index },
          { merge: true }
        ).catch(() => {});
      }

      setCurrentStepIndex(index);
    },
    [userId, visibleSteps.length]
  );

  const handleNext = useCallback(() => {
    if (isLastStep) {
      handleFinish();
    } else {
      goToStep(safeStepIndex + 1, 1);
    }
  }, [isLastStep, safeStepIndex, goToStep, handleFinish]);

  const handleBack = useCallback(() => {
    if (!isFirstStep) {
      goToStep(safeStepIndex - 1, -1);
    }
  }, [isFirstStep, safeStepIndex, goToStep]);

  // Synchronize app view, profile dropdown, mobile sidebar drawer, and modals with active step
  useEffect(() => {
    if (!step) return;

    if (step.tab && setActiveTab && activeTab !== step.tab) {
      setActiveTab(step.tab);
    }

    // Proactively preload the next 2 steps' lazy view chunks so transitions never time out
    const upcoming1 = visibleSteps[safeStepIndex + 1];
    const upcoming2 = visibleSteps[safeStepIndex + 2];
    if (upcoming1?.tab) preloadTab(upcoming1.tab);
    if (upcoming2?.tab) preloadTab(upcoming2.tab);

    if (onSetProfileDropdownOpen) {
      onSetProfileDropdownOpen(Boolean(step.requiresProfileDropdown));
    }

    if (onSetMobileSidebarOpen) {
      onSetMobileSidebarOpen(Boolean(isMobileNavViewport && step.requiresMobileSidebar));
    }

    if (step.requiresModal && !isTransactionModalOpen && onOpenAddTransaction) {
      onOpenAddTransaction();
    }

    if (step.requiresProfileModal && !isProfileModalOpen && onOpenProfileModal) {
      onOpenProfileModal();
    } else if (!step.requiresProfileModal && isProfileModalOpen && onCloseProfileModal) {
      onCloseProfileModal();
    }
  }, [
    step,
    safeStepIndex,
    visibleSteps,
    activeTab,
    setActiveTab,
    isMobileNavViewport,
    onSetProfileDropdownOpen,
    onSetMobileSidebarOpen,
    isTransactionModalOpen,
    onOpenAddTransaction,
    isProfileModalOpen,
    onOpenProfileModal,
    onCloseProfileModal
  ]);

  // Compute spotlight & card placement from a resolved visible target element
  const measureAndPlace = useCallback(
    (el) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isMobileSheet = vw < MOBILE_SHEET_BREAKPOINT;

      // Intentional centered card only when step explicitly has no targetSelector (finish step)
      if (!step?.targetSelector) {
        setLocated({ stepId: step?.id || null, rect: null, visible: true });
        if (isMobileSheet) {
          setCardPlacement({
            top: 0,
            left: 0,
            isMobileSheet: true,
            mobileDock: 'bottom',
            placement: 'bottom-sheet'
          });
        } else {
          const cardWidth = Math.min(370, vw - 32);
          const cardHeight = cardRef.current ? cardRef.current.offsetHeight || 220 : 220;
          setCardPlacement({
            top: Math.max(24, (vh - cardHeight) / 2),
            left: Math.max(16, (vw - cardWidth) / 2),
            isMobileSheet: false,
            mobileDock: 'bottom',
            placement: 'center',
            cardWidth,
            cardHeight
          });
        }
        return true;
      }

      if (!el || !isElementVisible(el, vw <= MOBILE_NAV_BREAKPOINT)) {
        return false;
      }

      const rawRect = el.getBoundingClientRect();
      const extraTop = step.spotlightOffsetTop || 0;

      // Clamp spotlight safely inside visible viewport bounds so tall grids don't overflow offscreen
      const clampedTop = Math.max(4, rawRect.top - extraTop);
      const clampedLeft = Math.max(4, rawRect.left);
      const clampedRight = Math.min(vw - 4, rawRect.right);
      const clampedBottom = Math.min(vh - 4, rawRect.bottom);
      const rect = {
        top: clampedTop,
        left: clampedLeft,
        right: clampedRight,
        bottom: clampedBottom,
        width: Math.max(0, clampedRight - clampedLeft),
        height: Math.max(0, clampedBottom - clampedTop)
      };

      if (rect.width <= 0 || rect.height <= 0) return false;

      setLocated({ stepId: step.id, rect, visible: true });

      if (isMobileSheet) {
        const shouldDockTop =
          step.mobileSheetPosition === 'top' ||
          (step.mobileSheetPosition !== 'bottom' && rect.top > vh * 0.52);

        setCardPlacement({
          top: 0,
          left: 0,
          isMobileSheet: true,
          mobileDock: shouldDockTop ? 'top' : 'bottom',
          placement: shouldDockTop ? 'top-sheet' : 'bottom-sheet'
        });
        return true;
      }

      const cardEl = cardRef.current;
      const cardWidth = cardEl && cardEl.offsetWidth > 0 ? cardEl.offsetWidth : Math.min(368, vw - 32);
      const cardHeight = cardEl && cardEl.offsetHeight > 0 ? cardEl.offsetHeight : 230;
      const margin = 16;
      const caretOffset = 12;

      const candidatePlacements = [step.preferredPosition, 'bottom', 'right', 'top', 'left'];

      let chosenPlacement = null;
      let top = 0;
      let left = 0;

      for (const pos of candidatePlacements) {
        if (pos === 'right') {
          const rightSpace = vw - rect.right;
          if (rightSpace >= cardWidth + margin + caretOffset) {
            chosenPlacement = 'right';
            left = rect.right + caretOffset;
            top = rect.top + (rect.height - cardHeight) / 2;
            break;
          }
        } else if (pos === 'left') {
          const leftSpace = rect.left;
          if (leftSpace >= cardWidth + margin + caretOffset) {
            chosenPlacement = 'left';
            left = rect.left - cardWidth - caretOffset;
            top = rect.top + (rect.height - cardHeight) / 2;
            break;
          }
        } else if (pos === 'bottom') {
          const bottomSpace = vh - rect.bottom;
          if (bottomSpace >= cardHeight + margin + caretOffset) {
            chosenPlacement = 'bottom';
            top = rect.bottom + caretOffset;
            left = rect.left + (rect.width - cardWidth) / 2;
            break;
          }
        } else if (pos === 'top') {
          const topSpace = rect.top;
          if (topSpace >= cardHeight + margin + caretOffset) {
            chosenPlacement = 'top';
            top = rect.top - cardHeight - caretOffset;
            left = rect.left + (rect.width - cardWidth) / 2;
            break;
          }
        }
      }

      // Fallback for tall full-width cards (e.g. theme selector grid): anchor neatly near top-right without covering sidebar
      if (!chosenPlacement) {
        chosenPlacement = 'overlay';
        left = Math.max(margin, vw - cardWidth - 24);
        top = Math.max(76, Math.min(rect.top + 16, vh - cardHeight - margin));
      } else {
        left = Math.max(margin, Math.min(left, vw - cardWidth - margin));
        top = Math.max(margin, Math.min(top, vh - cardHeight - margin));
      }

      setCardPlacement({
        top,
        left,
        isMobileSheet: false,
        mobileDock: 'bottom',
        placement: chosenPlacement,
        cardWidth,
        cardHeight
      });
      return true;
    },
    [step]
  );

  // Locate target for current step, scroll into view, and auto-skip if target never appears/is hidden
  useEffect(() => {
    if (!step) return undefined;

    if (!step.targetSelector) {
      const timer = setTimeout(() => {
        measureAndPlace(null);
      }, 60);
      return () => clearTimeout(timer);
    }

    let cancelled = false;
    let pollTimer = null;
    let settleTimers = [];
    const startedAt = Date.now();

    const skipMissingStep = () => {
      if (cancelled) return;
      const dir = navDirectionRef.current || 1;
      const candidate = safeStepIndex + dir;
      if (candidate >= 0 && candidate < visibleSteps.length) {
        goToStep(candidate, dir);
      } else if (dir < 0 && safeStepIndex + 1 < visibleSteps.length) {
        goToStep(safeStepIndex + 1, 1);
      } else {
        handleFinish();
      }
    };

    const attemptLocate = () => {
      if (cancelled) return;
      const vw = window.innerWidth;
      const isMobileNav = vw <= MOBILE_NAV_BREAKPOINT;
      const isMobileSheet = vw < MOBILE_SHEET_BREAKPOINT;
      const el = findVisibleTargetElement(step.targetSelector, isMobileNav);

      if (el) {
        scrollTargetIntoSafeZone(el, isMobileSheet, step.preferredPosition);
        measureAndPlace(el);

        // Re-measure after layout/scroll/transition settles so spotlight stays locked
        const t1 = setTimeout(() => {
          if (cancelled) return;
          const settledEl = findVisibleTargetElement(step.targetSelector, window.innerWidth <= MOBILE_NAV_BREAKPOINT);
          if (settledEl) {
            scrollTargetIntoSafeZone(settledEl, window.innerWidth < MOBILE_SHEET_BREAKPOINT, step.preferredPosition);
            measureAndPlace(settledEl);
          }
        }, 120);
        const t2 = setTimeout(() => {
          if (cancelled) return;
          const settledEl = findVisibleTargetElement(step.targetSelector, window.innerWidth <= MOBILE_NAV_BREAKPOINT);
          if (settledEl) measureAndPlace(settledEl);
        }, 320);
        settleTimers = [t1, t2];
        return;
      }

      const elapsed = Date.now() - startedAt;
      const maxWait = isPageLoadingFallbackVisible()
        ? TARGET_WAIT_LOADING_TIMEOUT_MS
        : TARGET_WAIT_TIMEOUT_MS;
      if (elapsed >= maxWait) {
        skipMissingStep();
        return;
      }

      pollTimer = setTimeout(attemptLocate, TARGET_POLL_INTERVAL_MS);
    };

    // Slightly longer initial delay when waiting for drawer/dropdown transitions
    const initialDelay = step.requiresMobileSidebar && isMobileNavViewport
      ? 260
      : step.requiresProfileDropdown
        ? 160
        : 90;

    pollTimer = setTimeout(attemptLocate, initialDelay);

    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
      settleTimers.forEach((t) => clearTimeout(t));
    };
  }, [
    step,
    safeStepIndex,
    visibleSteps.length,
    isMobileNavViewport,
    measureAndPlace,
    goToStep,
    handleFinish
  ]);

  // Keep spotlight & card aligned on scroll or resize (ignore scrolling inside the tour card itself)
  useEffect(() => {
    const handleScrollOrResize = (event) => {
      if (
        event?.type === 'scroll' &&
        cardRef.current &&
        event.target instanceof Node &&
        cardRef.current.contains(event.target)
      ) {
        return;
      }
      requestAnimationFrame(() => {
        if (!step) return;
        if (!step.targetSelector) {
          measureAndPlace(null);
          return;
        }
        const el = findVisibleTargetElement(step.targetSelector, window.innerWidth <= MOBILE_NAV_BREAKPOINT);
        if (el) {
          measureAndPlace(el);
        }
      });
    };

    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, { capture: true });
    };
  }, [step, measureAndPlace]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleFinish();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft' && !isFirstStep) {
        handleBack();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFinish, handleNext, handleBack, isFirstStep]);

  // Desktop arrow caret
  const getCaretStyles = () => {
    if (
      !targetRect ||
      cardPlacement.isMobileSheet ||
      cardPlacement.placement === 'center' ||
      cardPlacement.placement === 'overlay'
    ) {
      return { display: 'none' };
    }

    const size = 8;
    const base = {
      position: 'absolute',
      width: 0,
      height: 0,
      borderStyle: 'solid'
    };
    const cWidth = cardPlacement.cardWidth || 340;
    const cHeight = cardPlacement.cardHeight || 210;
    const surfaceColor = 'var(--surface-solid, var(--bg-card))';

    if (cardPlacement.placement === 'bottom') {
      const targetCenter = targetRect.left + targetRect.width / 2;
      const relativeLeft = Math.max(16, Math.min(targetCenter - cardPlacement.left, cWidth - 24));
      return {
        ...base,
        top: -size,
        left: `${relativeLeft}px`,
        borderWidth: `0 ${size}px ${size}px ${size}px`,
        borderColor: `transparent transparent ${surfaceColor} transparent`,
        filter: 'drop-shadow(0 -1px 0 var(--border-light))'
      };
    }

    if (cardPlacement.placement === 'top') {
      const targetCenter = targetRect.left + targetRect.width / 2;
      const relativeLeft = Math.max(16, Math.min(targetCenter - cardPlacement.left, cWidth - 24));
      return {
        ...base,
        bottom: -size,
        left: `${relativeLeft}px`,
        borderWidth: `${size}px ${size}px 0 ${size}px`,
        borderColor: `${surfaceColor} transparent transparent transparent`,
        filter: 'drop-shadow(0 1px 0 var(--border-light))'
      };
    }

    if (cardPlacement.placement === 'right') {
      const targetCenter = targetRect.top + targetRect.height / 2;
      const relativeTop = Math.max(16, Math.min(targetCenter - cardPlacement.top, cHeight - 24));
      return {
        ...base,
        left: -size,
        top: `${relativeTop}px`,
        borderWidth: `${size}px ${size}px ${size}px 0`,
        borderColor: `transparent ${surfaceColor} transparent transparent`,
        filter: 'drop-shadow(-1px 0 0 var(--border-light))'
      };
    }

    if (cardPlacement.placement === 'left') {
      const targetCenter = targetRect.top + targetRect.height / 2;
      const relativeTop = Math.max(16, Math.min(targetCenter - cardPlacement.top, cHeight - 24));
      return {
        ...base,
        right: -size,
        top: `${relativeTop}px`,
        borderWidth: `${size}px 0 ${size}px ${size}px`,
        borderColor: `transparent transparent transparent ${surfaceColor}`,
        filter: 'drop-shadow(1px 0 0 var(--border-light))'
      };
    }

    return { display: 'none' };
  };

  if (!step) return null;

  const isMobile = cardPlacement.isMobileSheet;
  const isTopDockedMobile = isMobile && cardPlacement.mobileDock === 'top';
  const mobileTopOffset = step.requiresMobileSidebar
    ? 'calc(0.85rem + env(safe-area-inset-top, 0px))'
    : 'calc(4.1rem + env(safe-area-inset-top, 0px))';

  return (
    <>
      {/* Target Highlight Spotlight (Non-blocking: pointer-events none) */}
      {targetRect && isElementVisibleState && (() => {
        const spotlightTop = Math.max(2, targetRect.top - 4);
        const spotlightLeft = Math.max(2, targetRect.left - 4);
        const spotlightWidth = Math.max(0, Math.min(window.innerWidth - spotlightLeft - 2, targetRect.width + 8));
        const spotlightHeight = Math.max(0, Math.min(window.innerHeight - spotlightTop - 2, targetRect.height + 8));
        return (
          <div
            data-tour-ui="true"
            data-tour-spotlight={step.id}
            style={{
              position: 'fixed',
              top: spotlightTop,
              left: spotlightLeft,
              width: spotlightWidth,
              height: spotlightHeight,
              borderRadius: '12px',
              border: '2px solid var(--primary)',
              boxShadow:
                '0 0 0 3px color-mix(in srgb, var(--primary) 26%, transparent), 0 0 22px color-mix(in srgb, var(--primary) 30%, transparent)',
              pointerEvents: 'none',
              zIndex: 9998,
              transition: 'all 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
              animation: 'targetPulse 2.4s infinite ease-in-out'
            }}
          />
        );
      })()}

      {/* Contextual Tour Tooltip / Mobile Sheet */}
      <div
        ref={cardRef}
        role="dialog"
        aria-label="KampusKash Product Tour"
        data-tour-ui="true"
        data-tour-step-id={step.id}
        className={`tutorial-card-root ${isMobile ? 'tutorial-sheet-mobile' : 'tutorial-card-desktop'}`}
        style={{
          position: 'fixed',
          top: isMobile ? (isTopDockedMobile ? mobileTopOffset : 'auto') : `${cardPlacement.top}px`,
          bottom: isMobile
            ? isTopDockedMobile
              ? 'auto'
              : 'calc(1rem + env(safe-area-inset-bottom, 0px))'
            : 'auto',
          left: isMobile ? '1rem' : `${cardPlacement.left}px`,
          right: isMobile ? '1rem' : 'auto',
          width: isMobile ? 'auto' : 'clamp(300px, 88vw, 368px)',
          maxWidth: isMobile ? 'calc(100vw - 2rem)' : '368px',
          maxHeight: isMobile
            ? 'calc(100dvh - 5.25rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))'
            : 'calc(100dvh - 2rem)',
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          touchAction: 'pan-y',
          background: 'var(--surface-solid, var(--bg-card))',
          borderRadius: isMobile ? '18px' : '14px',
          border: '1px solid var(--border-light)',
          boxShadow: 'var(--shadow-modal), 0 0 0 1px color-mix(in srgb, var(--primary) 18%, transparent)',
          zIndex: 9999,
          padding: isMobile ? '0.92rem 1.05rem 0.85rem' : '1.15rem 1.25rem 1.05rem',
          display: isElementVisibleState ? 'flex' : 'none',
          flexDirection: 'column',
          gap: isMobile ? '0.5rem' : '0.68rem',
          color: 'var(--text-main)',
          fontFamily: 'var(--font-sans)',
          animation: isMobile
            ? isTopDockedMobile
              ? 'sheetSlideDown 0.26s cubic-bezier(0.16, 1, 0.3, 1)'
              : 'sheetSlideUp 0.26s cubic-bezier(0.16, 1, 0.3, 1)'
            : 'cardFadeIn 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Caret arrow on desktop */}
        {!isMobile && <div style={getCaretStyles()} />}

        {/* Card Header: Step counter and exit X */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                background: 'color-mix(in srgb, var(--primary) 16%, transparent)',
                border: '1px solid color-mix(in srgb, var(--primary) 28%, transparent)',
                color: 'var(--accent-fg, var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              {step.iconName === 'KashAI' ? (
                <KashAIIcon size={18} glow={false} decorative={true} />
              ) : (
                <Icon size={16} aria-hidden="true" />
              )}
            </div>
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'var(--text-muted)'
              }}
            >
              Step {safeStepIndex + 1} of {visibleSteps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            aria-label="Exit tour"
            className="tutorial-icon-btn"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '6px',
              minWidth: '32px',
              minHeight: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '8px',
              transition: 'background-color 0.15s ease, color 0.15s ease'
            }}
            title="Exit tour"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>

        {/* Progress Bar */}
        <div
          style={{
            width: '100%',
            height: '5px',
            background: 'var(--bg-card-subtle)',
            borderRadius: '999px',
            overflow: 'hidden',
            flexShrink: 0
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${((safeStepIndex + 1) / visibleSteps.length) * 100}%`,
              background: 'var(--gradient-primary, linear-gradient(90deg, var(--primary), var(--primary-hover)))',
              borderRadius: '999px',
              transition: 'width 0.28s ease'
            }}
          />
        </div>

        {/* Title & Description (scrollable when content exceeds viewport height) */}
        <div
          className="tutorial-card-body"
          style={{
            flex: '0 1 auto',
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
            touchAction: 'pan-y'
          }}
        >
          <h4
            style={{
              fontSize: '1.03rem',
              fontWeight: 800,
              margin: '0 0 0.35rem 0',
              color: 'var(--text-main)',
              lineHeight: 1.3
            }}
          >
            {step.title}
          </h4>
          <p
            style={{
              fontSize: '0.85rem',
              color: 'var(--text-muted)',
              lineHeight: 1.52,
              margin: 0
            }}
          >
            {step.description}
          </p>
        </div>

        {/* Action Buttons & Skip link (pinned so Next/Skip are always reachable) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0,
            marginTop: isMobile ? '0.15rem' : '0.35rem',
            paddingTop: isMobile ? '0.55rem' : '0.72rem',
            borderTop: '1px solid var(--border-light)'
          }}
        >
          <button
            type="button"
            onClick={handleFinish}
            className="tutorial-skip-btn"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              padding: '6px 4px',
              minHeight: '36px',
              textDecoration: 'underline',
              textUnderlineOffset: '2px'
            }}
          >
            Skip tour
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {!isFirstStep && (
              <button
                type="button"
                onClick={handleBack}
                className="tutorial-back-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  padding: '0.45rem 0.8rem',
                  minHeight: '38px',
                  background: 'var(--bg-card-subtle)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--border-light)',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <ChevronLeft size={14} aria-hidden="true" /> Back
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="tutorial-next-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: isLastStep ? '0.48rem 1.15rem' : '0.46rem 1rem',
                minHeight: '38px',
                background: 'var(--gradient-primary, linear-gradient(135deg, var(--primary), var(--primary-hover)))',
                color: 'var(--text-on-primary)',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px color-mix(in srgb, var(--primary) 28%, transparent)',
                transition: 'filter 0.15s ease, transform 0.15s ease'
              }}
            >
              {isLastStep ? (
                <>
                  <Check size={14} aria-hidden="true" /> Finish Tour
                </>
              ) : (
                <>
                  Next <ChevronRight size={14} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <style>{`
        .tutorial-sheet-mobile {
          max-height: calc(100vh - 5.25rem);
          max-height: calc(100dvh - 5.25rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
          overflow-y: auto;
          -webkit-overflow-scrolling: touch;
          touch-action: pan-y;
        }
        .tutorial-icon-btn:hover {
          background: var(--bg-card-subtle);
          color: var(--text-main);
        }
        .tutorial-skip-btn:hover {
          color: var(--text-main);
        }
        .tutorial-back-btn:hover {
          border-color: var(--primary);
        }
        .tutorial-next-btn:hover {
          filter: brightness(1.06);
        }
        .tutorial-card-root button:focus-visible {
          outline: 2px solid var(--primary);
          outline-offset: 2px;
        }
        @keyframes targetPulse {
          0% {
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 32%, transparent), 0 0 14px color-mix(in srgb, var(--primary) 22%, transparent);
          }
          50% {
            box-shadow: 0 0 0 5px color-mix(in srgb, var(--primary) 16%, transparent), 0 0 24px color-mix(in srgb, var(--primary) 34%, transparent);
          }
          100% {
            box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 32%, transparent), 0 0 14px color-mix(in srgb, var(--primary) 22%, transparent);
          }
        }
        @keyframes cardFadeIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes sheetSlideUp {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes sheetSlideDown {
          from {
            opacity: 0;
            transform: translateY(-18px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tutorial-card-root,
          [data-tour-spotlight] {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>
    </>
  );
}
