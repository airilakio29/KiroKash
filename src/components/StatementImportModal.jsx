import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  FileUp,
  ShieldCheck,
  Lock,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Upload,
  Sparkles,
  FileSpreadsheet,
  ArrowDownLeft,
  ArrowUpRight
} from 'lucide-react';
import { auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useToast } from '../context/ToastContext';
import { AnimatedModal } from './AnimatedOverlay';
import { parseBankStatementChunk } from '../services/aiService';
import { getLocalDateString } from '../services/transactionService';
import { formatRM } from '../utils/formatCurrency';
import {
  validateStatementFile,
  extractPdfText,
  extractCsvText,
  redactSensitiveStatementPII,
  chunkStatementText,
  annotateDuplicates
} from '../utils/statementParser';

export default function StatementImportModal({ isOpen, onClose }) {
  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="stmt-import-title"
      backdropClassName="modal-overlay overflow-x-hidden max-w-[100vw] w-full touch-pan-y overscroll-contain"
      contentClassName="modal-content overflow-x-hidden max-w-full w-full touch-pan-y overscroll-contain"
      backdropStyle={{ zIndex: 1260 }}
      contentStyle={{
        width: '100%',
        maxWidth: 'min(760px, 100vw)',
        maxHeight: '90dvh',
        overflowY: 'auto',
        overflowX: 'hidden',
        background: '#09090B',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        padding: '1.25rem 1.35rem',
        paddingBottom: 'max(1.35rem, calc(env(safe-area-inset-bottom, 0px) + 1rem))'
      }}
      mobileVariant="sheet"
    >
      {isOpen && <StatementImportInner onClose={onClose} />}
    </AnimatedModal>
  );
}

