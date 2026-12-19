import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useToast } from '../context/ToastContext';
import { X, Repeat, Loader2, Camera, Upload, Receipt, CheckCircle2 } from 'lucide-react';
import CategoryCombobox from './CategoryCombobox';
import { buildQuickCategory } from '../utils/categoryUtils';
import { getLocalDateString, MAX_TRANSACTION_AMOUNT } from '../services/transactionService';
import { scanReceiptImage } from '../services/aiService';
import { validateReceiptScanOutput } from '../utils/aiSecurity';
import { AnimatedModal } from './AnimatedOverlay';

const ReceiptScannerModal = lazy(() => import('./ReceiptScannerModal'));

export default function TransactionModal({ isOpen, onClose, initialData = null }) {
  const { user } = useAuth();
  const { categories, accounts, addTransaction, updateTransaction, addCategory } = useFinance();
  const { showSuccess, showError } = useToast();

  const fileInputRef = useRef(null);
  const [type, setType] = useState('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(() => getLocalDateString());
  const [isRecurring, setIsRecurring] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Receipt upload & live camera capture state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState('');
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [receiptStatusText, setReceiptStatusText] = useState('');

  const clearReceiptAttachment = useCallback(() => {
    setReceiptFile(null);
    setReceiptStatusText('');
    setReceiptPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return '';
    });
  }, []);

  const processReceiptFile = useCallback(async (file, existingPreviewUrl = '') => {
    if (!file || !file.type?.startsWith('image/')) {
      showError('Please choose a valid receipt image.');
      return;
    }

    const previewUrl = existingPreviewUrl || URL.createObjectURL(file);
    setReceiptFile(file);
    setReceiptPreviewUrl((prev) => {
      if (prev && prev !== previewUrl && prev.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return previewUrl;
    });

    // If signed in with Firebase Auth, parse receipt automatically via Kash AI vision
    if (user?.isDemoUser || !auth?.currentUser) {
      setReceiptStatusText('Receipt photo attached — enter details below to save.');
      setNote((prev) => prev || 'Scanned receipt');
      return;
    }

    setIsScanningReceipt(true);
    setReceiptStatusText('Reading receipt details...');
    try {
      const { prepareReceiptImage } = await import('../utils/receiptImage');
      const prepared = await prepareReceiptImage(file);
      const today = getLocalDateString();
      const expenseCategories = categories.filter((c) => c.type === 'expense');
      const rawReceipt = await scanReceiptImage({
        image: prepared,
        categories: expenseCategories.map((c) => c.name),
        today,
        getIdToken: () => auth.currentUser.getIdToken(false),
        userData: { user }
      });

      const receipt = validateReceiptScanOutput(
        rawReceipt,
        expenseCategories.map((c) => c.name)
      );

      const matchedCategory = receipt?.category
        ? expenseCategories.find((c) => c.name.toLowerCase() === receipt.category.toLowerCase())
        : null;

      setType('expense');
      if (receipt?.merchant) setTitle(receipt.merchant);
      const validAmount = receipt?.amount ?? receipt?.total;
      if (validAmount != null && validAmount > 0) setAmount(String(validAmount));
      if (receipt?.date) setDate(receipt.date);
      if (matchedCategory?.id) setCategoryId(matchedCategory.id);
      setNote((prev) => prev || 'Scanned receipt');

      if (validAmount) {
        setReceiptStatusText('Auto-filled from receipt. Review and save.');
        showSuccess('Receipt scanned! Check details before saving.');
      } else {
        setReceiptStatusText('Receipt attached. Enter the total to save.');
      }
    } catch (err) {
      setReceiptStatusText('Receipt attached (auto-read unavailable). Enter details below.');
      if (err?.message) {
        showError(err.message);
      }
    } finally {
      setIsScanningReceipt(false);
    }
  }, [categories, user, showSuccess, showError]);

  // Reset form when modal opens or initialData changes
  useEffect(() => {
    if (!isOpen) {
      setIsScannerOpen(false);
      return;
    }
    if (initialData) {
      setType(initialData.type === 'income' ? 'income' : 'expense');
      setTitle(initialData.title || '');
      setAmount(initialData.amount != null ? String(initialData.amount) : '');
      setCategoryId(initialData.categoryId || '');
      setAccountId(initialData.accountId || '');
      setDate(initialData.date || getLocalDateString());
      setIsRecurring(Boolean(initialData.isRecurring));
      setNote(initialData.note || '');
      if (initialData.receiptFile) {
        processReceiptFile(initialData.receiptFile, initialData.receiptPreviewUrl || '');
      } else {
        clearReceiptAttachment();
      }
    } else {
      setType('expense');
      setTitle('');
      setAmount('');
      setCategoryId('');
      setAccountId('');
      setDate(getLocalDateString());
      setIsRecurring(false);
      setNote('');
      clearReceiptAttachment();
    }
    setError('');
    setIsSubmitting(false);
  }, [initialData, isOpen, processReceiptFile, clearReceiptAttachment]);

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (file) {
      processReceiptFile(file);
    }
  };

  const filteredCategories = categories.filter(c => c.type === type);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent double submission
    setError('');

    if (!title.trim()) {
      setError('Please enter a transaction title');
      return;
    }
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0 || isNaN(numAmount) || !isFinite(numAmount)) {
      setError('Please enter a valid amount greater than RM 0');
      return;
    }
    if (numAmount > MAX_TRANSACTION_AMOUNT) {
      setError('Amount exceeds the maximum allowed value');
      return;
    }
    const selectedCatId = filteredCategories.some(c => c.id === categoryId) ? categoryId : '';
    if (!selectedCatId) {
      setError('Please select a category');
      return;
    }
    if (!date) {
      setError('Please select a date');
      return;
    }

    const payload = {
      type,
      title: title.trim(),
      amount: numAmount,
      categoryId: selectedCatId,
      accountId: accountId || null,
      date,
      source: 'manual',
      isRecurring,
      note: note.trim()
    };

    setIsSubmitting(true);

    try {
      if (initialData && initialData.id) {
        updateTransaction(initialData.id, payload);
        showSuccess(`Transaction "${payload.title}" updated successfully`);
      } else {
        addTransaction(payload);
        showSuccess(`Transaction "${payload.title}" added successfully`);
      }
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to save transaction');
      showError(err?.message || 'Failed to save transaction');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="tx-modal-title"
      backdropClassName="modal-overlay overflow-x-hidden max-w-[100vw] w-full touch-pan-y overscroll-contain"
      contentClassName="modal-content overflow-x-hidden max-w-full w-full touch-pan-y overscroll-contain"
      backdropStyle={{
        zIndex: 1250,
        overflowX: 'hidden',
        touchAction: 'pan-y',
        overscrollBehavior: 'contain'
      }}
      contentStyle={{
        maxHeight: '90dvh',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        touchAction: 'pan-y',
        width: '100%',
        maxWidth: 'min(500px, 100vw)',
        boxSizing: 'border-box',
        paddingBottom: 'max(1.5rem, calc(env(safe-area-inset-bottom, 0px) + 1.25rem))'
      }}
      mobileVariant="sheet"
    >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', minWidth: 0, maxWidth: '100%', gap: '0.75rem' }}>
          <h3 id="tx-modal-title" style={{ fontFamily: 'Plus Jakarta Sans', fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-main)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {initialData && initialData.id ? 'Edit Transaction' : 'Add New Transaction'}
          </h3>
          <button onClick={onClose} className="btn btn-secondary btn-icon" style={{ flexShrink: 0 }} aria-label="Close" type="button">
            <X size={18} />
          </button>
        </div>

        {error && (
          <div style={{
            background: 'var(--expense-bg)',
            color: 'var(--expense)',
            padding: '0.65rem 1rem',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.85rem',
            marginBottom: '1rem',
            fontWeight: 500,
            maxWidth: '100%',
            minWidth: 0,
            overflowWrap: 'anywhere'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="w-full max-w-full min-w-0" style={{ width: '100%', maxWidth: '100%', minWidth: 0, boxSizing: 'border-box' }}>
          {/* Income / Expense Toggle */}
          <div data-tour="transaction-type" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', minWidth: 0, maxWidth: '100%' }}>
            <button
              type="button"
              className={`btn ${type === 'expense' ? 'btn-danger' : 'btn-secondary'}`}
              style={{ flex: 1, minWidth: 0 }}
              onClick={() => {
                setType('expense');
                setCategoryId('');
              }}
            >
              Expense
            </button>
            <button
              type="button"
              className={`btn ${type === 'income' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ flex: 1, minWidth: 0 }}
              onClick={() => {
                setType('income');
                setCategoryId('');
              }}
            >
              Income
            </button>
          </div>

          {/* Upload Receipt Section: Take Photo (Live Camera) or Upload File */}
          <div className="form-group min-w-0 max-w-full" style={{ marginBottom: '1.15rem', minWidth: 0, maxWidth: '100%' }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Receipt size={14} color="var(--primary)" />
              <span>Upload Receipt (Optional)</span>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              style={{ display: 'none' }}
              aria-hidden="true"
              tabIndex={-1}
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '0.55rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
              <button
                type="button"
                onClick={() => setIsScannerOpen(true)}
                disabled={isScanningReceipt}
                className="btn btn-secondary"
                style={{
                  minHeight: '42px',
                  minWidth: 0,
                  maxWidth: '100%',
                  fontSize: '0.83rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  borderColor: 'color-mix(in srgb, var(--primary) 35%, var(--border-light))'
                }}
              >
                <Camera size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Take Photo</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanningReceipt}
                className="btn btn-secondary"
                style={{
                  minHeight: '42px',
                  minWidth: 0,
                  maxWidth: '100%',
                  fontSize: '0.83rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem'
                }}
              >
                <Upload size={15} style={{ flexShrink: 0 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Upload File</span>
              </button>
            </div>

            {receiptPreviewUrl && (
              <div
                className="min-w-0 max-w-full"
                style={{
                  marginTop: '0.6rem',
                  padding: '0.55rem 0.7rem',
                  borderRadius: 'var(--radius-md, 10px)',
                  background: 'var(--bg-card-subtle)',
                  border: '1px solid var(--border-light)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  width: '100%',
                  maxWidth: '100%',
                  minWidth: 0,
                  overflow: 'hidden',
                  boxSizing: 'border-box'
                }}
              >
                <img
                  src={receiptPreviewUrl}
                  alt="Attached receipt"
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '8px',
                    objectFit: 'cover',
                    border: '1px solid var(--border-light)',
                    flexShrink: 0
                  }}
                />
                <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      color: 'var(--text-main)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {receiptFile?.name || 'receipt.jpg'}
                  </div>
                  <div
                    style={{
                      fontSize: '0.72rem',
                      color: isScanningReceipt ? 'var(--primary)' : 'var(--text-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      marginTop: '2px',
                      minWidth: 0
                    }}
                  >
                    {isScanningReceipt ? (
                      <Loader2 size={12} className="spin-icon" style={{ flexShrink: 0 }} />
                    ) : (
                      <CheckCircle2 size={12} color="var(--income)" style={{ flexShrink: 0 }} />
                    )}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {receiptStatusText || 'Receipt attached'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearReceiptAttachment}
                  className="btn btn-secondary btn-icon"
                  style={{ width: '30px', height: '30px', flexShrink: 0 }}
                  aria-label="Remove receipt"
                  title="Remove receipt"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Amount Input with RM prefix */}
          <div className="form-group min-w-0 max-w-full">
            <label className="form-label">Amount (RM)</label>
            <div style={{ position: 'relative', width: '100%', maxWidth: '100%', minWidth: 0 }}>
              <span style={{
                position: 'absolute',
                left: '1rem',
                top: '50%',
                transform: 'translateY(-50%)',
                fontWeight: 700,
                color: 'var(--primary)'
              }}>
                RM
              </span>
              <input
                data-tour="transaction-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                className="form-control w-full max-w-full min-w-0"
                style={{ paddingLeft: '3.2rem', fontSize: '1.1rem', fontWeight: 700, width: '100%', maxWidth: '100%', minWidth: 0 }}
                placeholder="0.00"
                value={amount}
                onChange={e => setAmount(e.target.value)}
              />
            </div>
          </div>

          {/* Title Input */}
          <div className="form-group min-w-0 max-w-full">
            <label className="form-label">Title / Description</label>
            <input
              type="text"
              required
              className="form-control w-full max-w-full min-w-0"
              style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}
              placeholder="e.g. Cafeteria Lunch, PTPTN Loan"
              value={title}
              onChange={e => setTitle(e.target.value)}
              maxLength={100}
            />
          </div>

          {/* Category Dropdown */}
          <div className="form-group min-w-0 max-w-full">
            <label className="form-label" htmlFor="tx-category">Category</label>
            <CategoryCombobox
              id="tx-category"
              dataTour="transaction-category"
              categories={filteredCategories}
              value={categoryId}
              onChange={setCategoryId}
              placeholder="Type or select a category..."
              onCreate={(name) => {
                const created = addCategory ? addCategory(buildQuickCategory(name, type, categories.length)) : null;
                if (created) showSuccess(`Category "${created.name}" added`);
                return created;
              }}
            />
          </div>

          {/* Account Dropdown */}
          <div className="form-group min-w-0 max-w-full">
            <label className="form-label">Account (Optional)</label>
            <select
              data-tour="transaction-account"
              className="form-control w-full max-w-full min-w-0"
              style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}
              value={accountId}
              onChange={e => setAccountId(e.target.value)}
            >
              <option value="">No Account (Unassigned)</option>
              {accounts.map(acc => (
                <option key={acc.accountId} value={acc.accountId}>
                  {acc.accountName}{acc.institution ? ` — ${acc.institution}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Date Picker (iOS Safari width-clamped) */}
          <div className="form-group min-w-0 max-w-full" style={{ minWidth: 0, maxWidth: '100%', overflow: 'hidden' }}>
            <label className="form-label">Date</label>
            <input
              type="date"
              required
              className="form-control w-full max-w-full min-w-0 block appearance-none"
              style={{
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                display: 'block',
                WebkitAppearance: 'none',
                appearance: 'none',
                boxSizing: 'border-box'
              }}
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </div>

          {/* Note Input */}
          <div className="form-group min-w-0 max-w-full">
            <label className="form-label">Optional Note</label>
            <input
              type="text"
              className="form-control w-full max-w-full min-w-0"
              style={{ width: '100%', maxWidth: '100%', minWidth: 0 }}
              placeholder="Add details, receipt reference..."
              value={note}
              onChange={e => setNote(e.target.value)}
              maxLength={200}
            />
          </div>

          {/* Recurring Checkbox */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem', minWidth: 0, maxWidth: '100%' }}>
            <input
              type="checkbox"
              id="isRecurring"
              checked={isRecurring}
              onChange={e => setIsRecurring(e.target.checked)}
              style={{ cursor: 'pointer', width: '16px', height: '16px', flexShrink: 0 }}
            />
            <label htmlFor="isRecurring" style={{ fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
              <Repeat size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
              <span>Recurring monthly expense / income</span>
            </label>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '0.75rem', width: '100%', maxWidth: '100%', minWidth: 0 }}>
            <button type="button" onClick={onClose} disabled={isSubmitting} className="btn btn-secondary" style={{ flex: 1, minWidth: 0 }}>
              Cancel
            </button>
            <button
              data-tour="transaction-save"
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary"
              style={{ flex: 1, minWidth: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="spin-icon" /> Saving...
                </>
              ) : (
                initialData?.id ? 'Save Changes' : 'Add Transaction'
              )}
            </button>
          </div>
        </form>
      {isScannerOpen && (
        <Suspense fallback={null}>
          <ReceiptScannerModal
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onCapture={(file, previewUrl) => processReceiptFile(file, previewUrl)}
          />
        </Suspense>
      )}
    </AnimatedModal>
  );
}
