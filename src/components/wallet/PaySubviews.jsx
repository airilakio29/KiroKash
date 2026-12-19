import React, { useCallback } from 'react';
import {
  Search,
  Star,
  HandCoins,
  Split,
  PlusCircle,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight
} from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { VirtualList } from '../VirtualList';
import { WALLET_MAX_PER_TRANSFER, WALLET_DAILY_LIMIT } from '../../config/appConstants';
import { KAMPUSKASH_ACCOUNT_ID } from '../../services/accountService';

export const PayTransferBody = React.memo(function PayTransferBody({
  selectedRecipient,
  setSelectedRecipient,
  transferSearch,
  setTransferSearch,
  combinedRecipientsList,
  handleSelectTransferRecipient,
  favouritesMap,
  toggleFavourite,
  searchResults,
  transferAmount,
  setTransferAmount,
  transferNote,
  setTransferNote,
  selectedSourceAccountId,
  setSelectedSourceAccountId,
  wallet,
  otherAccounts,
  dailyTransferred,
  flowError,
  handleContinueTransferReview
}) {
  return (
    <div className="pay-transfer-container">
      {!selectedRecipient ? (
        <div className="pay-recipient-selector-step">
          <label className="form-label">Search Recipient by @username or Name</label>
          <div className="search-input-wrapper" style={{ marginBottom: '1.25rem' }}>
            <Search size={16} className="search-icon" />
            <input
              type="text"
              placeholder="Search fellow students..."
              className="form-control search-input"
              value={transferSearch}
              onChange={(e) => setTransferSearch(e.target.value)}
              autoFocus
            />
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <div className="pay-section-subtitle-bar">
              <Star size={14} color="#FBBF24" />
              <span>Favourites &amp; Followed Friends</span>
            </div>
            <div className="pay-recipients-pill-scroll">
              {combinedRecipientsList.map((p) => (
                <div
                  key={p.id}
                  className="pay-recipient-chip pressable"
                  onClick={() => handleSelectTransferRecipient(p)}
                  role="button"
                  tabIndex={0}
                >
                  <UserAvatar avatar={p.avatarId || p.avatar || 'cat'} name={p.name || p.displayName} size={36} />
                  <div className="pay-chip-meta">
                    <strong>{p.name || p.displayName}</strong>
                    <small>@{p.handle}</small>
                  </div>
                  <button
                    type="button"
                    className={`pay-fav-star-btn ${favouritesMap[p.id] ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavourite(p);
                    }}
                    title={favouritesMap[p.id] ? 'Remove from favourites' : 'Star as favourite'}
                  >
                    <Star size={13} fill={favouritesMap[p.id] ? '#FBBF24' : 'none'} color="#FBBF24" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {transferSearch.trim() && (
            <div>
              <div className="pay-section-subtitle-bar">
                <span>Search Results</span>
              </div>
              {searchResults.length === 0 ? (
                <div className="pay-empty-note">No students found matching &ldquo;{transferSearch}&rdquo;</div>
              ) : (
                <div className="pay-search-results-list">
                  {searchResults.map((p) => (
                    <div
                      key={p.id}
                      className="pay-search-result-row pressable"
                      onClick={() => handleSelectTransferRecipient(p)}
                      role="button"
                      tabIndex={0}
                    >
                      <UserAvatar avatar={p.avatarId || p.avatar || 'cat'} name={p.displayName} size={40} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{p.displayName}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          @{p.handle} · {p.university}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectTransferRecipient(p);
                        }}
                      >
                        Select
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="pay-transfer-form-step">
          <div className="pay-chosen-recipient-card">
            <UserAvatar
              avatar={selectedRecipient.avatarId || selectedRecipient.avatar || 'cat'}
              name={selectedRecipient.name || selectedRecipient.displayName}
              size={46}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                {selectedRecipient.name || selectedRecipient.displayName}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                @{selectedRecipient.handle}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedRecipient(null)}
            >
              Change
            </button>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label className="form-label">Transfer Amount (RM)</label>
            <div className="input-prefix-wrapper">
              <span className="input-prefix">RM</span>
              <input
                type="number"
                step="0.01"
                min="0.5"
                max={WALLET_MAX_PER_TRANSFER}
                placeholder="0.00"
                className="form-control"
                style={{ paddingLeft: '2.8rem', fontSize: '1.25rem', fontWeight: 700 }}
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                autoFocus
                required
              />
            </div>
            <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
              {['5', '10', '20', '50', '100'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTransferAmount(amt)}
                >
                  RM {amt}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label className="form-label">Optional Note</label>
            <input
              type="text"
              maxLength={100}
              placeholder="e.g. Futsal court share, textbook, lunch"
              className="form-control"
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <label className="form-label">Source Account</label>
            <select
              className="form-control"
              value={selectedSourceAccountId}
              onChange={(e) => setSelectedSourceAccountId(e.target.value)}
            >
              <option value={KAMPUSKASH_ACCOUNT_ID}>
                KampusKash Demo (Available: RM {Number(wallet?.balance ?? 0).toFixed(2)})
              </option>
              {otherAccounts.map((a) => (
                <option key={a.accountId} value={a.accountId}>
                  {a.accountName} (Available: RM {Number(a.balance).toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          <div className="pay-limits-note">
            Max RM200.00 per transfer • Remaining today: RM {Math.max(0, WALLET_DAILY_LIMIT - dailyTransferred).toFixed(2)}
          </div>

          {flowError && <div className="pay-error-banner">{flowError}</div>}

          <div className="pay-modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setSelectedRecipient(null)}
            >
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleContinueTransferReview}
            >
              Review Transfer
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export const PayRequestBody = React.memo(function PayRequestBody({
  requestMode,
  setRequestMode,
  handleSendRequest,
  requestRecipient,
  setRequestRecipient,
  combinedRecipientsList,
  requestAmount,
  setRequestAmount,
  requestSplitTotal,
  setRequestSplitTotal,
  requestNote,
  setRequestNote,
  flowError,
  isSendingRequest
}) {
  return (
    <div className="pay-request-container">
      <div className="pay-segmented-mode-bar">
        <button
          type="button"
          className={`pay-mode-btn ${requestMode === 'request' ? 'active' : ''}`}
          onClick={() => setRequestMode('request')}
        >
          <HandCoins size={15} /> Request Money
        </button>
        <button
          type="button"
          className={`pay-mode-btn ${requestMode === 'split' ? 'active' : ''}`}
          onClick={() => setRequestMode('split')}
        >
          <Split size={15} /> Split with a Friend (50/50)
        </button>
      </div>

      <form onSubmit={handleSendRequest} className="pay-request-form">
        <div style={{ marginBottom: '1.25rem' }}>
          <label className="form-label">Select Friend</label>
          {requestRecipient ? (
            <div className="pay-chosen-recipient-card">
              <UserAvatar
                avatar={requestRecipient.avatarId || requestRecipient.avatar || 'cat'}
                name={requestRecipient.name || requestRecipient.displayName}
                size={42}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>{requestRecipient.name || requestRecipient.displayName}</strong>
                <div className="pay-recipient-handle">@{requestRecipient.handle}</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setRequestRecipient(null)}
              >
                Change
              </button>
            </div>
          ) : (
            <div className="pay-recipients-pill-scroll">
              {combinedRecipientsList.map((p) => (
                <div
                  key={p.id}
                  className="pay-recipient-chip pressable"
                  onClick={() => setRequestRecipient(p)}
                  role="button"
                  tabIndex={0}
                >
                  <UserAvatar avatar={p.avatarId || p.avatar || 'cat'} name={p.name || p.displayName} size={34} />
                  <div className="pay-chip-meta">
                    <strong>{p.name || p.displayName}</strong>
                    <small>@{p.handle}</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {requestMode === 'request' ? (
          <div style={{ marginBottom: '1rem' }}>
            <label className="form-label">Request Amount (RM)</label>
            <div className="input-prefix-wrapper">
              <span className="input-prefix">RM</span>
              <input
                type="number"
                step="0.01"
                min="1"
                max={WALLET_MAX_PER_TRANSFER}
                placeholder="0.00"
                className="form-control"
                style={{ paddingLeft: '2.8rem' }}
                value={requestAmount}
                onChange={(e) => setRequestAmount(e.target.value)}
                required
              />
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: '1rem' }}>
            <label className="form-label">Total Bill Amount (RM)</label>
            <div className="input-prefix-wrapper">
              <span className="input-prefix">RM</span>
              <input
                type="number"
                step="0.01"
                min="2"
                max={WALLET_MAX_PER_TRANSFER * 2}
                placeholder="0.00"
                className="form-control"
                style={{ paddingLeft: '2.8rem' }}
                value={requestSplitTotal}
                onChange={(e) => setRequestSplitTotal(e.target.value)}
                required
              />
            </div>
            {Number(requestSplitTotal) > 0 && (
              <div className="pay-split-calculation-card">
                <div className="pay-split-col">
                  <span>You Pay</span>
                  <strong>RM {(Number(requestSplitTotal) / 2).toFixed(2)}</strong>
                </div>
                <div className="pay-split-divider">•</div>
                <div className="pay-split-col">
                  <span>Friend Pays</span>
                  <strong>RM {(Number(requestSplitTotal) / 2).toFixed(2)}</strong>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={{ marginBottom: '1.25rem' }}>
          <label className="form-label">Reason / Note</label>
          <input
            type="text"
            placeholder={requestMode === 'split' ? 'e.g. Dinner at Warung Kak Som' : 'e.g. Printing share, snacks'}
            className="form-control"
            value={requestNote}
            onChange={(e) => setRequestNote(e.target.value)}
          />
        </div>

        {flowError && <div className="pay-error-banner">{flowError}</div>}

        <button
          type="submit"
          className="btn btn-primary"
          style={{ width: '100%', height: '46px', fontSize: '0.92rem' }}
          disabled={isSendingRequest}
        >
          {isSendingRequest
            ? 'Sending...'
            : requestMode === 'split'
              ? 'Send 50/50 Split Request'
              : 'Send Payment Request'}
        </button>
      </form>
    </div>
  );
});

const PayHistoryRow = React.memo(function PayHistoryRow({ item, walletUserId, onOpenReceipt }) {
  const isSent = item.senderId === walletUserId;
  const isTopup = item.type === 'topup';
  return (
    <div
      className="pay-history-item-row pressable"
      onClick={() => (onOpenReceipt ? onOpenReceipt(item.id) : null)}
      role="button"
      tabIndex={0}
    >
      <div className="pay-history-item-icon">
        {isTopup ? (
          <PlusCircle size={20} color="var(--primary)" />
        ) : isSent ? (
          <ArrowUpRight size={20} color="var(--expense)" />
        ) : (
          <ArrowDownLeft size={20} color="var(--income)" />
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="pay-history-title">
          {isTopup
            ? item.senderName || 'Added Demo Money'
            : isSent
              ? `To: ${item.receiverName || item.receiverHandle}`
              : `From: ${item.senderName || item.senderHandle}`}
        </div>
        <div className="pay-history-meta">
          {new Date(item.createdAt).toLocaleDateString('en-MY', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
          })}
          {item.note ? ` · "${item.note}"` : ''}
        </div>
      </div>

      <div style={{ textAlign: 'right' }}>
        <div
          className="pay-history-amount"
          style={{
            color: isSent && !isTopup ? 'var(--expense)' : 'var(--income)'
          }}
        >
          {isSent && !isTopup ? '-' : '+'} RM {Number(item.amount).toFixed(2)}
        </div>
        <span className="badge badge-income" style={{ fontSize: '0.65rem' }}>
          Completed
        </span>
      </div>
      <ChevronRight size={16} color="var(--text-muted)" />
    </div>
  );
});

export const PayHistoryBody = React.memo(function PayHistoryBody({
  historySearch,
  setHistorySearch,
  historyFilter,
  setHistoryFilter,
  filteredHistory,
  walletUserId,
  openWalletReceiptById
}) {
  const renderHistoryItem = useCallback(
    (item) => (
      <PayHistoryRow
        item={item}
        walletUserId={walletUserId}
        onOpenReceipt={openWalletReceiptById}
      />
    ),
    [walletUserId, openWalletReceiptById]
  );

  return (
    <div className="pay-history-container">
      <div className="pay-history-controls-row">
        <div className="search-input-wrapper" style={{ flex: 1 }}>
          <Search size={15} className="search-icon" />
          <input
            type="text"
            placeholder="Search transactions, notes, codes..."
            className="form-control search-input"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
          />
        </div>

        <div className="pay-filter-chips-row">
          {['all', 'sent', 'received', 'topup'].map((f) => (
            <button
              key={f}
              type="button"
              className={`pay-filter-chip ${historyFilter === f ? 'active' : ''}`}
              onClick={() => setHistoryFilter(f)}
            >
              {f === 'all' ? 'All' : f === 'topup' ? 'Top Ups' : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {filteredHistory.length === 0 ? (
        <div className="pay-empty-note">No transactions found matching your criteria.</div>
      ) : (
        <VirtualList
          items={filteredHistory}
          estimateItemHeight={74}
          overscan={6}
          virtualizeThreshold={20}
          gap={8}
          className="pay-history-list"
          getItemKey={(item) => item.id}
          renderItem={renderHistoryItem}
          ariaLabel="Wallet transaction history"
        />
      )}
    </div>
  );
});
