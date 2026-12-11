import React, { useState, useMemo } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Tag,
  CreditCard,
  Calendar,
  AlertCircle,
  PieChart,
  Target,
  FileText,
  Search,
  Sparkles,
  X,
  Receipt
} from 'lucide-react';
import { getLocalDateString } from '../../services/transactionService';

/**
 * Maps action types to friendly icons, titles, and color tokens
 */
function getActionMeta(actionType) {
  switch (actionType) {
    case 'CREATE_BUDGET':
      return {
        icon: <PieChart size={16} color="var(--primary)" />,
        label: 'Create Budget',
        badgeColor: 'rgba(124, 58, 237, 0.16)',
        textColor: 'var(--primary)'
      };
    case 'UPDATE_BUDGET':
      return {
        icon: <PieChart size={16} color="var(--primary)" />,
        label: 'Update Budget',
        badgeColor: 'rgba(124, 58, 237, 0.16)',
        textColor: 'var(--primary)'
      };
    case 'CREATE_SAVINGS_GOAL':
      return {
        icon: <Target size={16} color="var(--income, #10B981)" />,
        label: 'New Savings Goal',
        badgeColor: 'rgba(16, 185, 129, 0.15)',
        textColor: 'var(--income, #10B981)'
      };
    case 'UPDATE_SAVINGS_GOAL':
      return {
        icon: <Target size={16} color="var(--income, #10B981)" />,
        label: 'Update Savings Goal',
        badgeColor: 'rgba(16, 185, 129, 0.15)',
        textColor: 'var(--income, #10B981)'
      };
    case 'CREATE_TRANSACTION':
    case 'CREATE_TRANSACTIONS_BATCH':
      return {
        icon: <Receipt size={16} color="#A78BFA" />,
        label: 'Proposed Transactions',
        badgeColor: 'rgba(124, 58, 237, 0.18)',
        textColor: '#A78BFA'
      };
    case 'SEARCH_TRANSACTIONS':
      return {
        icon: <Search size={16} color="var(--primary)" />,
        label: 'Search Transactions',
        badgeColor: 'rgba(99, 102, 241, 0.15)',
        textColor: 'var(--primary)'
      };
    case 'GENERATE_FINANCIAL_REPORT':
      return {
        icon: <FileText size={16} color="var(--income, #10B981)" />,
        label: 'Generate Report',
        badgeColor: 'rgba(16, 185, 129, 0.15)',
        textColor: 'var(--income, #10B981)'
      };
    default:
      return {
        icon: <Sparkles size={16} color="var(--primary)" />,
        label: actionType || 'Financial Action',
        badgeColor: 'rgba(99, 102, 241, 0.15)',
        textColor: 'var(--primary)'
      };
  }
}

/**
 * Resolves a valid category strictly scoped to the transaction type.
 * NEVER falls back to an income category (like "Allowance") for an expense; unknown expenses default to "Other".
 */
function resolveStrictCategoryForRow(rawItem, txType, categories = []) {
  const scoped = categories.filter((c) => !c.type || c.type === txType);
  const fallbackOther = scoped.find((c) => /^(?:other|others|general\s*&?\s*others?)$/i.test(String(c.name || '').trim()))
    || scoped.find((c) => /\bother\b|\bgeneral\b/i.test(String(c.name || '')))
    || scoped[0]
    || null;

  if (rawItem?.categoryId) {
    const byId = scoped.find((c) => c.id === rawItem.categoryId);
    if (byId) return byId;
  }

  const hint = String(rawItem?.categoryName || rawItem?.category || '').trim().toLowerCase();
  if (hint) {
    const exact = scoped.find((c) => String(c.name || '').toLowerCase() === hint);
    if (exact) return exact;
    const partial = scoped.find((c) => {
      const n = String(c.name || '').toLowerCase();
      return n.includes(hint) || hint.includes(n);
    });
    if (partial) return partial;
  }

  return fallbackOther;
}

