import React, { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { submitDealSuggestion, validateDealSuggestion } from '../../services/exploreCrawlerService';
import { AnimatedModal } from '../AnimatedOverlay';
import { useCachedValue } from '../../hooks/useAnimatedPresence';

const EMPTY_FORM = { title: '', discountValue: '', terms: '', code: '', expiryDate: '', sourceUrl: '' };

/**
 * Lets a signed-in user suggest a deal for a place. Suggestions are saved as
 * "pending" in Firestore (dealSubmissions) and only appear in Explore after
 * they are reviewed and set to "approved".
 */
export default function DealSuggestionModal({ place, userId, isOpen, onClose, onSubmitted }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeOpen = Boolean(isOpen && place);
  const displayPlace = useCachedValue(place, activeOpen);

  // The parent passes key={place.id}, so the form starts empty for each place.
  if (!displayPlace) return null;

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    const validationError = validateDealSuggestion(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setIsSubmitting(true);
    try {
      await submitDealSuggestion({ userId, place: displayPlace, form });
      onSubmitted?.();
      onClose();
    } catch (err) {
      setError(err?.code === 'permission-denied'
        ? 'Could not save your suggestion. Please check the fields and try again.'
        : (err?.message || 'Could not save your suggestion.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <AnimatedModal
      isOpen={activeOpen}
      onClose={onClose}
      ariaLabelledBy="deal-suggest-title"
      contentStyle={{ maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto' }}
      mobileVariant="sheet"
    >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
          <h3 id="deal-suggest-title" style={{ fontFamily: 'Plus Jakarta Sans', fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Suggest a deal at {displayPlace.name}
          </h3>
          <button onClick={onClose} className="btn btn-secondary btn-icon" aria-label="Close" type="button">
            <X size={18} />
          </button>
        </div>
        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Suggestions are reviewed before other students can see them. Only share deals the shop offers publicly.
        </p>

        {error && (
          <div style={{ background: 'var(--expense-bg)', color: 'var(--expense)', padding: '0.65rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', marginBottom: '1rem' }} role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="deal-title">Deal title</label>
            <input id="deal-title" className="form-control" maxLength={100} required value={form.title} onChange={update('title')} placeholder="e.g. Student lunch set with free drink" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="deal-value">Discount</label>
            <input id="deal-value" className="form-control" maxLength={40} required value={form.discountValue} onChange={update('discountValue')} placeholder="e.g. 20% OFF, RM 2 OFF, BUY 1 FREE 1" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="deal-terms">Terms (optional)</label>
            <textarea id="deal-terms" className="form-control" maxLength={600} rows={3} value={form.terms} onChange={update('terms')} placeholder="e.g. Show student ID, weekdays 2–5 PM, dine-in only" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="deal-code">Promo code (optional)</label>
              <input id="deal-code" className="form-control" maxLength={30} value={form.code} onChange={update('code')} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="deal-expiry">Valid until (optional)</label>
              <input id="deal-expiry" type="date" className="form-control" min={today} value={form.expiryDate} onChange={update('expiryDate')} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="deal-source">Link to the offer (optional)</label>
            <input id="deal-source" type="url" className="form-control" maxLength={300} value={form.sourceUrl} onChange={update('sourceUrl')} placeholder="https://..." />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 size={14} className="spin" /> Sending…</> : 'Send for review'}
            </button>
          </div>
        </form>
    </AnimatedModal>
  );
}
