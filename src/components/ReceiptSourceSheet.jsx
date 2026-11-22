import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Image as ImageIcon, X } from 'lucide-react';

/**
 * Lets the user pick where a receipt photo comes from: the camera or the
 * photo gallery. Devices without a touch screen only get the upload option,
 * because the camera input falls back to a plain file picker there.
 */
export default function ReceiptSourceSheet({ isOpen, onTakePhoto, onChooseFromGallery, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasCamera = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(any-pointer: coarse)').matches;

  const markup = (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="receipt-source-title">
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '400px', width: '92%', padding: '1.35rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
          <h3
            id="receipt-source-title"
            style={{ fontFamily: 'Plus Jakarta Sans', fontSize: '1.1rem', fontWeight: 700, margin: 0, color: 'var(--text-main)' }}
          >
            Scan a receipt
          </h3>
          <button type="button" onClick={onClose} className="btn btn-secondary btn-icon" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {hasCamera && (
            <button
              type="button"
              onClick={onTakePhoto}
              className="btn btn-primary"
              style={{ minHeight: '48px', justifyContent: 'center' }}
            >
              <Camera size={17} /> Take photo
            </button>
          )}
          <button
            type="button"
            onClick={onChooseFromGallery}
            className={hasCamera ? 'btn btn-secondary' : 'btn btn-primary'}
            style={{ minHeight: '48px', justifyContent: 'center' }}
          >
            <ImageIcon size={17} /> {hasCamera ? 'Choose from gallery' : 'Upload receipt photo'}
          </button>
        </div>

        <p style={{ fontSize: '0.78rem', lineHeight: 1.5, color: 'var(--text-muted)', margin: '0.9rem 0 0' }}>
          The photo is sent to our AI provider, Groq (USA), to read the shop name, total and date.
          KampusKash doesn't store it, and you can edit everything before saving.
        </p>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(markup, document.body);
  }
  return markup;
}
