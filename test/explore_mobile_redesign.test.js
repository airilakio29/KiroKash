import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('1. ExploreView provides top-level Nearby (List/Map) & Deals segmented tabs on mobile while keeping desktop split layout', () => {
  const exploreView = read('src/views/ExploreView.jsx');
  const css = read('src/index.css');

  // Top segmented control with Nearby + Deals (count) and List/Map toggle
  assert.ok(exploreView.includes('className="explore-mobile-tabs-bar"'));
  assert.ok(exploreView.includes('className="explore-segmented-tabs"'));
  assert.ok(exploreView.includes('<span>Nearby</span>'));
  assert.ok(exploreView.includes('<span>Deals</span>') && exploreView.includes('({vouchers.length})'));
  assert.ok(exploreView.includes('className="explore-view-toggle"'));
  assert.ok(exploreView.includes('<span>List</span>') && exploreView.includes('<span>Map</span>'));

  // Smooth tab panel transition
  assert.ok(exploreView.includes('className="explore-tab-panel"'));
  assert.ok(css.includes('@keyframes exploreTabFadeIn'));

  // Desktop split layout preserved on >= 1025px
  assert.ok(exploreView.includes("window.matchMedia('(min-width: 1025px)')"));
  assert.ok(exploreView.includes('className="explore-split-layout"'));
});

test('2. Mobile Explore removes box-in-box nesting, uses single footer attribution, and adds bottom clearance', () => {
  const exploreView = read('src/views/ExploreView.jsx');
  const css = read('src/index.css');

  // Flattened mobile outer containers + generous pb-28 (7rem) bottom clearance
  assert.ok(css.includes('padding-bottom: 7rem;'));
  assert.ok(css.includes('.vouchers-outer-card') && css.includes('background: transparent !important;'));
  assert.ok(exploreView.includes('className="explore-mobile-list-stage"'));
  assert.ok(exploreView.includes('className="explore-attribution-footer"'));
  // Single compact attribution footer rendered via helper
  assert.ok(exploreView.includes('const renderAttributionFooter = () => ('));
});

test('3. ExploreMap removes floating Leaflet popups and uses bottom-anchored Google Maps / Grab style Preview Card', () => {
  const mapCode = read('src/components/explore/ExploreMap.jsx');
  const css = read('src/index.css');

  // No floating Leaflet popup bound to markers
  assert.ok(!mapCode.includes('marker.bindPopup'), 'Floating Leaflet popup must be removed');
  assert.ok(!mapCode.includes('.openPopup()'), 'Must not open floating Leaflet popups');

  // Top-right zoom control & top-left My Location pill
  assert.ok(mapCode.includes("L.control.zoom({ position: 'topright' })"));
  assert.ok(mapCode.includes('My Location'));

  // Generous mobile height (55dvh / min-height 380px) & rounded corners
  assert.ok(css.includes('height: 55dvh;') && css.includes('min-height: 380px;'));
  assert.ok(css.includes('border-radius: 16px;') && css.includes('overflow: hidden;'));

  // Bottom-anchored preview card with dismiss X, Details, and + Expense buttons
  assert.ok(mapCode.includes('className="explore-map-preview-card"'));
  assert.ok(mapCode.includes('aria-label="Dismiss map preview"'));
  assert.ok(mapCode.includes('<span>Details</span>'));
  assert.ok(mapCode.includes('<span>+ Expense</span>'));
  assert.ok(css.includes('.explore-map-preview-card[data-state="open"]'));
});

test('4. Nearby CafeCard is streamlined to 3 clean rows and Food Budget notice appears once as dismissible banner', () => {
  const cardCode = read('src/components/explore/CafeCard.jsx');
  const exploreView = read('src/views/ExploreView.jsx');
  const css = read('src/index.css');

  // Repeated budget box, robotic description, and OSM technical badges removed from CafeCard
  assert.ok(!cardCode.includes('No Food budget set'), 'Budget notice must NOT repeat inside CafeCard');
  assert.ok(!cardCode.includes('cafe.shortDescription'), 'Boilerplate description must be removed from CafeCard');
  assert.ok(!cardCode.includes('OSM Verified'), 'OSM Verified badge must be removed from CafeCard');
  assert.ok(!cardCode.includes('OpenStreetMap'), 'OpenStreetMap badge must be removed from CafeCard');

  // Single dismissible banner in ExploreView
  assert.ok(exploreView.includes('className="explore-budget-banner"'));
  assert.ok(exploreView.includes('No Food budget set'));
  assert.ok(exploreView.includes('Set in Budgets'));
  assert.ok(exploreView.includes('setIsBudgetBannerDismissed(true)'));

  // 3-row card anatomy: Name + Distance, Category/Area/Budget, 2-col side-by-side buttons
  assert.ok(cardCode.includes('className="cafe-card-row-1"') && cardCode.includes('cafe-distance-pill'));
  assert.ok(cardCode.includes('className="cafe-card-row-2"') && cardCode.includes('Budget: N/A'));
  assert.ok(cardCode.includes('cafe-card-actions-grid'));
  assert.ok(cardCode.includes('View Details') && cardCode.includes('+ Expense'));
  assert.ok(css.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'));
});

test('5. Deals Near You uses single-row filter pills, compact cards, 2-line clamped T&Cs, and modal sheet', () => {
  const vouchersCode = read('src/components/explore/VouchersSection.jsx');
  const css = read('src/index.css');

  // Single-row segmented filter pills with concise labels
  assert.ok(vouchersCode.includes('vouchers-filter-tabs no-scrollbar'));
  assert.ok(vouchersCode.includes('All ({vouchers.length})'));
  assert.ok(vouchersCode.includes('Active ({activeCount})'));
  assert.ok(vouchersCode.includes('Saved ({savedCount})'));
  assert.ok(css.includes('flex-wrap: nowrap;') && css.includes('overflow-x: auto;'));

  // 2-line clamped terms + "View terms & source →" bottom sheet trigger
  assert.ok(vouchersCode.includes('voucher-terms-clamped'));
  assert.ok(vouchersCode.includes('View terms &amp; source →'));
  assert.ok(vouchersCode.includes('<AnimatedModal'));
  assert.ok(css.includes('-webkit-line-clamp: 2;'));

  // 44px touch targets & active scale(0.98) press feedback
  assert.ok(css.includes('min-height: 44px;'));
  assert.ok(css.includes('transform: scale(0.98) !important;'));
});