function StatementImportInner({ onClose }) {
  const { user } = useAuth();
  const {
    transactions = [],
    categories = [],
    accounts = [],
    importTransactionsBatch
  } = useFinance();
  const { showSuccess, showError } = useToast();

  const fileInputRef = useRef(null);
  const [step, setStep] = useState('upload'); // 'upload' | 'password' | 'parsing' | 'review'
  const [selectedFile, setSelectedFile] = useState(null);
  const [pdfPassword, setPdfPassword] = useState('');
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Review staging table state
  const [stagedRows, setStagedRows] = useState([]);
  const [targetAccountId, setTargetAccountId] = useState(() => accounts[0]?.accountId || '');
  const [updateBalance, setUpdateBalance] = useState(true);
  const [isImporting, setIsImporting] = useState(false);

  const resetToUpload = () => {
    setStep('upload');
    setSelectedFile(null);
    setPdfPassword('');
    setProgressLabel('');
    setErrorMsg('');
    setStagedRows([]);
  };

  const processStatementFile = async (file, { password = '' } = {}) => {
    setErrorMsg('');
    const check = validateStatementFile(file);
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }

    if (user?.isDemoUser || !auth?.currentUser) {
      setErrorMsg('Please sign in with your KampusKash account to parse bank statements.');
      return;
    }

    setSelectedFile(file);
    setStep('parsing');
    setProgressLabel(
      check.kind === 'pdf'
        ? 'Reading PDF pages locally in your browser...'
        : 'Reading CSV rows locally in your browser...'
    );

    try {
      const rawText =
        check.kind === 'pdf'
          ? await extractPdfText(file, { password })
          : await extractCsvText(file);

      setProgressLabel('Scrubbing account numbers, IC & card details...');
      const redactedText = redactSensitiveStatementPII(rawText);
      const chunks = chunkStatementText(redactedText, 9000, 5);

      if (chunks.length === 0) {
        throw new Error('No readable transaction text was found in this statement.');
      }

      const todayIso = getLocalDateString();
      const getIdToken = () => auth.currentUser.getIdToken(false);
      const extractedAll = [];

      for (let i = 0; i < chunks.length; i += 1) {
        setProgressLabel(
          chunks.length > 1
            ? `Extracting transactions (section ${i + 1} of ${chunks.length})...`
            : 'Extracting & categorizing transactions with Kash AI...'
        );
        const chunkTxs = await parseBankStatementChunk({
          text: chunks[i],
          today: todayIso,
          getIdToken,
          userData: { user }
        });
        extractedAll.push(...chunkTxs);
      }

      if (extractedAll.length === 0) {
        throw new Error(
          'No transactions could be extracted from this statement. Please ensure it is a valid Malaysian bank or e-wallet statement.'
        );
      }

      const annotated = annotateDuplicates(extractedAll, transactions, categories);
      setStagedRows(annotated);
      setStep('review');
    } catch (err) {
      if (err?.code === 'PASSWORD_REQUIRED' || err?.code === 'INCORRECT_PASSWORD') {
        setStep('password');
        setErrorMsg(err.code === 'INCORRECT_PASSWORD' ? err.message : '');
        return;
      }
      setStep('upload');
      setErrorMsg(err?.message || 'Failed to read bank statement. Please try again.');
    }
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      processStatementFile(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processStatementFile(file);
    }
  };

  const handleUnlockPdf = (e) => {
    e.preventDefault();
    if (!selectedFile || !pdfPassword.trim()) {
      setErrorMsg('Please enter the PDF password.');
      return;
    }
    processStatementFile(selectedFile, { password: pdfPassword });
  };

  const toggleRow = (rowId) => {
    setStagedRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateRowField = (rowId, field, value) => {
    setStagedRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, [field]: value } : r))
    );
  };

  const selectedRows = useMemo(
    () => stagedRows.filter((r) => r.selected),
    [stagedRows]
  );

  const summaryStats = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let duplicateCount = 0;
    for (const r of stagedRows) {
      if (r.isPossibleDuplicate) duplicateCount += 1;
      if (r.type === 'income') totalIn += Number(r.amount || 0);
      else totalOut += Number(r.amount || 0);
    }
    return {
      count: stagedRows.length,
      totalIn,
      totalOut,
      duplicateCount
    };
  }, [stagedRows]);

  const allSelected = stagedRows.length > 0 && selectedRows.length === stagedRows.length;

  const handleToggleAll = () => {
    const next = !allSelected;
    setStagedRows((prev) => prev.map((r) => ({ ...r, selected: next })));
  };

  const handleConfirmImport = async () => {
    if (selectedRows.length === 0 || isImporting) return;
    setIsImporting(true);
    setErrorMsg('');
    try {
      const result = await importTransactionsBatch(selectedRows, {
        accountId: targetAccountId || null,
        updateAccountBalance: Boolean(targetAccountId && updateBalance),
        sourceFileName: selectedFile?.name || ''
      });
      showSuccess(
        `Imported ${result.importedCount} transaction${result.importedCount === 1 ? '' : 's'} from your statement!`
      );
      onClose?.();
    } catch (err) {
      const msg = err?.message || 'Could not save imported transactions.';
      setErrorMsg(msg);
      showError(msg);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0, maxWidth: '100%' }}>
      {/* Modal Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: '12px',
              background: 'rgba(124, 58, 237, 0.18)',
              border: '1px solid rgba(167, 139, 250, 0.35)',
              color: '#C4B5FD',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <FileUp size={18} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h3
              id="stmt-import-title"
              style={{
                margin: 0,
                fontFamily: 'Plus Jakarta Sans, sans-serif',
                fontSize: '1.08rem',
                fontWeight: 800,
                color: '#FAFAFA'
              }}
            >
              Import Bank Statement
            </h3>
            <div style={{ fontSize: '0.75rem', color: '#A1A1AA' }}>
              Maybank, CIMB, Bank Islam, RHB, TnG eWallet (PDF / CSV)
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isImporting}
          className="btn btn-secondary btn-icon"
          aria-label="Close statement importer"
          style={{ flexShrink: 0 }}
        >
          <X size={18} />
        </button>
      </div>

      {/* Privacy-First Trust Badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.7rem 0.9rem',
          borderRadius: '13px',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(16, 185, 129, 0.28)',
          color: '#A7F3D0',
          fontSize: '0.78rem',
          fontWeight: 600,
          lineHeight: 1.4
        }}
      >
        <ShieldCheck size={17} color="#34D399" style={{ flexShrink: 0 }} />
        <span>
          Privacy-first: Your PDF is read locally in your browser and never stored on our servers.
        </span>
      </div>

      {errorMsg && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            padding: '0.7rem 0.9rem',
            borderRadius: '12px',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#FCA5A5',
            fontSize: '0.8rem',
            fontWeight: 600
          }}
        >
          <AlertTriangle size={15} style={{ flexShrink: 0 }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* STEP 1: UPLOAD DROPZONE */}
      {step === 'upload' && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.csv,application/pdf,text/csv"
            onChange={handleFileInputChange}
            style={{ display: 'none' }}
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            style={{
              padding: '2.25rem 1.25rem',
              borderRadius: '18px',
              border: isDragging
                ? '1.5px dashed #7C3AED'
                : '1.5px dashed rgba(255, 255, 255, 0.16)',
              background: isDragging
                ? 'rgba(124, 58, 237, 0.12)'
                : 'rgba(255, 255, 255, 0.025)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              gap: '0.7rem',
              cursor: 'pointer',
              transition: 'border-color 150ms ease, background-color 150ms ease'
            }}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '16px',
                background: 'rgba(124, 58, 237, 0.16)',
                border: '1px solid rgba(167, 139, 250, 0.35)',
                color: '#C4B5FD',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Upload size={24} />
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#FAFAFA' }}>
              Drop your PDF or CSV statement here, or click to browse
            </div>
            <div style={{ fontSize: '0.76rem', color: '#A1A1AA', maxWidth: '420px' }}>
              Accepts .pdf and .csv up to 5 MB. Account numbers, MyKad ICs, and card numbers are automatically scrubbed before AI categorization.
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.25rem' }}>
              {['Maybank', 'CIMB', 'Bank Islam', 'RHB', 'TnG eWallet'].map((bank) => (
                <span
                  key={bank}
                  style={{
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid rgba(255, 255, 255, 0.09)',
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    color: '#D4D4D8'
                  }}
                >
                  {bank}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: PASSWORD-PROTECTED PDF UNLOCK */}
      {step === 'password' && (
        <form
          onSubmit={handleUnlockPdf}
          style={{
            padding: '1.25rem',
            borderRadius: '16px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Lock size={18} color="#A78BFA" />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#FAFAFA' }}>
                Password-Protected PDF
              </div>
              <div style={{ fontSize: '0.76rem', color: '#A1A1AA' }}>
                {selectedFile?.name} is encrypted. Enter your statement password to unlock it locally in your browser.
              </div>
            </div>
          </div>

          <input
            type="password"
            value={pdfPassword}
            onChange={(e) => setPdfPassword(e.target.value)}
            placeholder="Enter PDF password (e.g. DDMMYY or IC last 6 digits)"
            className="form-control"
            autoFocus
          />

          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
            <button type="button" onClick={resetToUpload} className="btn btn-secondary btn-sm">
              Choose Another File
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ background: '#7C3AED', borderColor: '#7C3AED' }}
            >
              Unlock PDF Locally
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: LOCAL EXTRACTION & AI PARSING SPINNER */}
      {step === 'parsing' && (
        <div
          style={{
            padding: '2.5rem 1.25rem',
            borderRadius: '18px',
            background: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid rgba(255, 255, 255, 0.09)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.85rem',
            textAlign: 'center'
          }}
        >
          <Loader2 size={30} color="#A78BFA" className="spin-icon" />
          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#FAFAFA' }}>
            {progressLabel || 'Analyzing statement...'}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#A1A1AA' }}>
            {selectedFile?.name} · Nothing will be saved until you review and confirm.
          </div>
        </div>
      )}

      {/* STEP 4: REVIEW & CONFIRM STAGING TABLE */}
      {step === 'review' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
          {/* Summary Bar */}
          <div
            style={{
              padding: '0.75rem 0.95rem',
              borderRadius: '14px',
              background: 'rgba(124, 58, 237, 0.1)',
              border: '1px solid rgba(124, 58, 237, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.5rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: '#FAFAFA'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <Sparkles size={14} color="#C4B5FD" />
              <span>
                Found {summaryStats.count} transaction{summaryStats.count === 1 ? '' : 's'}
              </span>
              <span style={{ color: '#71717A' }}>•</span>
              <span style={{ color: '#34D399' }}>Total In: {formatRM(summaryStats.totalIn)}</span>
              <span style={{ color: '#71717A' }}>•</span>
              <span style={{ color: '#FDA4AF' }}>Total Out: {formatRM(summaryStats.totalOut)}</span>
            </div>

            {summaryStats.duplicateCount > 0 && (
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(245, 158, 11, 0.16)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: '#FCD34D',
                  fontSize: '0.7rem',
                  fontWeight: 700
                }}
              >
                {summaryStats.duplicateCount} possible duplicate{summaryStats.duplicateCount === 1 ? '' : 's'} unchecked
              </span>
            )}
          </div>

          {/* Target Account Selector & Select-All Control */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.65rem',
              padding: '0.65rem 0.85rem',
              borderRadius: '13px',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid rgba(255, 255, 255, 0.09)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap', flex: '1 1 260px' }}>
              <label htmlFor="stmt-target-account" style={{ fontSize: '0.76rem', fontWeight: 700, color: '#D4D4D8', whiteSpace: 'nowrap' }}>
                Import into Account:
              </label>
              <select
                id="stmt-target-account"
                value={targetAccountId}
                onChange={(e) => setTargetAccountId(e.target.value)}
                className="form-control"
                style={{ width: 'auto', minWidth: '170px', padding: '6px 10px', fontSize: '0.78rem' }}
              >
                <option value="">No Account (Unassigned)</option>
                {accounts.map((acc) => (
                  <option key={acc.accountId} value={acc.accountId}>
                    {acc.accountName}
                    {acc.institution ? ` (${acc.institution})` : ''}
                  </option>
                ))}
              </select>

              {targetAccountId && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: '#A1A1AA', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={updateBalance}
                    onChange={(e) => setUpdateBalance(e.target.checked)}
                  />
                  <span>Update account balance</span>
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleAll}
              style={{
                border: '1px solid rgba(255, 255, 255, 0.12)',
                background: 'rgba(255, 255, 255, 0.05)',
                color: '#E4E4E7',
                borderRadius: '999px',
                padding: '5px 11px',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              {allSelected ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          {/* Scrollable Review Rows */}
          <div
            style={{
              maxHeight: '340px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              paddingRight: '2px'
            }}
          >
            {stagedRows.map((row) => {
              const scopedCategories = categories.filter((c) => !c.type || c.type === row.type);
              const catOptions = scopedCategories.length > 0 ? scopedCategories : categories;

              return (
                <div
                  key={row.rowId}
                  style={{
                    padding: '0.65rem 0.75rem',
                    borderRadius: '13px',
                    background: row.selected
                      ? 'rgba(255, 255, 255, 0.035)'
                      : 'rgba(255, 255, 255, 0.015)',
                    border: row.isPossibleDuplicate
                      ? '1px solid rgba(245, 158, 11, 0.35)'
                      : '1px solid rgba(255, 255, 255, 0.09)',
                    opacity: row.selected ? 1 : 0.62,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={() => toggleRow(row.rowId)}
                      aria-label={`Select ${row.merchant}`}
                      style={{ width: 16, height: 16, cursor: 'pointer', flexShrink: 0, accentColor: '#7C3AED' }}
                    />

                    <input
                      type="text"
                      value={row.merchant}
                      onChange={(e) => updateRowField(row.rowId, 'merchant', e.target.value)}
                      maxLength={100}
                      aria-label="Edit merchant name"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        padding: '5px 8px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.09)',
                        background: 'rgba(255, 255, 255, 0.03)',
                        color: '#FAFAFA',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        outline: 'none'
                      }}
                    />

                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        fontWeight: 800,
                        fontSize: '0.84rem',
                        fontVariantNumeric: 'tabular-nums',
                        color: row.type === 'income' ? '#34D399' : '#FDA4AF',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                    >
                      {row.type === 'income' ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                      {row.type === 'income' ? '+' : '-'}
                      {formatRM(row.amount)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', paddingLeft: '1.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', color: '#A1A1AA', fontVariantNumeric: 'tabular-nums' }}>
                        {row.date}
                      </span>
                      {row.isPossibleDuplicate && (
                        <span
                          style={{
                            padding: '1px 7px',
                            borderRadius: '999px',
                            background: 'rgba(245, 158, 11, 0.16)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: '#FCD34D',
                            fontSize: '0.66rem',
                            fontWeight: 700
                          }}
                        >
                          Possible duplicate
                        </span>
                      )}
                    </div>

                    <select
                      value={row.categoryId}
                      onChange={(e) => updateRowField(row.rowId, 'categoryId', e.target.value)}
                      aria-label={`Category for ${row.merchant}`}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        background: '#18181B',
                        color: '#E4E4E7',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        outline: 'none'
                      }}
                    >
                      {catOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Review Footer Actions */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              paddingTop: '0.5rem',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              flexWrap: 'wrap'
            }}
          >
            <button
              type="button"
              onClick={resetToUpload}
              disabled={isImporting}
              className="btn btn-secondary btn-sm"
            >
              <FileSpreadsheet size={14} />
              <span>Upload Another</span>
            </button>

            <button
              type="button"
              disabled={selectedRows.length === 0 || isImporting}
              onClick={handleConfirmImport}
              className="btn btn-primary btn-sm"
              style={{
                background: selectedRows.length === 0 ? 'rgba(255,255,255,0.08)' : '#7C3AED',
                borderColor: selectedRows.length === 0 ? 'transparent' : '#7C3AED',
                color: selectedRows.length === 0 ? '#71717A' : '#FFFFFF',
                minHeight: '40px',
                padding: '0 16px'
              }}
            >
              {isImporting ? (
                <>
                  <Loader2 size={15} className="spin-icon" />
                  <span>Importing...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} />
                  <span>Import Selected ({selectedRows.length})</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
