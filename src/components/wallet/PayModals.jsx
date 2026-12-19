import React from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Share2,
  PlusCircle
} from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { AnimatedModal } from '../AnimatedOverlay';
import {
  DEMO_WALLET_BADGE_TEXT,
  WALLET_DAILY_LIMIT,
  DEMO_TOPUP_SOURCES
} from '../../config/appConstants';
import { KAMPUSKASH_ACCOUNT_ID } from '../../services/accountService';

export const PayFlowModal = React.memo(function PayFlowModal({
  flowStep,
  setFlowStep,
  selectedRecipient,
  transferAmount,
  transferNote,
  selectedSourceAccountId,
  wallet,
  accounts,
  flowError,
  handleProceedToPin,
  handlePinSubmit,
  newPinInput,
  setNewPinInput,
  confirmPinInput,
  setConfirmPinInput,
  pinInput,
  setPinInput,
  isProcessing,
  completedReceipt,
  receiptCopied,
  setReceiptCopied,
  showSuccess,
  handleDone
}) {
  return (
    <AnimatedModal
      isOpen={flowStep !== 'none'}
      onClose={() => {
        if (flowStep !== 'pin') setFlowStep('none');
      }}
      backdropClassName="pay-modal-backdrop"
      contentClassName="pay-modal-content card"
      mobileVariant="sheet"
      ariaLabel="Payment confirmation"
    >
      {/* Step: Review */}
      {flowStep === 'review' && selectedRecipient && (
        <div className="pay-review-box">
          <div className="pay-modal-header">
            <h3>Confirm Payment</h3>
            <button type="button" className="btn-icon" onClick={() => setFlowStep('none')} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <div className="pay-demo-badge-pill">
            <ShieldCheck size={13} />
            <span>{DEMO_WALLET_BADGE_TEXT}</span>
          </div>

          <div className="pay-review-recipient-card">
            <UserAvatar
              avatar={selectedRecipient.avatarId || selectedRecipient.avatar || 'cat'}
              name={selectedRecipient.name || selectedRecipient.displayName}
              size={46}
            />
            <div>
              <strong>{selectedRecipient.name || selectedRecipient.displayName}</strong>
              <div className="pay-recipient-handle">@{selectedRecipient.handle}</div>
            </div>
          </div>

          <div className="pay-review-amount-display">
            <span className="pay-currency">RM</span>
            <span className="pay-amount-value">{Number(transferAmount || 0).toFixed(2)}</span>
          </div>

          {transferNote && (
            <div className="pay-review-note">
              <strong>Note:</strong> &ldquo;{transferNote}&rdquo;
            </div>
          )}

          <div className="pay-review-source-row">
            <span>Source Account:</span>
            <strong>
              {selectedSourceAccountId === KAMPUSKASH_ACCOUNT_ID
                ? `KampusKash Demo (RM ${Number(wallet?.balance ?? 0).toFixed(2)})`
                : accounts.find((a) => a.accountId === selectedSourceAccountId)?.accountName || 'Selected Account'}
            </strong>
          </div>

          {flowError && <div className="pay-error-banner">{flowError}</div>}

          <div className="pay-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setFlowStep('none')}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleProceedToPin}>
              Confirm &amp; Enter PIN
            </button>
          </div>
        </div>
      )}

      {/* Step: PIN Entry */}
      {flowStep === 'pin' && (
        <form onSubmit={handlePinSubmit} className="pay-pin-box">
          <div className="pay-modal-header">
            <h3>{wallet?.hasPin ? 'Enter 4-Digit Demo PIN' : 'Set Your 4-Digit Demo PIN'}</h3>
            <button type="button" className="btn-icon" onClick={() => setFlowStep('review')} aria-label="Close">
              <X size={18} />
            </button>
          </div>

          <p className="pay-pin-desc">
            {wallet?.hasPin
              ? 'Enter your simulated 4-digit PIN to authenticate this demo transfer.'
              : 'Choose a 4-digit demo PIN for simulated transfers. It will be stored hashed securely.'}
          </p>

          {!wallet?.hasPin ? (
            <div className="pay-pin-inputs-group">
              <div>
                <label className="form-label">New 4-Digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  className="form-control pay-pin-field"
                  placeholder="••••"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  autoFocus
                  required
                />
              </div>
              <div>
                <label className="form-label">Confirm PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  className="form-control pay-pin-field"
                  placeholder="••••"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  required
                />
              </div>
            </div>
          ) : (
            <div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="form-control pay-pin-field large"
                placeholder="••••"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                autoFocus
                required
              />
              <div className="pay-pin-hint">Pitch shortcut: test accounts default PIN is 1234</div>
            </div>
          )}

          {flowError && <div className="pay-error-banner">{flowError}</div>}

          <div className="pay-modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setFlowStep('review')}
              disabled={isProcessing}
            >
              Back
            </button>
            <button type="submit" className="btn btn-primary" disabled={isProcessing}>
              {isProcessing ? 'Processing Transfer...' : 'Authorize Transfer'}
            </button>
          </div>
        </form>
      )}

      {/* Step: Success Screen with Receipt */}
      {flowStep === 'success' && completedReceipt && (
        <div className="pay-receipt-box">
          <div className="pay-receipt-success-icon">
            <CheckCircle2 size={48} color="var(--income)" />
          </div>
          <h3>Payment Successful</h3>
          <div className="pay-receipt-amount-hero">
            RM {Number(completedReceipt.amount).toFixed(2)}
          </div>
          <div className="pay-demo-badge-pill">
            <ShieldCheck size={12} />
            <span>{DEMO_WALLET_BADGE_TEXT}</span>
          </div>

          <div className="pay-receipt-details-card">
            <div className="pay-receipt-row">
              <span>Reference:</span>
              <strong>{completedReceipt.referenceCode}</strong>
            </div>
            <div className="pay-receipt-row">
              <span>Recipient:</span>
              <strong>{completedReceipt.receiverName} (@{completedReceipt.receiverHandle})</strong>
            </div>
            <div className="pay-receipt-row">
              <span>Date &amp; Time:</span>
              <span>{new Date(completedReceipt.createdAt).toLocaleString('en-MY')}</span>
            </div>
            {completedReceipt.note && (
              <div className="pay-receipt-row">
                <span>Note:</span>
                <span>{completedReceipt.note}</span>
              </div>
            )}
            <div className="pay-receipt-row">
              <span>Category:</span>
              <span className="badge badge-income">Transfer</span>
            </div>
          </div>

          <div className="pay-modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                try {
                  navigator.clipboard.writeText(
                    `KampusKash Demo Receipt:\nRef: ${completedReceipt.referenceCode}\nTo: ${completedReceipt.receiverName}\nAmount: RM ${completedReceipt.amount.toFixed(2)}\nStatus: Completed (Simulated)`
                  );
                  setReceiptCopied(true);
                  showSuccess('Receipt copied to clipboard!');
                  setTimeout(() => setReceiptCopied(false), 2000);
                } catch {}
              }}
            >
              <Share2 size={15} />
              <span>{receiptCopied ? 'Copied!' : 'Share Receipt'}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={handleDone}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* Step: Failure Screen */}
      {flowStep === 'failure' && (
        <div className="pay-failure-box">
          <div className="pay-failure-icon">
            <XCircle size={48} color="var(--expense)" />
          </div>
          <h3>Transfer Incomplete</h3>
          <p className="pay-failure-reason">{flowError || 'Transfer could not be processed.'}</p>
          <div className="pay-modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setFlowStep('none')}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setFlowStep('review')}>
              Try Again
            </button>
          </div>
        </div>
      )}
    </AnimatedModal>
  );
});

