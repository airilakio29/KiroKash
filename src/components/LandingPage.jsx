import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import {
  ArrowRight,
  Sparkles,
  Wallet,
  ShieldCheck,
  TrendingUp,
  Target,
  Smartphone,
  Check,
  LogIn,
  Sun,
  Moon,
  UtensilsCrossed
} from 'lucide-react';
import '../styles/landing.css';
import KashLogo from './KashLogo';
import KashAIIcon from './AIChat/KashAIIcon';
import DotMatrixWaveBackground from './DotMatrixWaveBackground';
const MobilePhoneShowcase = lazy(() => import('./MobilePhoneShowcase'));

export default function LandingPage({ onOpenLogin, onOpenSignup, onTryDemo, currentTheme, onToggleTheme }) {
  const heroBgRef = useRef(null);
  const showcaseSentinelRef = useRef(null);
  const [isWavePaused, setIsWavePaused] = useState(false);
  const [shouldMountShowcase, setShouldMountShowcase] = useState(false);

  // Defer below-the-fold phone showcase until user scrolls near it
  useEffect(() => {
    const el = showcaseSentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldMountShowcase(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldMountShowcase(true);
          observer.disconnect();
        }
      },
      { rootMargin: '260px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Smoothly fade the hero dot-matrix into solid #09090B on scroll & pause canvas off-screen
  useEffect(() => {
    if (currentTheme !== 'dark') return undefined;
    let rafId = 0;

    const syncScrollFade = () => {
      rafId = 0;
      const y = window.scrollY || 0;
      const fadeEnd = Math.max(window.innerHeight * 1.18, 920);
      const nextOpacity = Math.max(0, Math.min(1, 1 - y / fadeEnd));
      if (heroBgRef.current) {
        heroBgRef.current.style.opacity = nextOpacity.toFixed(3);
      }
      setIsWavePaused((prev) => {
        const shouldPause = nextOpacity <= 0.01;
        return prev === shouldPause ? prev : shouldPause;
      });
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncScrollFade);
      }
    };

    if ((window.scrollY || 0) > 1) {
      syncScrollFade();
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [currentTheme]);

  return (
    <div className="landing-page-wrapper">
      {/* Animated Chromatic Dot-Matrix Wave Backdrop behind the opening Hero */}
      {currentTheme === 'dark' && (
        <div
          ref={heroBgRef}
          className="landing-dot-matrix-layer"
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 0,
            pointerEvents: 'none',
            willChange: 'opacity'
          }}
        >
          <DotMatrixWaveBackground paused={isWavePaused} fadeBottom={true} />
          {/* Subtle dark center scrim behind hero typography so white/violet copy stays razor-sharp */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(ellipse 64% 52% at 50% 34%, rgba(9, 9, 11, 0.72) 0%, rgba(9, 9, 11, 0.34) 52%, transparent 82%)',
              pointerEvents: 'none'
            }}
          />
        </div>
      )}

      {/* Navigation Header */}
      <nav className="landing-nav">
        <div className="landing-nav-inner">
          <KashLogo size={36} showWordmark={true} />

          <div className="landing-nav-links">
            <a href="#features" className="nav-link">Features</a>
            <a href="#preview" className="nav-link">Live Preview</a>
            <a href="#benefits" className="nav-link">Student Perks</a>
          </div>

          <div className="landing-nav-actions">
            <button
              onClick={onToggleTheme}
              className="theme-toggle-btn"
              title="Toggle theme appearance"
              aria-label="Toggle theme appearance"
            >
              {currentTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <button
              onClick={onOpenLogin}
              className="btn btn-secondary btn-sm nav-login-btn"
            >
              <LogIn size={15} />
              <span>Log In</span>
            </button>

            <button
              onClick={onTryDemo}
              className="btn btn-primary btn-sm nav-demo-btn"
            >
              <Sparkles size={15} />
              <span>Try Instant Demo</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <header className="landing-hero">
        <div className="hero-content">
          <div className="hero-badge">
            <span className="badge-flag">🇲🇾</span>
            <span>Designed for Malaysian University & College Students</span>
          </div>

          <h1 className="hero-headline">
            Student budgeting that <span className="highlight-text">actually makes sense</span>.
          </h1>

          <p className="hero-subhead">
            Track your allowance, PTPTN disbursements, hostel rent, and daily mamak meals
            in <strong>Ringgit Malaysia (RM)</strong> across Maybank, Touch 'n Go, and Cash.
            Zero financial jargon. Zero clutter.
          </p>

          <div className="hero-cta-group">
            <button
              onClick={onTryDemo}
              className="btn btn-primary hero-btn-main"
            >
              <Sparkles size={18} />
              <span>Try Instant Demo</span>
              <ArrowRight size={18} />
            </button>

            <button
              onClick={onOpenSignup}
              className="btn btn-secondary hero-btn-sub"
            >
              <span>Create Free Account</span>
            </button>
          </div>

          <div className="hero-perks-row">
            <div className="hero-perk-item">
              <Check size={16} className="perk-icon" />
              <span>1-Click demo (no sign up)</span>
            </div>
            <div className="hero-perk-item">
              <Check size={16} className="perk-icon" />
              <span>100% Free & Open Source</span>
            </div>
            <div className="hero-perk-item">
              <Check size={16} className="perk-icon" />
              <span>Works offline (PWA)</span>
            </div>
          </div>
        </div>

        {/* Hero Interactive App Snapshot Preview Card */}
        <div id="preview" className="hero-mockup-wrapper">
          <div className="mockup-frame">
            <div className="mockup-top-bar">
              <div className="mockup-dots">
                <span className="dot dot-red"></span>
                <span className="dot dot-yellow"></span>
                <span className="dot dot-green"></span>
              </div>
              <div className="mockup-search-pill">
                <span>kampuskash.app/dashboard</span>
              </div>
              <div className="mockup-badge">Live RM Demo</div>
            </div>

            <div className="mockup-body">
              {/* Metric Row */}
              <div className="mockup-metric-grid">
                <div className="mockup-card">
                  <div className="m-card-label">Total Balance</div>
                  <div className="m-card-val text-primary">RM 1,655.00</div>
                  <div className="m-card-sub text-income">↑ RM 800 allowance received</div>
                </div>
                <div className="mockup-card">
                  <div className="m-card-label">This Month Spent</div>
                  <div className="m-card-val">RM 485.50</div>
                  <div className="m-card-sub">Daily avg: RM 24.20</div>
                </div>
                <div className="mockup-card">
                  <div className="m-card-label">Food & Dining Budget</div>
                  <div className="m-card-val">RM 280 / 400</div>
                  <div className="m-progress-bar">
                    <div className="m-progress-fill" style={{ width: '70%' }}></div>
                  </div>
                </div>
              </div>

              {/* Accounts & Recent Transactions */}
              <div className="mockup-split-row">
                {/* Accounts */}
                <div className="mockup-subcard">
                  <div className="mockup-card-header">
                    <span>My Accounts</span>
                    <span className="mockup-badge-tiny">3 Linked</span>
                  </div>
                  <div className="mockup-account-item">
                    <div className="acc-icon-pill">🏦</div>
                    <div className="acc-info">
                      <div className="acc-name">Maybank Savings</div>
                      <div className="acc-type">Primary Bank</div>
                    </div>
                    <div className="acc-bal">RM 1,450.00</div>
                  </div>
                  <div className="mockup-account-item">
                    <div className="acc-icon-pill">📲</div>
                    <div className="acc-info">
                      <div className="acc-name">Touch 'n Go eWallet</div>
                      <div className="acc-type">Campus QR Pay</div>
                    </div>
                    <div className="acc-bal">RM 120.00</div>
                  </div>
                  <div className="mockup-account-item">
                    <div className="acc-icon-pill">💵</div>
                    <div className="acc-info">
                      <div className="acc-name">Physical Cash</div>
                      <div className="acc-type">Pocket cash</div>
                    </div>
                    <div className="acc-bal">RM 85.00</div>
                  </div>
                </div>

                {/* Recent Activities */}
                <div className="mockup-subcard">
                  <div className="mockup-card-header">
                    <span>Recent Transactions</span>
                    <button onClick={onTryDemo} className="mockup-interactive-link">
                      Interact in Live Demo →
                    </button>
                  </div>
                  <div className="mockup-tx-item">
                    <div className="tx-icon-pill expense">🍛</div>
                    <div className="tx-info">
                      <div className="tx-title">Restoran Nasi Kandar Pelita</div>
                      <div className="tx-cat">Food & Dining · TnG eWallet</div>
                    </div>
                    <div className="tx-amt expense">-RM 9.50</div>
                  </div>
                  <div className="mockup-tx-item">
                    <div className="tx-icon-pill expense">📚</div>
                    <div className="tx-info">
                      <div className="tx-title">Campus Bookstore — Notebooks</div>
                      <div className="tx-cat">Books & Supplies · Cash</div>
                    </div>
                    <div className="tx-amt expense">-RM 18.00</div>
                  </div>
                  <div className="mockup-tx-item">
                    <div className="tx-icon-pill income">🎓</div>
                    <div className="tx-info">
                      <div className="tx-title">Monthly Family Allowance</div>
                      <div className="tx-cat">Allowance · Maybank</div>
                    </div>
                    <div className="tx-amt income">+RM 800.00</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Floating Dual-Phone Mobile Showcase (deferred until scrolled near viewport) */}
      <div ref={showcaseSentinelRef} style={{ minHeight: shouldMountShowcase ? undefined : 520 }}>
        {shouldMountShowcase && (
          <Suspense fallback={<div style={{ minHeight: 520 }} aria-hidden="true" />}>
            <MobilePhoneShowcase onTryDemo={onTryDemo} />
          </Suspense>
        )}
      </div>

      {/* Feature Pillars */}
      <section id="features" className="landing-features">
        <div className="features-header">
          <div className="section-pill">Built for Campus Life</div>
          <h2 className="section-title">Everything you need to survive the semester</h2>
          <p className="section-subtitle">
            Say goodbye to clunky enterprise accounting software. KampusKash gives you clear answers to:
            "Can I afford dinner tonight?" and "How much rent do I have left?"
          </p>
        </div>

        <div className="features-grid">
          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <Wallet size={24} color="var(--primary)" />
            </div>
            <h3 className="feature-card-title">Real Multi-Account Tracking</h3>
            <p className="feature-card-desc">
              Track your Maybank, CIMB, Touch 'n Go eWallet, GrabPay, and cash in your pocket.
              Transactions adjust account balances automatically without double counting.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <Target size={24} color="var(--income)" />
            </div>
            <h3 className="feature-card-title">Category Budget Caps</h3>
            <p className="feature-card-desc">
              Set realistic caps on Food & Dining, Hostel Rent, and Books.
              Receive clear visual indicators before you exceed your limit.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <KashAIIcon size={30} glow={true} decorative={true} />
            </div>
            <h3 className="feature-card-title">Kash Financial Assistant</h3>
            <p className="feature-card-desc">
              Powered by Google Gemini. Ask questions in plain language:
              "How much did I spend this week?" or "Create a monthly food budget of RM300".
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <TrendingUp size={24} color="var(--warning)" />
            </div>
            <h3 className="feature-card-title">Savings Goals Milestones</h3>
            <p className="feature-card-desc">
              Save up for next semester's tuition, a new laptop, or an emergency stash.
              Track your progress percentage and remaining ringgit with clear milestones.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <Smartphone size={24} color="var(--primary)" />
            </div>
            <h3 className="feature-card-title">PWA & Offline Ready</h3>
            <p className="feature-card-desc">
              Install it directly to your iPhone or Android home screen with no app store delay.
              Works seamlessly without internet connection and synchronizes when you reconnect.
            </p>
          </div>

          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <ShieldCheck size={24} color="var(--income)" />
            </div>
            <h3 className="feature-card-title">100% Privacy & Cloud Security</h3>
            <p className="feature-card-desc">
              Your financial records are strictly yours. Powered by Firebase secure auth with
              per-user Firestore rules, encrypted in transit and at rest.
            </p>
          </div>
          <div className="feature-card">
            <div className="feature-icon-wrapper">
              <UtensilsCrossed size={24} color="#EC4899" />
            </div>
            <h3 className="feature-card-title">Makan Murah Campus Food Board</h3>
            <p className="feature-card-desc">
              Discover authentic student-vetted budget food spots under RM10–RM15 near your campus.
              Share reviews, student tips, star ratings, and upvote the tastiest cheap meals.
            </p>
          </div>
        </div>
      </section>

      {/* Bottom Conversion Banner */}
      <section id="benefits" className="landing-cta-banner">
        <div className="cta-banner-card">
          <h2 className="cta-title">Ready to take control of your student finances?</h2>
          <p className="cta-desc">
            Try the demo right now in your browser with prefilled data, or create your free account in 30 seconds.
          </p>

          <div className="cta-buttons">
            <button onClick={onTryDemo} className="btn btn-primary cta-btn-demo">
              <Sparkles size={18} />
              <span>Try Instant Demo (No signup)</span>
            </button>

            <button onClick={onOpenSignup} className="btn btn-secondary cta-btn-signup">
              <span>Create Free Account</span>
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-inner">
          <KashLogo size={30} showWordmark={true} />
          <p className="footer-tagline">
            Made with craft for students across Malaysia 🇲🇾 · Open Source personal finance
          </p>
          <div className="footer-actions">
            <button onClick={onOpenLogin} className="footer-link-btn">Log In</button>
            <span className="footer-sep">·</span>
            <button onClick={onOpenSignup} className="footer-link-btn">Sign Up</button>
            <span className="footer-sep">·</span>
            <button onClick={onTryDemo} className="footer-link-btn">Launch Demo</button>
          </div>
        </div>
      </footer>

      {/* Scoped Modern Fintech Styles loaded statically via src/styles/landing.css (overflow-x: clip;) */}
    </div>
  );
}
