import React, { useEffect, useRef } from 'react';
import { Star, Wifi, BookOpen, Ticket, PlusCircle, MapPin } from 'lucide-react';
import { dealAppliesToPlace } from '../../services/exploreCrawlerService';

const CafeCard = React.memo(function CafeCard({
  cafe,
  isSelected,
  onSelect,
  onOpenDetails,
  onAddToExpenses,
  vouchers = [],
  foodBudgetStatus = null
}) {
  const cardRef = useRef(null);

  // Auto scroll card into view when selected from the map (desktop split layout)
  useEffect(() => {
    if (isSelected && cardRef.current) {
      cardRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      });
    }
  }, [isSelected]);

  const cafeVouchers = vouchers.filter((v) => dealAppliesToPlace(v, cafe) && v.status !== 'expired');
  const hasVoucher = cafeVouchers.length > 0;
  const isPartner = Boolean(cafe.isPartner);

  const isBudgetSet = Boolean(foodBudgetStatus?.hasBudget);
  const remainingFood = isBudgetSet ? foodBudgetStatus.remaining : null;
  const hasBudgetListed = cafe.minBudget != null;

  const budgetFitClass = (() => {
    if (!isBudgetSet || !hasBudgetListed) return '';
    if (remainingFood >= (cafe.maxBudget || cafe.minBudget)) return 'budget-fit-ok';
    if (remainingFood >= cafe.minBudget) return 'budget-fit-tight';
    return 'budget-fit-over';
  })();

  const budgetText = hasBudgetListed
    ? `RM ${cafe.minBudget}${cafe.maxBudget != null ? `–${cafe.maxBudget}` : '+'}`
    : 'Budget: N/A';

  return (
    <article
      ref={cardRef}
      className={`cafe-card cafe-card-compact ${isSelected ? 'selected' : ''} ${isPartner ? 'card-partner' : ''}`}
      onClick={() => onSelect && onSelect(cafe.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onSelect) onSelect(cafe.id);
        }
      }}
      aria-label={`${cafe.name}${cafe.area ? ` in ${cafe.area}` : ''}`}
    >
      {/* Row 1: Bold Venue Name + Distance Pill */}
      <div className="cafe-card-row-1">
        <h4 className="cafe-name">{cafe.name}</h4>
        {cafe.distanceKm != null ? (
          <span className="cafe-distance-pill" title="Distance from active location">
            {cafe.distanceKm} km
          </span>
        ) : cafe.rating != null ? (
          <span className="cafe-rating-badge">
            <Star size={12} fill="#FBBF24" color="#FBBF24" />
            <span>{cafe.rating.toFixed(1)}</span>
          </span>
        ) : null}
      </div>

      {/* Row 2: Compact Metadata — Category + Area + Budget (+ optional rating/deal/study chips) */}
      <div className="cafe-card-row-2">
        {cafe.category && <span className="cafe-category-tag">{cafe.category}</span>}
        {cafe.area && (
          <span className="cafe-meta-item">
            <MapPin size={11} />
            <span>{cafe.area}</span>
          </span>
        )}
        <span className={`cafe-meta-budget ${hasBudgetListed ? 'has-budget' : 'no-budget'} ${budgetFitClass}`}>
          {budgetText}
        </span>
        {cafe.distanceKm != null && cafe.rating != null && (
          <span className="cafe-meta-rating">
            <Star size={11} fill="#FBBF24" color="#FBBF24" />
            <span>{cafe.rating.toFixed(1)}</span>
          </span>
        )}
        {hasVoucher && (
          <span className="cafe-voucher-tag">
            <Ticket size={11} /> {cafeVouchers[0].discountValue}
          </span>
        )}
        {cafe.hasWifi && (
          <span className="amenity-chip" title="WiFi available">
            <Wifi size={11} /> WiFi
          </span>
        )}
        {cafe.hasStudySeating && (
          <span className="amenity-chip" title="Study seating available">
            <BookOpen size={11} /> Study
          </span>
        )}
      </div>

      {/* Row 3: Two Equal-Width Side-by-Side Buttons (44px min touch target) */}
      <div className="cafe-card-actions cafe-card-actions-grid">
        <button
          type="button"
          className="btn btn-secondary cafe-card-btn-details"
          onClick={(e) => {
            e.stopPropagation();
            if (onOpenDetails) onOpenDetails(cafe);
          }}
          aria-label={`View full details of ${cafe.name}`}
        >
          <span>View Details</span>
        </button>

        <button
          type="button"
          className="btn btn-primary cafe-card-btn-expense add-expense-quick-btn"
          onClick={(e) => {
            e.stopPropagation();
            if (onAddToExpenses) onAddToExpenses(cafe);
          }}
          title={`Log expense at ${cafe.name}`}
          aria-label={`Add ${cafe.name} to expenses`}
        >
          <PlusCircle size={14} />
          <span>+ Expense</span>
        </button>
      </div>
    </article>
  );
});

export default CafeCard;
