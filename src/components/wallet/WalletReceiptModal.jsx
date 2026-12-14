import React from 'react';
import {
  X,
  CheckCircle2,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownLeft,
  PlusCircle,
  Copy,
  Check
} from 'lucide-react';
import { DEMO_WALLET, DEMO_WALLET_BADGE_TEXT } from '../../config/appConstants';
import { AnimatedModal } from '../AnimatedOverlay';
import { useCachedValue } from '../../hooks/useAnimatedPresence';

export default function WalletReceiptModal({ receipt, currentUserId, onClose }) {
  const [copied, setCopied] = React.useState(false);
  const isOpen = Boolean(receipt);
  const displayReceipt = useCachedValue(receipt, isOpen);

  if (!DEMO_WALLET || !displayReceipt) return null;

  const isTopUp = displayReceipt.type === 'topup';
  const isSender = !isTopUp && displayReceipt.senderId === currentUserId;
  const amountStr = `RM${Number(displayReceipt.amount || 0).toFixed(2)}`;

  const handleCopyRef = () => {
    if (navigator?.clipboard && displayReceipt.referenceCode) {
      navigator.clipboard.writeText(displayReceipt.referenceCode).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      backdropClassName="community-modal-backdrop"
      contentClassName="community-modal-content wallet-receipt-modal card"
      ariaLabel="KampusKash Demo Wallet Receipt"
      mobileVariant="sheet"
    >
        <div className="community-modal-header">
          <span className="wallet-demo-badge">
            <ShieldAlert size={13} />
            <span>{DEMO_WALLET_BADGE_TEXT}</span>
          </span>
          <button
            type="button"
            className="community-modal-close"
            onClick={onClose}
            aria-label="Close receipt"
          >
            <X size={20} />
          </button>
        </div>

        <div className="wallet-receipt-body">
          <div className="wallet-receipt-status-icon">
            <CheckCircle2 size={44} />
          </div>
          <div className="wallet-receipt-type-pill">
            {isTopUp ? (
              <>
                <PlusCircle size={13} /> Simulated Top Up Completed
              </>
            ) : isSender ? (
              <>
                <ArrowUpRight size={13} /> Transfer Sent
              </>
            ) : (
              <>
                <ArrowDownLeft size={13} /> Transfer Received
              </>
            )}
          </div>

          <h2 className="wallet-receipt-amount">
            {isSender ? `-${amountStr}` : `+${amountStr}`}
          </h2>

          <p className="wallet-receipt-note">{displayReceipt.note || 'Campus wallet transaction'}</p>

          <div className="wallet-receipt-details-card">
            <div className="receipt-detail-row">
              <span>Status</span>
              <strong className="receipt-status-completed">
                {String(displayReceipt.status || 'completed').toUpperCase()} (SIMULATED)
              </strong>
            </div>

            <div className="receipt-detail-row">
              <span>From</span>
              <strong>
                {displayReceipt.senderName}
                {displayReceipt.senderHandle && !isTopUp ? ` (@${displayReceipt.senderHandle})` : ''}
              </strong>
            </div>

            <div className="receipt-detail-row">
              <span>To</span>
              <strong>
                {displayReceipt.receiverName}
                {displayReceipt.receiverHandle ? ` (@${displayReceipt.receiverHandle})` : ''}
              </strong>
            </div>

            <div className="receipt-detail-row">
              <span>Date &amp; Time</span>
              <strong>
                {displayReceipt.createdAt
                  ? new Date(displayReceipt.createdAt).toLocaleString('en-MY', {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    })
                  : 'Just now'}
              </strong>
            </div>

            <div className="receipt-detail-row">
              <span>Reference Code</span>
              <button
                type="button"
                className="receipt-ref-copy-btn"
                onClick={handleCopyRef}
                title="Copy reference code"
              >
                <code>{displayReceipt.referenceCode || displayReceipt.id}</code>
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            </div>

            <div className="receipt-detail-row">
              <span>Idempotency Key</span>
              <code className="receipt-idem-code">{displayReceipt.idempotencyKey || 'verified'}</code>
            </div>
          </div>

          <div className="wallet-receipt-simulation-disclaimer">
            Simulated transaction for KampusKash demonstration only. No real money or bank account was debited.
          </div>
        </div>

        <div className="community-modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose} style={{ width: '100%' }}>
            Done
          </button>
        </div>
    </AnimatedModal>
  );
}