function resolveAccountForRow(rawItem, accounts = [], defaultAccountId = '') {
  if (!Array.isArray(accounts) || accounts.length === 0) {
    return { accountId: '', accountName: '' };
  }
  if (rawItem?.accountId) {
    const byId = accounts.find((a) => a.accountId === rawItem.accountId);
    if (byId) return { accountId: byId.accountId, accountName: byId.accountName };
  }
  const hint = String(rawItem?.accountName || rawItem?.account || '').trim().toLowerCase();
  if (hint) {
    const byName = accounts.find((a) =>
      String(a.accountName || '').toLowerCase().includes(hint) ||
      hint.includes(String(a.accountName || '').toLowerCase()) ||
      String(a.institution || '').toLowerCase().includes(hint)
    );
    if (byName) return { accountId: byName.accountId, accountName: byName.accountName };
  }
  const def = accounts.find((a) => a.accountId === defaultAccountId) || accounts[0];
  return def ? { accountId: def.accountId, accountName: def.accountName } : { accountId: '', accountName: '' };
}

function buildInitialTransactionRows(action, categories = [], accounts = [], defaultAccountId = '') {
  const details = action?.details || action?.payload || {};
  const actionType = action?.actionType || action?.type;
  const rawList = actionType === 'CREATE_TRANSACTIONS_BATCH' && Array.isArray(details.transactions)
    ? details.transactions
    : Array.isArray(details.transactions) && details.transactions.length > 0
      ? details.transactions
      : [details];

  const todayStr = getLocalDateString();
  return rawList.map((item, idx) => {
    const txType = item?.type === 'income' ? 'income' : 'expense';
    const resolvedCat = resolveStrictCategoryForRow(item, txType, categories);
    const resolvedAcc = resolveAccountForRow(item, accounts, defaultAccountId);
    const rawAmt = Number(item?.amount ?? (rawList.length === 1 ? action?.amount : 0));
    return {
      rowKey: item?.id || `row-${idx}`,
      title: String(item?.title || (rawList.length === 1 ? action?.summary : '') || (txType === 'income' ? 'Income' : 'Expense')).trim(),
      amount: Number.isFinite(rawAmt) && rawAmt > 0 ? String(Number(rawAmt.toFixed(2))) : '',
      type: txType,
      categoryId: resolvedCat?.id || '',
      categoryName: resolvedCat?.name || (txType === 'income' ? 'Allowance' : 'Other'),
      accountId: resolvedAcc.accountId,
      accountName: resolvedAcc.accountName,
      date: item?.date || action?.date || todayStr,
      note: item?.note || 'Created via Kash',
      executed: Boolean(item?.executed || action?.executed || action?.status === 'approved')
    };
  });
}

