import React from 'react';
import {
  Bell,
  Home,
  Wallet,
  QrCode,
  UtensilsCrossed,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Compass,
  Users,
  Bookmark,
  Star,
  Heart,
  MessageCircle,
  MapPin,
  ArrowUpRight,
  Plus,
  Sparkles
} from 'lucide-react';
import KashAIIcon from './AIChat/KashAIIcon';
import KashLogoIcon from './KashLogoIcon';

const DASHBOARD_TRANSACTIONS = [
  {
    title: 'Campus Kafeteria Lunch',
    meta: 'Today · Food & Dining',
    amount: '-RM9.50'
  },
  {
    title: 'Kopi Kenangan Student Promo',
    meta: 'Yesterday · Food & Dining',
    amount: '-RM11.90'
  },
  {
    title: 'Petronas Primax 95 Fuel',
    meta: 'Yesterday · Transport',
    amount: '-RM20.00'
  },
  {
    title: 'Nasi Kandar Pelita Dinner',
    meta: '2d ago · Food & Dining',
    amount: '-RM14.50'
  },
  {
    title: 'Logitech Wireless Mouse',
    meta: '3d ago · Books & Supplies',
    amount: '-RM89.00'
  }
];

const SPOT_CARDS = [
  {
    name: 'Warung Kak Som Depan Gate 3',
    campus: 'Universiti Malaya',
    rating: '5.0',
    price: 'RM4.50',
    unit: '/pax',
    headline: 'Nasi Lemak Ayam Berempah RM4.50 Sahaja!',
    desc: 'Sambal padu manis pedas, ayam rangup panas-panas. Kalau datang sebelum 8.30 pagi ada paru & sambal sotong.',
    tags: ['Under RM5', 'Bawah RM10', 'Halal Certified', 'Port Kenyang'],
    author: 'Aiman Hafiz (@aiman_utp)',
    likes: 48,
    comments: 3
  },
  {
    name: 'Restoran Bismillah Seri Iskandar',
    campus: 'Universiti Teknologi PETRONAS',
    rating: '5.0',
    price: 'RM3.50',
    unit: '/pax',
    headline: 'Port Roti Canai RM1.50 & Teh Tarik RM2.00',
    desc: 'Port lepak study group paling selamat lepas 12 tengah malam. Wi-Fi laju, banyak plug point & Maggi goreng padu.',
    tags: ['Under RM5', 'Buka Lewat', 'Wi-Fi & Plug', 'Mamak Vibes'],
    author: 'Sarah Dania (@sarah_um)',
    likes: 62,
    comments: 7
  }
];

/**
 * Floating Dual-Phone Mobile Showcase for the KampusKash Landing Page.
 * Renders two angled dark-bezel iPhone mockups (-6deg / +6deg) over a radial
 * violet ambient glow with coded Onyx Monochrome UI previews for:
 *  - Left phone: Financial Dashboard + Ask Kash + recent MY student transactions
 *  - Right phone: Spot Jimat (Student Spots) feed + ratings + quick tags
 */