export const PayAddMoneyModal = React.memo(function PayAddMoneyModal({
  isOpen,
  onClose,
  handleConfirmAddMoney,
  addMoneyAmount,
  setAddMoneyAmount,
  selectedOwnAccountId,
  setSelectedOwnAccountId,
  otherAccounts,
  externalSourceId,
  setExternalSourceId,
  addMoneyError,
  isAddingMoney
}) {
  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      backdropClassName="pay-modal-backdrop"
      contentClassName="pay-modal-content card"
      mobileVariant="sheet"
      ariaLabel="Add Demo Money"
    >
      <div className="pay-modal-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <PlusCircle size={18} color="var(--primary)" />
          <h3 style={{ margin: 0 }}>Add Demo Money to KampusKash</h3>
        </div>
        <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
      </div>

      <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', margin: '0.3rem 0 1rem' }}>
        Simulate moving money from one of your other linked accounts or a simulated bank into your KampusKash balance.
      </p>

      <form onSubmit={handleConfirmAddMoney}>
        <div style={{ marginBottom: '1rem' }}>
          <label className="form-label">Amount (RM)</label>
          <div className="input-prefix-wrapper">
            <span className="input-prefix">RM</span>
            <input
              type="number"
              step="0.01"
              min="1"
              max={WALLET_DAILY_LIMIT}
              className="form-control"
              style={{ paddingLeft: '2.8rem' }}
              value={addMoneyAmount}
              onChange={(e) => setAddMoneyAmount(e.target.value)}
              required
            />
          </div>
          <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            {['10', '20', '50', '100'].map((amt) => (
              <button
                key={amt}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setAddMoneyAmount(amt)}
              >
                RM {amt}
              </button>
            ))}
          </div>
        </div>

        <div style={{ marginBottom: '1.25rem' }}>
          <label className="form-label">Source Account</label>
          <select
            className="form-control"
            value={selectedOwnAccountId}
            onChange={(e) => setSelectedOwnAccountId(e.target.value)}
          >
            {otherAccounts.map((a) => (
              <option key={a.accountId} value={a.accountId}>
                {a.accountName} (Available: RM {Number(a.balance).toFixed(2)})
              </option>
            ))}
            <option value="external_fpx">Simulated Online Bank / FPX</option>
          </select>
        </div>

        {selectedOwnAccountId === 'external_fpx' && (
          <div style={{ marginBottom: '1.25rem' }}>
            <label className="form-label">Demo Bank / E-Wallet</label>
            <select
              className="form-control"
              value={externalSourceId}
              onChange={(e) => setExternalSourceId(e.target.value)}
            >
              {DEMO_TOPUP_SOURCES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {addMoneyError && <div className="pay-error-banner">{addMoneyError}</div>}

        <div className="pay-modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isAddingMoney}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isAddingMoney}>
            {isAddingMoney ? 'Adding Credits...' : 'Confirm Add Money'}
          </button>
        </div>
      </form>
    </AnimatedModal>
  );
});
