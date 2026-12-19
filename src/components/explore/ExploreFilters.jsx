import React, { useState } from 'react';
import { Search, SlidersHorizontal, X, ChevronDown, ChevronUp, RotateCcw, MapPin, Navigation } from 'lucide-react';
import { LOCATION_PRESETS, MAP_CATEGORIES } from '../../config/mapConfig.js';

export const CATEGORIES = [
  { id: 'all', label: 'All Categories', chipLabel: 'All', color: null },
  ...MAP_CATEGORIES.map((c) => ({ id: c.id, label: c.label, chipLabel: c.label, color: c.color }))
];

const BUDGET_PRESETS = [
  { id: 'all', label: 'Any Budget' },
  { id: 'under10', label: '< RM 10 (Student Saver)' },
  { id: '10to20', label: 'RM 10 - 20 (Standard)' },
  { id: 'over20', label: '> RM 20 (Treat Day)' }
];

export default function ExploreFilters({
  searchQuery,
  onSearchChange,
  category,
  onCategoryChange,
  budgetPreset,
  onBudgetPresetChange,
  hasVoucher,
  onHasVoucherToggle,
  studyFriendly,
  onStudyFriendlyToggle,
  sortBy,
  onSortByChange,
  onResetFilters,
  totalResults,
  currentLocation = LOCATION_PRESETS[0],
  onLocationChange,
  onUseCurrentLocation,
  isLocating = false,
  onSearchLocation,
  isSearchingLocation = false,
  // Demo mode resets the location to the default preset; real users keep theirs.
  resetIncludesLocation = true
}) {
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');

  // Check if any non-default filter is applied
  const isFiltered =
    Boolean(searchQuery.trim()) ||
    category !== 'all' ||
    budgetPreset !== 'all' ||
    hasVoucher ||
    studyFriendly ||
    sortBy !== 'rating' ||
    (resetIncludesLocation && currentLocation?.id !== LOCATION_PRESETS[0].id);

  return (
    <div className="explore-filters-card card">
      {/* Top Search & Location Bar */}
      <div className="explore-filters-top-row" style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        {/* Search Box */}
        <div className="explore-search-box" style={{ flex: '1 1 240px', minWidth: 0 }}>
          <Search size={17} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search food, cafe, area..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search merchants"
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => onSearchChange('')}
              aria-label="Clear search query"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Location Switcher */}
        <div className="explore-location-switcher" style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flex: '1 1 200px', minWidth: 0, maxWidth: '100%' }}>
          <div className="filter-location-select-wrap" style={{ position: 'relative', flex: '1 1 140px', minWidth: 0 }}>
            <MapPin size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--primary-light)', pointerEvents: 'none' }} />
            <select
              className="form-control"
              style={{ paddingLeft: '2rem', width: '100%', minWidth: 0, minHeight: '44px', fontSize: '0.85rem', textOverflow: 'ellipsis' }}
              value={currentLocation ? (currentLocation.id || 'custom') : ''}
              onChange={(e) => {
                const found = LOCATION_PRESETS.find((p) => p.id === e.target.value);
                if (found && onLocationChange) {
                  onLocationChange(found);
                }
              }}
              aria-label="Select search location"
            >
              {!currentLocation && (
                <option value="" disabled>📍 Pick a campus area</option>
              )}
              {LOCATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  📍 {p.name}
                </option>
              ))}
              {currentLocation?.id === 'custom' && (
                <option value="custom">📍 {currentLocation.name || 'Custom / Current Location'}</option>
              )}
            </select>
          </div>

          {/* GPS Quick Geolocation Button */}
          {onUseCurrentLocation && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '44px', minWidth: '44px', padding: '0 0.85rem' }}
              onClick={() => onUseCurrentLocation()}
              disabled={isLocating}
              title="Use your real device location via browser GPS"
              aria-label="Use current GPS location"
            >
              <Navigation size={15} className={isLocating ? 'spin' : ''} />
              <span className="hide-mobile">{isLocating ? 'Locating...' : 'GPS'}</span>
            </button>
          )}
        </div>

        {/* Search any area (geocoded with OpenStreetMap Nominatim on submit) */}
        {onSearchLocation && (
          <form
            className="explore-location-search"
            style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', flex: '1 1 240px', minWidth: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (locationQuery.trim().length >= 2) onSearchLocation(locationQuery.trim());
            }}
            role="search"
          >
            <input
              type="text"
              className="form-control"
              style={{ minHeight: '44px', fontSize: '0.85rem', flex: 1, minWidth: 0 }}
              placeholder="Search area (e.g. Bangsar, USM)"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              aria-label="Search for a location"
              title="Location search by OpenStreetMap Nominatim"
            />
            <button
              type="submit"
              className="btn btn-secondary"
              style={{ minHeight: '44px', minWidth: '44px', padding: '0 0.85rem' }}
              disabled={isSearchingLocation || locationQuery.trim().length < 2}
              aria-label="Search location"
            >
              {isSearchingLocation ? <span className="explore-inline-spinner" aria-hidden="true" /> : <MapPin size={15} />}
              <span className="hide-mobile">{isSearchingLocation ? 'Finding...' : 'Go'}</span>
            </button>
          </form>
        )}

        {/* Mobile Toggle Button */}
        <button
          type="button"
          className="btn btn-secondary mobile-filter-toggle"
          style={{ minHeight: '44px' }}
          onClick={() => setIsMobilePanelOpen((prev) => !prev)}
          aria-expanded={isMobilePanelOpen}
        >
          <SlidersHorizontal size={16} />
          <span>Filters</span>
          {isMobilePanelOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {/* Category Filter Chips (Always visible on desktop & mobile: All, Coffee/Cafe, Restaurant, Mamak) */}
      <div className="explore-category-chips-bar no-scrollbar" role="group" aria-label="Filter map by category">
        {CATEGORIES.map((cat) => {
          const isActive = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`filter-chip explore-category-chip ${isActive ? 'active' : ''}`}
              onClick={() => onCategoryChange(isActive && cat.id !== 'all' ? 'all' : cat.id)}
              aria-pressed={isActive}
            >
              {cat.color && (
                <span
                  className="explore-category-dot"
                  style={{ backgroundColor: cat.color }}
                  aria-hidden="true"
                />
              )}
              <span>{cat.chipLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Main Filter Controls (Desktop visible, mobile collapsible) */}
      <div className={`explore-filters-body ${isMobilePanelOpen ? 'mobile-visible' : ''}`}>
        <div className="filters-grid-row">
          {/* Category Dropdown */}
          <div className="filter-item">
            <label className="filter-label" htmlFor="explore-category-select">
              Category
            </label>
            <select
              id="explore-category-select"
              className="form-control filter-select"
              value={category}
              onChange={(e) => onCategoryChange(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {/* Budget Presets */}
          <div className="filter-item">
            <label className="filter-label" htmlFor="explore-budget-select">
              Budget Range
            </label>
            <select
              id="explore-budget-select"
              className="form-control filter-select"
              value={budgetPreset}
              onChange={(e) => onBudgetPresetChange(e.target.value)}
            >
              {BUDGET_PRESETS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By */}
          <div className="filter-item">
            <label className="filter-label" htmlFor="explore-sort-select">
              Sort By
            </label>
            <select
              id="explore-sort-select"
              className="form-control filter-select"
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value)}
            >
              <option value="rating">Top Rated (★)</option>
              <option value="nearest">Nearest to Location</option>
              <option value="cheapest">Cheapest Listed (Min RM)</option>
            </select>
          </div>
        </div>

        {/* Quick Filter Toggle Chips & Results Count */}
        <div className="filters-chips-row">
          <div className="filter-chips-group">
            <button
              type="button"
              className={`filter-chip ${hasVoucher ? 'active' : ''}`}
              onClick={onHasVoucherToggle}
              aria-pressed={hasVoucher}
            >
              🎟️ Has Deals
            </button>

            <button
              type="button"
              className={`filter-chip ${studyFriendly ? 'active' : ''}`}
              onClick={onStudyFriendlyToggle}
              aria-pressed={studyFriendly}
            >
              💻 Study Friendly (WiFi + Desks)
            </button>
          </div>

          <div className="filter-summary-actions">
            <span className="results-count-text">
              Showing <strong>{totalResults}</strong> {totalResults === 1 ? 'venue' : 'venues'}
            </span>

            {isFiltered && (
              <button
                type="button"
                className="btn btn-secondary btn-sm reset-filters-btn"
                onClick={onResetFilters}
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
