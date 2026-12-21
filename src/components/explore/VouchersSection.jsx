import React, { useState, useEffect } from 'react';
import {
  Ticket,
  Copy,
  Check,
  Bookmark,
  BookmarkCheck,
  Clock,
  Sparkles,
  ExternalLink,
  X,
  MapPin
} from 'lucide-react';
import { formatDealExpiry } from '../../services/exploreCrawlerService';
import ExploreLoader, { SkeletonLine } from './ExploreLoader';
import { AnimatedModal } from '../AnimatedOverlay';
import { useCachedValue } from '../../hooks/useAnimatedPresence';

const DEALS_PAGE_SIZE = 15;

export default function VouchersSection({
  vouchers = [],
  savedVoucherIds = [],
  onCopyCode,
  onToggleSave,
  onSelectCafe,
  copiedCode,
  isLoading = false,
  hasMoreRemote = false,
  isLoadingMore = false,
  onLoadMore,
  title = 'Campus Student Vouchers & Perks',
  subtitle = 'Exclusive cafe discounts, buy-1-free-1 deals, and cashback perks for student budgets in Ipoh.',
  hideSectionHeader = false
}) {
  const [filterTab, setFilterTab] = useState('all'); // 'all', 'active', 'saved'
  const [visibleCount, setVisibleCount] = useState(DEALS_PAGE_SIZE);
  const [termsModalVoucher, setTermsModalVoucher] = useState(null);
  const activeModalVoucher = useCachedValue(termsModalVoucher, Boolean(termsModalVoucher));

  useEffect(() => {
    setVisibleCount(DEALS_PAGE_SIZE);
  }, [filterTab]);

  const activeCount = vouchers.filter((v) => v.status !== 'expired').length;
  const savedCount = savedVoucherIds.length;

  const displayedVouchers = vouchers.filter((v) => {
    if (filterTab === 'saved') {
      return savedVoucherIds.includes(v.id);
    }
    if (filterTab === 'active') {
      return v.status !== 'expired';
    }
    return true;
  });

  const paginatedVouchers = displayedVouchers.slice(0, visibleCount);
  const hasMoreDeals = displayedVouchers.length > visibleCount || (filterTab !== 'saved' && hasMoreRemote);

  const handleLoadMoreDealsClick = () => {
    if (displayedVouchers.length > visibleCount) {
      setVisibleCount((prev) => prev + DEALS_PAGE_SIZE);
      return;
    }
    if (hasMoreRemote && typeof onLoadMore === 'function') {
      onLoadMore();
      setVisibleCount((prev) => prev + DEALS_PAGE_SIZE);
    }
  };

  return (
    <section className="explore-vouchers-section" aria-labelledby="vouchers-heading">
      <div className="card vouchers-outer-card">
        {/* Section Header & Single-Row Filter Pills */}
        <div className={`vouchers-header-row ${hideSectionHeader ? 'compact-header-only-tabs' : ''}`}>
          {!hideSectionHeader && (
            <div className="vouchers-header-text">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                <Sparkles size={17} color="var(--gold-sparkle)" />
                <h3
                  id="vouchers-heading"
                  style={{ fontFamily: 'Plus Jakarta Sans', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)', margin: 0 }}
                >
                  {title}
                </h3>
              </div>
              <p className="vouchers-subtitle-text">{subtitle}</p>
            </div>
          )}

          {/* Single-Row Segmented Filter Pills (never wraps onto 2 lines) */}
          <div className="vouchers-filter-tabs no-scrollbar" role="tablist" aria-label="Filter deals">
            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'all'}
              className={`voucher-tab-btn ${filterTab === 'all' ? 'active' : ''}`}
              onClick={() => setFilterTab('all')}
            >
              All ({vouchers.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'active'}
              className={`voucher-tab-btn ${filterTab === 'active' ? 'active' : ''}`}
              onClick={() => setFilterTab('active')}
            >
              Active ({activeCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterTab === 'saved'}
              className={`voucher-tab-btn ${filterTab === 'saved' ? 'active' : ''}`}
              onClick={() => setFilterTab('saved')}
            >
              <Bookmark size={13} />
              <span>Saved ({savedCount})</span>
            </button>
          </div>
        </div>

        {/* Loading, Empty, or Compact Deals Feed */}
        {isLoading && vouchers.length === 0 ? (
          <div style={{ padding: '0.75rem 0 0.5rem' }}>
            <ExploreLoader
              icon={Ticket}
              messages={['Checking restaurant websites for current deals', 'Reading promotion pages', 'Matching deals to outlets near you']}
              intervalMs={5000}
            />
            <div className="vouchers-grid" style={{ marginTop: '0.75rem' }} aria-hidden="true">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="explore-skeleton-card" style={{ animationDelay: `${idx * 0.12}s`, minHeight: '132px' }}>
                  <SkeletonLine width="42%" height={12} />
                  <SkeletonLine width="32%" height={20} />
                  <SkeletonLine width="85%" height={14} />
                  <SkeletonLine width="68%" />
                </div>
              ))}
            </div>
          </div>
        ) : displayedVouchers.length === 0 ? (
          <div className="explore-empty-state" style={{ padding: '2.25rem 1rem' }}>
            <Ticket size={34} color="var(--primary-light)" style={{ opacity: 0.5, marginBottom: '0.4rem' }} />
            <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: '0 0 0.25rem' }}>
              {filterTab === 'saved' ? 'No Saved Deals Yet' : 'No Deals Available'}
            </h4>
            <p style={{ fontSize: '0.84rem', margin: 0 }}>
              {filterTab === 'saved'
                ? 'Tap the bookmark icon on any deal to save it for your next visit.'
                : 'Check back soon for new student deals and promotions.'}
            </p>
          </div>
        ) : (
          <>
            <div className="vouchers-grid">
              {paginatedVouchers.map((voucher) => {
              const isSaved = savedVoucherIds.includes(voucher.id);
              const isExpired = voucher.status === 'expired';
              const isExpiringSoon = voucher.status === 'expiring_soon';
              const isCopied = copiedCode === voucher.code;
              const termsText = voucher.description || voucher.terms || '';
              const hasMoreInfo = Boolean(termsText || voucher.sourceName || voucher.sourceUrl);

              return (
                <article
                  key={voucher.id}
                  className={`voucher-card voucher-card-compact ${isExpired ? 'expired-voucher' : ''}`}
                >
                  {/* Top Row: Brand & Outlet Status on left + Bookmark button on right */}
                  <div className="voucher-card-top">
                    {voucher.cafeId ? (
                      <button
                        type="button"
                        className="voucher-cafe-link"
                        onClick={() => onSelectCafe && onSelectCafe(voucher.cafeId)}
                        title={`Find ${voucher.cafeName} on map`}
                      >
                        <MapPin size={12} style={{ flexShrink: 0 }} />
                        <span className="voucher-brand-truncate">
                          {voucher.cafeName}
                          {voucher.nearestOutletKm != null ? ` · ${voucher.nearestOutletKm} km` : ''}
                        </span>
                      </button>
                    ) : (
                      <span
                        className="voucher-cafe-link voucher-cafe-link-static"
                        title="No outlet of this brand found on the map near you"
                      >
                        <span className="voucher-brand-truncate">
                          {voucher.brand || voucher.cafeName} · No outlet nearby
                        </span>
                      </span>
                    )}

                    <button
                      type="button"
                      className={`voucher-save-btn pressable ${isSaved ? 'saved' : ''}`}
                      onClick={() => onToggleSave && onToggleSave(voucher.id)}
                      title={isSaved ? 'Remove from saved' : 'Save deal to wallet'}
                      aria-label={isSaved ? 'Remove deal from saved' : 'Save deal'}
                    >
                      {isSaved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
                    </button>
                  </div>

                  {/* Middle: Vibrant Promo Badge + Bold Deal Title */}
                  <div className="voucher-discount-badge-row">
                    <span className={`voucher-value-badge ${isExpiringSoon ? 'expiring' : isExpired ? 'muted' : 'active'}`}>
                      {voucher.discountValue}
                    </span>
                    {voucher.minSpend != null && (
                      <span className="voucher-min-spend">
                        Min RM {Number(voucher.minSpend).toFixed(0)}
                      </span>
                    )}
                  </div>

                  <h4 className="voucher-title">{voucher.title}</h4>

                  {/* Truncated Terms (max 2 lines) + subtle modal trigger */}
                  {termsText && (
                    <p className="voucher-terms voucher-terms-clamped">{termsText}</p>
                  )}

                  {hasMoreInfo && (
                    <button
                      type="button"
                      className="voucher-terms-toggle"
                      onClick={() => setTermsModalVoucher(voucher)}
                    >
                      View terms &amp; source →
                    </button>
                  )}

                  {/* Footer: Promo Code / Action & Expiry */}
                  <div className="voucher-card-footer">
                    {voucher.code ? (
                      <div className="voucher-code-wrapper">
                        <span className="voucher-code-text">{voucher.code}</span>
                        <button
                          type="button"
                          className={`voucher-copy-btn pressable ${isCopied ? 'copied' : ''}`}
                          onClick={() => onCopyCode && onCopyCode(voucher.code)}
                          disabled={isExpired}
                          aria-label={`Copy code ${voucher.code}`}
                          title="Copy code to clipboard"
                        >
                          {isCopied ? (
                            <>
                              <Check size={12} /> Copied
                            </>
                          ) : (
                            <>
                              <Copy size={12} /> Copy
                            </>
                          )}
                        </button>
                      </div>
                    ) : voucher.sourceUrl ? (
                      <a
                        href={voucher.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm voucher-view-link-btn"
                      >
                        <span>View deal</span>
                        <ExternalLink size={12} />
                      </a>
                    ) : (
                      <span className="voucher-no-code-tag">No code needed</span>
                    )}

                    <div className={`voucher-expiry-label ${isExpiringSoon ? 'expiring' : isExpired ? 'expired' : ''}`}>
                      <Clock size={12} />
                      <span>{formatDealExpiry(voucher)}</span>
                    </div>
                  </div>
                </article>
              );
            })}
            </div>
            {hasMoreDeals && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm explore-load-more-btn"
                  onClick={handleLoadMoreDealsClick}
                  disabled={isLoadingMore}
                  style={{ minHeight: '44px', width: '100%', maxWidth: '320px' }}
                >
                  {isLoadingMore
                    ? 'Loading more deals...'
                    : displayedVouchers.length > visibleCount
                      ? `Load more deals (${displayedVouchers.length - visibleCount} more)`
                      : 'Load more deals'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Clean Bottom Sheet / Modal for Full Deal Terms & Official Source */}
      <AnimatedModal
        isOpen={Boolean(termsModalVoucher)}
        onClose={() => setTermsModalVoucher(null)}
        contentClassName="modal-content deal-terms-modal"
        contentStyle={{ maxWidth: '480px', maxHeight: '85vh', overflowY: 'auto' }}
        mobileVariant="sheet"
      >
        {activeModalVoucher && (
          <div className="deal-terms-sheet">
            <div className="deal-terms-sheet-header">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.35rem' }}>
                  <span
                    className={`voucher-value-badge ${
                      activeModalVoucher.status === 'expiring_soon'
                        ? 'expiring'
                        : activeModalVoucher.status === 'expired'
                          ? 'muted'
                          : 'active'
                    }`}
                  >
                    {activeModalVoucher.discountValue}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {activeModalVoucher.cafeName || activeModalVoucher.brand}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {activeModalVoucher.title}
                </h3>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-icon"
                onClick={() => setTermsModalVoucher(null)}
                aria-label="Close deal terms"
              >
                <X size={18} />
              </button>
            </div>

            <div className="deal-terms-sheet-body">
              {(activeModalVoucher.description || activeModalVoucher.terms) && (
                <div className="deal-terms-block">
                  <div className="deal-terms-label">Terms &amp; Conditions</div>
                  <p className="deal-terms-full-text">
                    {activeModalVoucher.description || activeModalVoucher.terms}
                  </p>
                  {activeModalVoucher.terms &&
                    activeModalVoucher.description &&
                    activeModalVoucher.terms !== activeModalVoucher.description && (
                      <p className="deal-terms-full-text" style={{ marginTop: '0.45rem' }}>
                        {activeModalVoucher.terms}
                      </p>
                    )}
                </div>
              )}

              <div className="deal-terms-meta-grid">
                <div className="deal-terms-meta-cell">
                  <span className="deal-terms-label">Validity</span>
                  <strong>{formatDealExpiry(activeModalVoucher)}</strong>
                </div>
                {activeModalVoucher.minSpend != null && (
                  <div className="deal-terms-meta-cell">
                    <span className="deal-terms-label">Min Spend</span>
                    <strong>RM {Number(activeModalVoucher.minSpend).toFixed(2)}</strong>
                  </div>
                )}
                {activeModalVoucher.sourceName && (
                  <div className="deal-terms-meta-cell">
                    <span className="deal-terms-label">Source</span>
                    <strong>{activeModalVoucher.sourceName}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="deal-terms-sheet-actions">
              {activeModalVoucher.code && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, minHeight: '44px' }}
                  onClick={() => onCopyCode && onCopyCode(activeModalVoucher.code)}
                  disabled={activeModalVoucher.status === 'expired'}
                >
                  {copiedCode === activeModalVoucher.code ? <Check size={15} /> : <Copy size={15} />}
                  <span>
                    {copiedCode === activeModalVoucher.code
                      ? `Copied ${activeModalVoucher.code}`
                      : `Copy Code (${activeModalVoucher.code})`}
                  </span>
                </button>
              )}

              {activeModalVoucher.sourceUrl && (
                <a
                  href={activeModalVoucher.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ flex: 1, minHeight: '44px', textDecoration: 'none' }}
                >
                  <span>Official Source</span>
                  <ExternalLink size={14} />
                </a>
              )}

              {activeModalVoucher.cafeId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1, minHeight: '44px' }}
                  onClick={() => {
                    const id = activeModalVoucher.cafeId;
                    setTermsModalVoucher(null);
                    if (onSelectCafe) onSelectCafe(id);
                  }}
                >
                  <MapPin size={14} />
                  <span>Show on Map</span>
                </button>
              )}
            </div>
          </div>
        )}
      </AnimatedModal>
    </section>
  );
}