export default function ActionConfirmationCard({
  action,
  onConfirm,
  onCancel,
  accounts = [],
  categories = [],
  defaultAccountId = '',
  disabled = false
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [mountTime] = useState(() => Date.now());

  const actionType = action?.actionType || action?.type;
  const isTransactionAction =
    actionType === 'CREATE_TRANSACTIONS_BATCH' ||
    actionType === 'CREATE_TRANSACTION';

  const [rows, setRows] = useState(() =>
    isTransactionAction
      ? buildInitialTransactionRows(action, categories, accounts, defaultAccountId)
      : []
  );

  const totalBatchAmount = useMemo(
    () => rows.reduce((sum, r) => sum + (Number.isFinite(Number(r.amount)) && Number(r.amount) > 0 ? Number(r.amount) : 0), 0),
    [rows]
  );

  if (!action) return null;

  const resolvedActionId = action.actionId || action.id;
  const details = action.details || action.payload || {};
  const summary = action.summary;
  const amount = action.amount ?? details.amount ?? details.monthlyLimit ?? details.targetAmount;
  const category = action.category || details.categoryName || details.category || null;
  const account = action.account || details.accountName || details.account || null;
  const date = action.date || details.date || details.targetDate || null;
  const status = action.status || 'pending';
  const expiresAt = action.expiresAt;
  const meta = getActionMeta(actionType);

  const isExpired = expiresAt && mountTime > expiresAt;
  const currentStatus = isExpired && status === 'pending' ? 'expired' : status;
  const isEditable = currentStatus === 'pending' && !isSubmitting && !disabled;

  const handleRowChange = (rowKey, field, value) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (field === 'type') {
          const nextType = value === 'income' ? 'income' : 'expense';
          const nextCat = resolveStrictCategoryForRow({ categoryName: row.categoryName }, nextType, categories);
          return {
            ...row,
            type: nextType,
            categoryId: nextCat?.id || '',
            categoryName: nextCat?.name || (nextType === 'income' ? 'Allowance' : 'Other')
          };
        }
        if (field === 'categoryId') {
          const matched = categories.find((c) => c.id === value);
          return {
            ...row,
            categoryId: value,
            categoryName: matched?.name || row.categoryName
          };
        }
        if (field === 'accountId') {
          const matched = accounts.find((a) => a.accountId === value);
          return {
            ...row,
            accountId: value,
            accountName: matched?.accountName || ''
          };
        }
        return { ...row, [field]: value };
      })
    );
  };

  const handleRemoveRow = (rowKey) => {
    setRows((prev) => prev.filter((r) => r.rowKey !== rowKey));
  };

  const handleConfirm = async () => {
    if (disabled || isSubmitting || currentStatus !== 'pending') return;

    if (isTransactionAction) {
      if (rows.length === 0) {
        setActionError('No transactions left to save. Click Cancel to dismiss.');
        return;
      }
      const prepared = [];
      for (const row of rows) {
        const cleanTitle = String(row.title || '').trim();
        const numAmt = Number(row.amount);
        if (!cleanTitle) {
          setActionError('Please enter a title for every transaction before saving.');
          return;
        }
        if (!Number.isFinite(numAmt) || numAmt <= 0) {
          setActionError(`Please enter a valid positive RM amount for "${cleanTitle}".`);
          return;
        }
        const matchedCat = categories.find((c) => c.id === row.categoryId)
          || resolveStrictCategoryForRow(row, row.type, categories);
        const matchedAcc = accounts.find((a) => a.accountId === row.accountId) || null;
        prepared.push({
          title: cleanTitle,
          amount: Math.round(numAmt * 100) / 100,
          type: row.type === 'income' ? 'income' : 'expense',
          categoryId: matchedCat?.id || row.categoryId || 'cat-other',
          categoryName: matchedCat?.name || row.categoryName || 'Other',
          accountId: matchedAcc?.accountId || null,
          accountName: matchedAcc?.accountName || null,
          date: row.date || getLocalDateString(),
          note: row.note || 'Created via Kash'
        });
      }

      setIsSubmitting(true);
      setActionError(null);
      try {
        await onConfirm(
          {
            ...action,
            actionId: resolvedActionId,
            id: resolvedActionId
          },
          prepared
        );
      } catch (err) {
        setActionError(err.message || 'Execution failed. Please try again.');
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    setActionError(null);
    try {
      await onConfirm({
        ...action,
        actionId: resolvedActionId,
        id: resolvedActionId
      });
    } catch (err) {
      setActionError(err.message || 'Execution failed. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (disabled || isSubmitting || currentStatus !== 'pending') return;
    setIsSubmitting(true);
    setActionError(null);
    try {
      await onCancel({
        ...action,
        actionId: resolvedActionId,
        id: resolvedActionId
      });
    } catch (err) {
      setActionError(err.message || 'Failed to cancel action.');
      setIsSubmitting(false);
    }
  };

  const inputBaseStyle = {
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: '8px',
    color: '#F4F4F5',
    fontSize: '0.8rem',
    padding: '0.38rem 0.5rem',
    outline: 'none',
    minWidth: 0,
    width: '100%',
    boxSizing: 'border-box'
  };

  const renderStatusPill = () => {
    if (currentStatus === 'pending') {
      return (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            background: 'rgba(245, 158, 11, 0.14)',
            color: '#F59E0B',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            whiteSpace: 'nowrap'
          }}
        >
          <Clock size={11} />
          Awaiting Approval
        </span>
      );
    }
    if (currentStatus === 'approved') {
      return (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            background: 'rgba(16, 185, 129, 0.15)',
            color: 'var(--income, #10B981)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            whiteSpace: 'nowrap'
          }}
        >
          <CheckCircle2 size={11} />
          Approved & Saved
        </span>
      );
    }
    if (currentStatus === 'cancelled') {
      return (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            background: 'rgba(156, 163, 175, 0.15)',
            color: 'var(--text-muted)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            whiteSpace: 'nowrap'
          }}
        >
          <XCircle size={11} />
          Cancelled
        </span>
      );
    }
    if (currentStatus === 'expired') {
      return (
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 600,
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            background: 'rgba(239, 68, 68, 0.15)',
            color: 'var(--expense, #EF4444)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.25rem',
            whiteSpace: 'nowrap'
          }}
        >
          <AlertCircle size={11} />
          Expired
        </span>
      );
    }
    return (
      <span
        style={{
          fontSize: '0.7rem',
          fontWeight: 600,
          padding: '0.2rem 0.55rem',
          borderRadius: '999px',
          background: 'rgba(239, 68, 68, 0.15)',
          color: 'var(--expense, #EF4444)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.25rem',
          whiteSpace: 'nowrap'
        }}
      >
        <AlertCircle size={11} />
        Failed
      </span>
    );
  };

  // =========================================================================
  // EDITABLE PROPOSED TRANSACTIONS BATCH CARD (1 or more transactions)
  // =========================================================================
  if (isTransactionAction) {
    const savedRowsToDisplay = currentStatus === 'approved' && Array.isArray(details?.transactions) && details.transactions.length > 0
      ? details.transactions
      : rows;

    return (
      <div
        className="kampuskash-action-card kampuskash-batch-tx-card"
        style={{
          marginTop: '0.75rem',
          borderRadius: '16px',
          background: '#09090B',
          border: '1px solid rgba(124, 58, 237, 0.35)',
          boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box'
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            padding: '0.75rem 0.95rem',
            background: 'rgba(124, 58, 237, 0.08)',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '30px',
                height: '30px',
                borderRadius: '9px',
                background: 'rgba(124, 58, 237, 0.22)',
                flexShrink: 0
              }}
            >
              <Receipt size={15} color="#C4B5FD" />
            </span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span>Proposed Transactions ({savedRowsToDisplay.length})</span>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#C4B5FD' }}>
                  • RM{totalBatchAmount.toFixed(2)}
                </span>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'rgba(255, 255, 255, 0.55)' }}>
                {isEditable
                  ? 'Edit account, category, or amount inline before saving'
                  : currentStatus === 'approved'
                    ? 'Saved atomically to your KampusKash records'
                    : 'Transaction proposal'}
              </div>
            </div>
          </div>

          {renderStatusPill()}
        </div>

        {/* Editable / Saved Transaction Rows */}
        <div style={{ padding: '0.75rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {savedRowsToDisplay.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.55)', textAlign: 'center', padding: '0.75rem 0' }}>
              All rows removed. Click Cancel to dismiss this proposal.
            </div>
          ) : (
            savedRowsToDisplay.map((row, idx) => {
              const rowKey = row.rowKey || row.id || `tx-row-${idx}`;
              const rowType = row.type === 'income' ? 'income' : 'expense';
              const validCatsForRow = categories.filter((c) => !c.type || c.type === rowType);

              if (!isEditable) {
                return (
                  <div
                    key={rowKey}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                      padding: '0.6rem 0.75rem',
                      borderRadius: '11px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.07)'
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#F4F4F5', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        {currentStatus === 'approved' && <CheckCircle2 size={13} color="#10B981" style={{ flexShrink: 0 }} />}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.title}</span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'rgba(255, 255, 255, 0.55)', marginTop: '0.15rem', display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        <span>{row.categoryName || row.category || 'Other'}</span>
                        {row.accountName && <span>• {row.accountName}</span>}
                        {row.date && <span>• {row.date}</span>}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.88rem', fontWeight: 700, color: rowType === 'income' ? '#10B981' : '#F4F4F5', whiteSpace: 'nowrap' }}>
                      {rowType === 'income' ? '+' : '-'}RM{Number(row.amount || 0).toFixed(2)}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={rowKey}
                  style={{
                    padding: '0.65rem 0.7rem',
                    borderRadius: '12px',
                    background: 'rgba(255, 255, 255, 0.035)',
                    border: '1px solid rgba(255, 255, 255, 0.09)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    minWidth: 0,
                    boxSizing: 'border-box'
                  }}
                >
                  {/* Top Row: Title + Amount + Remove (×) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                    <input
                      type="text"
                      value={row.title}
                      aria-label={`Transaction ${idx + 1} title`}
                      onChange={(e) => handleRowChange(rowKey, 'title', e.target.value)}
                      placeholder="Description"
                      style={{ ...inputBaseStyle, flex: '1 1 130px', fontWeight: 600 }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', flex: '0 0 98px', minWidth: 0 }}>
                      <span style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.55)', fontWeight: 600 }}>RM</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        inputMode="decimal"
                        value={row.amount}
                        aria-label={`Transaction ${idx + 1} amount`}
                        onChange={(e) => handleRowChange(rowKey, 'amount', e.target.value)}
                        style={{ ...inputBaseStyle, textAlign: 'right', fontWeight: 700, padding: '0.38rem 0.4rem' }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(rowKey)}
                      aria-label={`Remove ${row.title || 'row'}`}
                      title="Remove item"
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        background: 'rgba(255, 255, 255, 0.04)',
                        color: 'rgba(255, 255, 255, 0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    >
                      <X size={13} />
                    </button>
                  </div>

                  {/* Bottom Row: Category dropdown + Account dropdown + Type/Date */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                      gap: '0.4rem',
                      minWidth: 0
                    }}
                  >
                    <label style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem', minWidth: 0 }}>
                      <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Category
                      </span>
                      <select
                        value={row.categoryId}
                        aria-label={`Transaction ${idx + 1} category`}
                        onChange={(e) => handleRowChange(rowKey, 'categoryId', e.target.value)}
                        style={{ ...inputBaseStyle, background: '#141418', cursor: 'pointer' }}
                      >
                        {validCatsForRow.length > 0 ? (
                          validCatsForRow.map((cat) => (
                            <option key={cat.id} value={cat.id} style={{ background: '#09090B', color: '#F4F4F5' }}>
                              {cat.name}
                            </option>
                          ))
                        ) : (
                          <option value={row.categoryId || 'cat-other'} style={{ background: '#09090B', color: '#F4F4F5' }}>
                            {row.categoryName || 'Other'}
                          </option>
                        )}
                      </select>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem', minWidth: 0 }}>
                      <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Account
                      </span>
                      <select
                        value={row.accountId}
                        aria-label={`Transaction ${idx + 1} account`}
                        onChange={(e) => handleRowChange(rowKey, 'accountId', e.target.value)}
                        style={{ ...inputBaseStyle, background: '#141418', cursor: 'pointer' }}
                      >
                        {accounts.length > 0 ? (
                          accounts.map((acc) => (
                            <option key={acc.accountId} value={acc.accountId} style={{ background: '#09090B', color: '#F4F4F5' }}>
                              {acc.accountName}
                            </option>
                          ))
                        ) : (
                          <option value="" style={{ background: '#09090B', color: '#F4F4F5' }}>
                            No account linked
                          </option>
                        )}
                      </select>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem', minWidth: 0 }}>
                      <span style={{ fontSize: '0.64rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Type & Date
                      </span>
                      <div style={{ display: 'flex', gap: '0.3rem', minWidth: 0 }}>
                        <select
                          value={rowType}
                          aria-label={`Transaction ${idx + 1} type`}
                          onChange={(e) => handleRowChange(rowKey, 'type', e.target.value)}
                          style={{ ...inputBaseStyle, background: '#141418', cursor: 'pointer', flex: '0 0 82px', padding: '0.38rem 0.3rem' }}
                        >
                          <option value="expense" style={{ background: '#09090B', color: '#F4F4F5' }}>Expense</option>
                          <option value="income" style={{ background: '#09090B', color: '#F4F4F5' }}>Income</option>
                        </select>
                        <input
                          type="date"
                          value={row.date}
                          aria-label={`Transaction ${idx + 1} date`}
                          onChange={(e) => handleRowChange(rowKey, 'date', e.target.value)}
                          style={{ ...inputBaseStyle, flex: '1 1 90px', padding: '0.34rem 0.35rem', colorScheme: 'dark' }}
                        />
                      </div>
                    </label>
                  </div>
                </div>
              );
            })
          )}

          {/* Error banner */}
          {actionError && (
            <div
              style={{
                padding: '0.45rem 0.65rem',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                fontSize: '0.78rem',
                color: '#F87171',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}
            >
              <AlertCircle size={14} />
              <span>{actionError}</span>
            </div>
          )}

          {/* Action Footer */}
          {currentStatus === 'pending' ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                flexWrap: 'wrap',
                gap: '0.5rem',
                marginTop: '0.25rem'
              }}
            >
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSubmitting || disabled}
                className="btn btn-secondary"
                style={{
                  padding: '0.55rem 0.9rem',
                  fontSize: '0.84rem',
                  borderRadius: '10px',
                  minHeight: '42px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  flex: '0 1 auto',
                  cursor: isSubmitting || disabled ? 'not-allowed' : 'pointer'
                }}
              >
                <XCircle size={15} />
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSubmitting || disabled || rows.length === 0}
                className="btn btn-primary"
                style={{
                  padding: '0.55rem 1.05rem',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  borderRadius: '10px',
                  minHeight: '42px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  background: '#7C3AED',
                  color: '#FFFFFF',
                  border: '1px solid rgba(196, 181, 253, 0.25)',
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.35)',
                  flex: '1 1 170px',
                  opacity: isSubmitting || disabled || rows.length === 0 ? 0.55 : 1,
                  cursor: isSubmitting || disabled || rows.length === 0 ? 'not-allowed' : 'pointer'
                }}
              >
                <CheckCircle2 size={15} />
                {isSubmitting
                  ? 'Saving...'
                  : rows.length > 1
                    ? `Confirm & Save All (${rows.length})`
                    : `Confirm & Save (${rows.length})`}
              </button>
            </div>
          ) : (
            <div
              style={{
                fontSize: '0.74rem',
                color: 'rgba(255,255,255,0.5)',
                fontStyle: 'italic',
                textAlign: 'right'
              }}
            >
              {currentStatus === 'approved' && 'All items saved and synced with Kash.'}
              {currentStatus === 'cancelled' && 'Proposal discarded by user.'}
              {currentStatus === 'expired' && 'Proposal expired after 15 minutes.'}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // STANDARD ACTION CARD (Budgets, Savings Goals, Reports)
  // =========================================================================
  return (
    <div
      className="kampuskash-action-card"
      style={{
        marginTop: '0.85rem',
        borderRadius: '14px',
        background: 'var(--bg-card)',
        border: '1.5px solid var(--border-light)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.16)',
        overflow: 'hidden',
        transition: 'opacity 0.2s ease, transform 0.2s ease',
        maxWidth: '100%',
        minWidth: 0,
        boxSizing: 'border-box'
      }}
    >
      {/* Card Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.75rem 1rem',
          background: 'var(--bg-card-subtle)',
          borderBottom: '1px solid var(--border-light)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              background: meta.badgeColor
            }}
          >
            {meta.icon}
          </span>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Proposed Action: {meta.label}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              Requires explicit confirmation before saving
            </div>
          </div>
        </div>

        <div>{renderStatusPill()}</div>
      </div>

      {/* Card Content & Details */}
      <div style={{ padding: '0.9rem 1rem' }}>
        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.65rem' }}>
          {summary || 'Review proposed financial changes'}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
            gap: '0.5rem',
            padding: '0.65rem',
            borderRadius: '10px',
            background: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-light)',
            minWidth: 0,
            boxSizing: 'border-box'
          }}
        >
          {(details?.title || action?.title) && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Goal / Title
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                {details?.title || action?.title}
              </span>
            </div>
          )}

          {amount !== undefined && amount !== null && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {actionType === 'CREATE_SAVINGS_GOAL' || actionType === 'UPDATE_SAVINGS_GOAL' ? 'Target Amount' : 'Amount'}
              </span>
              <span style={{ fontSize: '0.95rem', fontWeight: 800, color: details?.type === 'income' ? 'var(--income, #10B981)' : 'var(--text-main)' }}>
                RM{Number(amount).toFixed(2)}
              </span>
            </div>
          )}

          {category && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Category
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.3rem', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                <Tag size={12} color="var(--primary)" />
                {category}
              </span>
            </div>
          )}

          {account && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Account
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.3rem', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                <CreditCard size={12} color="var(--income)" />
                {account}
              </span>
            </div>
          )}

          {date && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {actionType === 'CREATE_SAVINGS_GOAL' || actionType === 'UPDATE_SAVINGS_GOAL' ? 'Target Date' : 'Date'}
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.3rem', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                <Calendar size={12} color="var(--text-muted)" />
                {date}
              </span>
            </div>
          )}

          {details?.period && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Period
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                {details.period}
              </span>
            </div>
          )}

          {details?.currentAmount !== undefined && (
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Initial Deposit
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                RM{Number(details.currentAmount).toFixed(2)}
              </span>
            </div>
          )}
        </div>

        {actionError && (
          <div
            style={{
              marginTop: '0.6rem',
              padding: '0.45rem 0.65rem',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              fontSize: '0.78rem',
              color: 'var(--expense, #EF4444)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <AlertCircle size={14} />
            <span>{actionError}</span>
          </div>
        )}

        {currentStatus === 'pending' ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '0.5rem',
              marginTop: '0.85rem'
            }}
          >
            <button
              type="button"
              onClick={handleCancel}
              disabled={isSubmitting || disabled}
              className="btn btn-secondary"
              style={{
                padding: '0.55rem 0.95rem',
                fontSize: '0.85rem',
                borderRadius: '8px',
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                flex: '1 1 auto',
                cursor: isSubmitting || disabled ? 'not-allowed' : 'pointer'
              }}
            >
              <XCircle size={15} />
              Cancel
            </button>

            <button
              type="button"
              onClick={handleConfirm}
              disabled={isSubmitting || disabled}
              className="btn btn-primary"
              style={{
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 700,
                borderRadius: '8px',
                minHeight: '44px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem',
                background: 'linear-gradient(135deg, var(--primary) 0%, var(--primary-hover) 100%)',
                color: 'var(--text-on-primary, #FFFFFF)',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                flex: '1 1 auto',
                cursor: isSubmitting || disabled ? 'not-allowed' : 'pointer'
              }}
            >
              <CheckCircle2 size={15} />
              {isSubmitting ? 'Processing...' : 'Confirm & Save'}
            </button>
          </div>
        ) : (
          <div
            style={{
              marginTop: '0.65rem',
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              fontStyle: 'italic',
              textAlign: 'right'
            }}
          >
            {currentStatus === 'approved' && 'Action executed and verified.'}
            {currentStatus === 'cancelled' && 'Proposal discarded by user.'}
            {currentStatus === 'expired' && 'Action proposal expired after 15 minutes.'}
          </div>
        )}
      </div>
    </div>
  );
}