export default function MobilePhoneShowcase({ onTryDemo }) {
  return (
    <section
      id="mobile-showcase"
      className="dual-phone-section"
      aria-label="KampusKash Mobile Experience Preview"
    >
      <div className="dual-phone-header">
        <div className="section-pill">
          <Sparkles size={13} />
          <span>Built Mobile-First · PWA Ready</span>
        </div>
        <h2 className="section-title">
          Your campus wallet &amp; budget food radar,{' '}
          <span className="highlight-text">right in your pocket</span>
        </h2>
        <p className="section-subtitle">
          Log a RM9.50 lunch in 3 seconds, check your monthly budget health at a glance, or discover
          student-verified RM4.50 makan spots around campus.
        </p>
      </div>

      {/* Stage with ambient violet radial glow + geometric corner motion ticks */}
      <div className="dual-phone-stage">
        <div className="dual-phone-glow" aria-hidden="true" />

        {/* Top-left hand-drawn geometric violet ticks */}
        <svg
          className="phone-ticks phone-ticks--tl"
          width="58"
          height="58"
          viewBox="0 0 58 58"
          fill="none"
          aria-hidden="true"
        >
          <path d="M44 10 L40 24" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" />
          <path d="M18 22 L33 31" stroke="#C4B5FD" strokeWidth="4" strokeLinecap="round" />
          <path d="M12 41 L29 40" stroke="#8B5CF6" strokeWidth="4" strokeLinecap="round" />
        </svg>

        {/* Bottom-left violet ticks */}
        <svg
          className="phone-ticks phone-ticks--bl"
          width="48"
          height="42"
          viewBox="0 0 48 42"
          fill="none"
          aria-hidden="true"
        >
          <path d="M12 10 L32 19" stroke="#A78BFA" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M10 32 L31 29" stroke="#C4B5FD" strokeWidth="3.8" strokeLinecap="round" />
        </svg>

        {/* Top-right violet ticks */}
        <svg
          className="phone-ticks phone-ticks--tr"
          width="60"
          height="58"
          viewBox="0 0 60 58"
          fill="none"
          aria-hidden="true"
        >
          <path d="M22 10 L17 26" stroke="#C4B5FD" strokeWidth="4" strokeLinecap="round" />
          <path d="M45 22 L29 32" stroke="#A78BFA" strokeWidth="4" strokeLinecap="round" />
          <path d="M50 43 L32 42" stroke="#8B5CF6" strokeWidth="4" strokeLinecap="round" />
        </svg>

        <div className="dual-phone-cluster">
          {/* ================= PHONE 1 (LEFT): FINANCIAL DASHBOARD ================= */}
          <div className="phone-tilt phone-tilt--left">
            <div className="iphone-frame">
              <div className="iphone-screen">
                {/* Status Bar + Dynamic Island */}
                <div className="iphone-status">
                  <span className="iphone-time">9:41</span>
                  <div className="iphone-island" aria-hidden="true" />
                  <span className="iphone-signal">5G</span>
                </div>

                {/* App Mini Header */}
                <div className="mini-app-header">
                  <div>
                    <div className="mini-app-title">Financial Dashboard</div>
                    <div className="mini-app-sub">Welcome back, Demo Student 👋</div>
                  </div>
                  <div className="mini-header-right">
                    <span className="mini-icon-dot"><Bell size={10} /></span>
                    <span className="mini-avatar-dot" />
                  </div>
                </div>

                {/* Demo Banner Strip */}
                <div className="mini-demo-strip">
                  <span>✨ Demo mode</span>
                  <button type="button" onClick={onTryDemo} className="mini-demo-link">
                    Sign up
                  </button>
                </div>

                {/* Balance & Budget Health Card */}
                <div className="mini-card mini-balance-card">
                  <div className="mini-balance-top">
                    <div>
                      <div className="mini-label">Total Balance</div>
                      <div className="mini-balance-val">RM1,471.50</div>
                    </div>
                    <button
                      type="button"
                      onClick={onTryDemo}
                      className="mini-ask-kash-pill"
                      aria-label="Ask Kash"
                    >
                      <KashAIIcon size={13} glow={false} decorative={true} />
                      <span>Ask Kash</span>
                    </button>
                  </div>

                  <div className="mini-spent-row">
                    <span>Spent this month</span>
                    <strong>RM 696.40</strong>
                  </div>

                  <div className="mini-budget-block">
                    <div className="mini-budget-meta">
                      <span>Budget health</span>
                      <span className="mini-budget-pct">66% used</span>
                    </div>
                    <div className="mini-progress-track">
                      <div className="mini-progress-fill" style={{ width: '66%' }} />
                    </div>
                  </div>
                </div>

                {/* Recent Transactions */}
                <div className="mini-section-row">
                  <span>Recent transactions</span>
                  <span className="mini-see-all">See all ›</span>
                </div>

                <div className="mini-tx-list">
                  {DASHBOARD_TRANSACTIONS.map((tx) => (
                    <div key={tx.title} className="mini-tx-row">
                      <div className="mini-tx-badge">
                        <ArrowUpRight size={10} />
                      </div>
                      <div className="mini-tx-body">
                        <div className="mini-tx-title">{tx.title}</div>
                        <div className="mini-tx-meta">{tx.meta}</div>
                      </div>
                      <div className="mini-tx-amt">{tx.amount}</div>
                    </div>
                  ))}
                </div>

                {/* KampusKash Wallet Mini Strip */}
                <div className="mini-wallet-strip">
                  <div className="mini-wallet-left">
                    <KashLogoIcon size={14} square={true} glow={false} decorative={true} />
                    <span>KampusKash</span>
                  </div>
                  <strong>RM 100.00</strong>
                </div>

                {/* Bottom Mobile Nav with Elevated Scan QR Button */}
                <div className="mini-bottom-nav">
                  <span className="mini-nav-item active">
                    <Home size={11} />
                    <span>Home</span>
                  </span>
                  <span className="mini-nav-item">
                    <Wallet size={11} />
                    <span>Accounts</span>
                  </span>
                  <span className="mini-nav-qr-wrap">
                    <span className="mini-nav-qr-btn">
                      <QrCode size={13} />
                    </span>
                    <span className="mini-nav-qr-lbl">Scan QR</span>
                  </span>
                  <span className="mini-nav-item">
                    <UtensilsCrossed size={11} />
                    <span>Spot Jimat</span>
                  </span>
                  <span className="mini-nav-item">
                    <LayoutGrid size={11} />
                    <span>More</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ================= PHONE 2 (RIGHT): SPOT JIMAT ================= */}
          <div className="phone-tilt phone-tilt--right">
            <div className="iphone-frame">
              <div className="iphone-screen">
                {/* Status Bar + Dynamic Island */}
                <div className="iphone-status">
                  <span className="iphone-time">9:41</span>
                  <div className="iphone-island" aria-hidden="true" />
                  <span className="iphone-signal">5G</span>
                </div>

                {/* App Mini Header */}
                <div className="mini-app-header">
                  <div>
                    <div className="mini-app-title">Spot Jimat (Student Spots)</div>
                    <div className="mini-app-sub">Welcome back, Demo Student 👋</div>
                  </div>
                  <div className="mini-header-right">
                    <span className="mini-icon-dot"><Bell size={10} /></span>
                    <span className="mini-avatar-dot" />
                  </div>
                </div>

                {/* Spot Jimat Title & Actions */}
                <div className="mini-spot-topbar">
                  <div className="mini-spot-heading">
                    <strong>Spot Jimat</strong>
                    <span className="mini-spot-count">6 spot</span>
                  </div>
                  <div className="mini-spot-actions">
                    <span className="mini-pill-ghost">
                      <MapPin size={9} /> Peta
                    </span>
                    <span className="mini-pill-white">
                      <Plus size={9} /> Kongsi
                    </span>
                  </div>
                </div>

                {/* Explore / Following / Saved Tabs */}
                <div className="mini-tabs-row">
                  <span className="mini-tab active">
                    <Compass size={9} /> Explore
                  </span>
                  <span className="mini-tab">
                    <Users size={9} /> Following
                  </span>
                  <span className="mini-tab">
                    <Bookmark size={9} /> Saved
                  </span>
                </div>

                {/* Search + Filter */}
                <div className="mini-search-row">
                  <div className="mini-search-box">
                    <Search size={9} />
                    <span>Cari kedai, spot jimat, @username...</span>
                  </div>
                  <span className="mini-filter-pill">
                    <SlidersHorizontal size={9} /> Filter
                  </span>
                </div>

                {/* Filter Chips */}
                <div className="mini-chip-row">
                  <span className="mini-chip active">Semua</span>
                  <span className="mini-chip">Makan</span>
                  <span className="mini-chip">Thrift</span>
                  <span className="mini-chip">Study</span>
                </div>

                {/* Student Spot Cards */}
                <div className="mini-spot-list">
                  {SPOT_CARDS.map((spot) => (
                    <div key={spot.name} className="mini-spot-card">
                      <div className="mini-spot-card-head">
                        <div className="mini-spot-name-col">
                          <div className="mini-spot-name">{spot.name}</div>
                          <div className="mini-spot-campus">
                            <span>{spot.campus}</span>
                            <span className="mini-stars">
                              <Star size={8} fill="#F59E0B" color="#F59E0B" />
                              <Star size={8} fill="#F59E0B" color="#F59E0B" />
                              <Star size={8} fill="#F59E0B" color="#F59E0B" />
                              <Star size={8} fill="#F59E0B" color="#F59E0B" />
                              <Star size={8} fill="#F59E0B" color="#F59E0B" />
                              <span>{spot.rating}</span>
                            </span>
                          </div>
                        </div>
                        <span className="mini-price-badge">
                          <strong>{spot.price}</strong>
                          <small>{spot.unit}</small>
                        </span>
                      </div>

                      <div className="mini-spot-headline">{spot.headline}</div>
                      <p className="mini-spot-desc">{spot.desc}</p>

                      <div className="mini-spot-tags">
                        {spot.tags.map((tag) => (
                          <span key={tag} className="mini-spot-tag">{tag}</span>
                        ))}
                      </div>

                      <div className="mini-spot-footer">
                        <span className="mini-spot-author">{spot.author}</span>
                        <span className="mini-spot-stats">
                          <span><Heart size={8} /> {spot.likes}</span>
                          <span><MessageCircle size={8} /> {spot.comments}</span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bottom Mobile Nav with Elevated Scan QR Button */}
                <div className="mini-bottom-nav">
                  <span className="mini-nav-item">
                    <Home size={11} />
                    <span>Home</span>
                  </span>
                  <span className="mini-nav-item">
                    <Wallet size={11} />
                    <span>Accounts</span>
                  </span>
                  <span className="mini-nav-qr-wrap">
                    <span className="mini-nav-qr-btn">
                      <QrCode size={13} />
                    </span>
                    <span className="mini-nav-qr-lbl">Scan QR</span>
                  </span>
                  <span className="mini-nav-item active">
                    <UtensilsCrossed size={11} />
                    <span>Spot Jimat</span>
                  </span>
                  <span className="mini-nav-item">
                    <LayoutGrid size={11} />
                    <span>More</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .dual-phone-section {
          max-width: 1160px;
          margin: 0 auto;
          padding: 4.25rem 1.5rem 5rem;
          position: relative;
          overflow-x: clip;
          overflow-y: visible;
        }

        .dual-phone-header {
          text-align: center;
          max-width: 680px;
          margin: 0 auto 3.25rem;
        }

        .dual-phone-header .section-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
        }

        .dual-phone-stage {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2.25rem 1rem 3rem;
          max-width: 820px;
          margin: 0 auto;
        }

        .dual-phone-glow {
          position: absolute;
          inset: -12% -10%;
          background:
            radial-gradient(ellipse 56% 58% at 50% 50%, rgba(124, 58, 237, 0.32) 0%, rgba(109, 40, 217, 0.12) 44%, transparent 72%);
          filter: blur(22px);
          pointer-events: none;
          z-index: 0;
        }

        .phone-ticks {
          position: absolute;
          pointer-events: none;
          z-index: 1;
          opacity: 0.92;
          filter: drop-shadow(0 0 10px rgba(139, 92, 246, 0.55));
        }

        .phone-ticks--tl {
          top: 2.25rem;
          left: 1.75rem;
        }

        .phone-ticks--bl {
          bottom: 4.5rem;
          left: 2.5rem;
        }

        .phone-ticks--tr {
          top: 3.75rem;
          right: 1.5rem;
        }

        .dual-phone-cluster {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 1.5rem;
          width: 100%;
        }

        .phone-tilt {
          transition: transform 500ms cubic-bezier(0.22, 1, 0.36, 1), filter 500ms ease;
          will-change: transform;
        }

        .phone-tilt--left {
          transform: rotate(-6deg) translateY(-6px);
          z-index: 3;
        }

        .phone-tilt--right {
          transform: rotate(6deg) translateY(16px);
          z-index: 2;
        }

        @media (hover: hover) and (pointer: fine) {
          .phone-tilt--left:hover {
            transform: rotate(-3.5deg) translateY(-16px) scale(1.018);
            z-index: 5;
          }
          .phone-tilt--right:hover {
            transform: rotate(3.5deg) translateY(4px) scale(1.018);
            z-index: 5;
          }
        }

        /* Realistic dark-bezel iPhone frame */
        .iphone-frame {
          width: 288px;
          padding: 9px;
          border-radius: 40px;
          background: linear-gradient(155deg, #2C2C34 0%, #141418 42%, #1D1D24 100%);
          border: 1px solid rgba(255, 255, 255, 0.14);
          box-shadow:
            0 32px 64px -18px rgba(0, 0, 0, 0.82),
            0 0 0 1px rgba(0, 0, 0, 0.85),
            0 0 42px rgba(124, 58, 237, 0.16),
            inset 0 1px 1px rgba(255, 255, 255, 0.22);
          text-align: left;
          user-select: none;
        }

        .iphone-screen {
          background: #09090B;
          border-radius: 32px;
          border: 1px solid rgba(255, 255, 255, 0.06);
          padding: 10px 11px 9px;
          color: #F4F4F5;
          font-family: 'Inter', var(--font-sans, system-ui, sans-serif);
          display: flex;
          flex-direction: column;
          gap: 7px;
          min-height: 524px;
          overflow: hidden;
        }

        .iphone-status {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0 6px 2px;
          font-size: 9px;
          font-weight: 700;
          color: #E4E4E7;
        }

        .iphone-island {
          width: 64px;
          height: 14px;
          border-radius: 999px;
          background: #020204;
          border: 1px solid rgba(255, 255, 255, 0.06);
        }

        .iphone-signal {
          font-size: 8.5px;
          letter-spacing: 0.02em;
          color: #A1A1AA;
        }

        .mini-app-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 2px 2px 1px;
        }

        .mini-app-title {
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 11px;
          font-weight: 800;
          color: #FAFAFA;
          letter-spacing: -0.02em;
          line-height: 1.15;
        }

        .mini-app-sub {
          font-size: 8px;
          color: #71717A;
          margin-top: 1px;
        }

        .mini-header-right {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .mini-icon-dot {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.08);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          color: #D4D4D8;
        }

        .mini-avatar-dot {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: linear-gradient(135deg, #F4F4F5 0%, #A78BFA 100%);
          border: 1px solid rgba(255, 255, 255, 0.25);
        }

        .mini-demo-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 4px 8px;
          border-radius: 9px;
          background: rgba(255, 255, 255, 0.04);
          border: 1px solid rgba(255, 255, 255, 0.07);
          font-size: 8.5px;
          color: #A1A1AA;
        }

        .mini-demo-link {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #F4F4F5;
          font-size: 8px;
          font-weight: 600;
          padding: 2px 7px;
          border-radius: 999px;
          cursor: pointer;
        }

        .mini-card {
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 14px;
          padding: 10px;
        }

        .mini-balance-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 6px;
        }

        .mini-label {
          font-size: 8px;
          color: #A1A1AA;
          font-weight: 600;
        }

        .mini-balance-val {
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 18px;
          font-weight: 800;
          letter-spacing: -0.03em;
          color: #FFFFFF;
          line-height: 1.2;
          margin-top: 1px;
        }

        .mini-ask-kash-pill {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 4px 8px;
          border-radius: 999px;
          background: rgba(124, 58, 237, 0.2);
          border: 1px solid rgba(167, 139, 250, 0.35);
          color: #EDE9FE;
          font-size: 8.5px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }

        .mini-spent-row {
          margin-top: 8px;
          padding: 5px 8px;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.04);
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 8.5px;
          color: #A1A1AA;
        }

        .mini-spent-row strong {
          color: #F4F4F5;
          font-weight: 700;
        }

        .mini-budget-block {
          margin-top: 8px;
        }

        .mini-budget-meta {
          display: flex;
          justify-content: space-between;
          font-size: 8px;
          color: #A1A1AA;
          margin-bottom: 4px;
        }

        .mini-budget-pct {
          color: #D4D4D8;
          font-weight: 600;
        }

        .mini-progress-track {
          width: 100%;
          height: 5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.09);
          overflow: hidden;
        }

        .mini-progress-fill {
          height: 100%;
          border-radius: 999px;
          background: linear-gradient(90deg, #10B981 0%, #34D399 58%, #A78BFA 100%);
        }

        .mini-section-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 9px;
          font-weight: 700;
          color: #E4E4E7;
          padding: 2px 2px 0;
        }

        .mini-see-all {
          font-size: 8px;
          font-weight: 500;
          color: #71717A;
        }

        .mini-tx-list {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .mini-tx-row {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 5px 7px;
          border-radius: 10px;
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.06);
        }

        .mini-tx-badge {
          width: 20px;
          height: 20px;
          border-radius: 7px;
          background: rgba(255, 255, 255, 0.06);
          color: #A1A1AA;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .mini-tx-body {
          flex: 1;
          min-width: 0;
        }

        .mini-tx-title {
          font-size: 8.5px;
          font-weight: 700;
          color: #F4F4F5;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .mini-tx-meta {
          font-size: 7.2px;
          color: #71717A;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .mini-tx-amt {
          font-size: 8.5px;
          font-weight: 700;
          color: #E4E4E7;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }

        .mini-wallet-strip {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 9px;
          border-radius: 10px;
          background: linear-gradient(135deg, rgba(124, 58, 237, 0.14) 0%, rgba(24, 24, 27, 0.85) 100%);
          border: 1px solid rgba(139, 92, 246, 0.24);
          font-size: 8.5px;
        }

        .mini-wallet-left {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          color: #D4D4D8;
          font-weight: 600;
        }

        .mini-wallet-strip strong {
          color: #FFFFFF;
          font-weight: 800;
        }

        /* Phone 2: Spot Jimat styles */
        .mini-spot-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }

        .mini-spot-heading {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 10.5px;
          color: #FAFAFA;
        }

        .mini-spot-count {
          font-size: 7.5px;
          color: #A1A1AA;
          background: rgba(255, 255, 255, 0.06);
          padding: 1px 5px;
          border-radius: 999px;
        }

        .mini-spot-actions {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .mini-pill-ghost {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 7.8px;
          font-weight: 600;
          color: #D4D4D8;
          padding: 3px 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .mini-pill-white {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          font-size: 7.8px;
          font-weight: 700;
          color: #09090B;
          padding: 3px 8px;
          border-radius: 999px;
          background: #FFFFFF;
        }

        .mini-tabs-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 4px;
          padding: 3px;
          border-radius: 10px;
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.07);
        }

        .mini-tab {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 3px;
          padding: 4px 2px;
          border-radius: 7px;
          font-size: 7.8px;
          font-weight: 600;
          color: #71717A;
        }

        .mini-tab.active {
          background: rgba(255, 255, 255, 0.1);
          color: #FAFAFA;
        }

        .mini-search-row {
          display: flex;
          align-items: center;
          gap: 5px;
        }

        .mini-search-box {
          flex: 1;
          display: flex;
          align-items: center;
          gap: 5px;
          padding: 5px 8px;
          border-radius: 9px;
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.08);
          color: #71717A;
          font-size: 7.5px;
          min-width: 0;
        }

        .mini-search-box span {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .mini-filter-pill {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 5px 7px;
          border-radius: 9px;
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.08);
          color: #D4D4D8;
          font-size: 7.5px;
          font-weight: 600;
        }

        .mini-chip-row {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .mini-chip {
          padding: 3px 7px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.08);
          font-size: 7.4px;
          font-weight: 600;
          color: #A1A1AA;
        }

        .mini-chip.active {
          background: rgba(124, 58, 237, 0.24);
          border-color: rgba(167, 139, 250, 0.4);
          color: #EDE9FE;
        }

        .mini-spot-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
          flex: 1;
        }

        .mini-spot-card {
          background: #111115;
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 12px;
          padding: 8px 9px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .mini-spot-card-head {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 6px;
        }

        .mini-spot-name-col {
          min-width: 0;
          flex: 1;
        }

        .mini-spot-name {
          font-size: 8.6px;
          font-weight: 800;
          color: #FAFAFA;
          line-height: 1.2;
        }

        .mini-spot-campus {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 4px;
          font-size: 7px;
          color: #71717A;
          margin-top: 2px;
        }

        .mini-stars {
          display: inline-flex;
          align-items: center;
          gap: 1px;
          color: #FBBF24;
          font-weight: 700;
        }

        .mini-price-badge {
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 2px 6px;
          font-size: 8px;
          color: #FAFAFA;
          white-space: nowrap;
        }

        .mini-price-badge small {
          font-size: 6.5px;
          color: #A1A1AA;
        }

        .mini-spot-headline {
          font-size: 8px;
          font-weight: 700;
          color: #E4E4E7;
        }

        .mini-spot-desc {
          margin: 0;
          font-size: 7.2px;
          line-height: 1.35;
          color: #A1A1AA;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }

        .mini-spot-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 3px;
          margin-top: 1px;
        }

        .mini-spot-tag {
          font-size: 6.6px;
          font-weight: 600;
          color: #C4B5FD;
          background: rgba(124, 58, 237, 0.14);
          border: 1px solid rgba(139, 92, 246, 0.22);
          padding: 1.5px 5px;
          border-radius: 999px;
        }

        .mini-spot-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 3px;
          border-top: 1px solid rgba(255, 255, 255, 0.06);
          font-size: 7px;
          color: #71717A;
        }

        .mini-spot-author {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 145px;
        }

        .mini-spot-stats {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          color: #A1A1AA;
        }

        .mini-spot-stats span {
          display: inline-flex;
          align-items: center;
          gap: 2px;
        }

        /* Bottom Nav Bar with Elevated Scan QR Button */
        .mini-bottom-nav {
          margin-top: auto;
          padding-top: 6px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          align-items: end;
          text-align: center;
        }

        .mini-nav-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          font-size: 6.8px;
          font-weight: 600;
          color: #71717A;
        }

        .mini-nav-item.active {
          color: #FAFAFA;
        }

        .mini-nav-qr-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          margin-top: -14px;
        }

        .mini-nav-qr-btn {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          background: #FFFFFF;
          color: #09090B;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 4px 14px rgba(124, 58, 237, 0.45), 0 0 0 3px #09090B;
        }

        .mini-nav-qr-lbl {
          font-size: 6.6px;
          font-weight: 700;
          color: #D4D4D8;
        }

        /* Responsive Layout (zero horizontal overflow on mobile) */
        @media (max-width: 780px) {
          .dual-phone-section {
            padding: 3rem 1rem 3.5rem;
          }
          .dual-phone-stage {
            padding: 1.25rem 0 1.5rem;
          }
          .phone-ticks--tl,
          .phone-ticks--bl,
          .phone-ticks--tr {
            display: none;
          }
          .dual-phone-cluster {
            flex-direction: column;
            gap: 1.75rem;
          }
          .phone-tilt--left {
            transform: rotate(-2deg);
          }
          .phone-tilt--right {
            transform: rotate(2deg);
          }
          .iphone-frame {
            width: min(300px, calc(100vw - 2.5rem));
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .phone-tilt {
            transition: none;
          }
        }
      `}</style>
    </section>
  );
}
