import React, { useRef, useCallback } from 'react';
import { MessageSquare, Search, ArrowLeft, Bell, X, Plus, SquarePen } from 'lucide-react';
import { MESSAGES_SECTION_NAME } from '../../config/appConstants';
import { VirtualList } from '../VirtualList';
import { renderAvatar, formatConversationTimestamp } from './messagesHelpers';

const ConversationRow = React.memo(function ConversationRow({
    conv,
    isSelected,
    statusRing,
    onSelect
}) {
    const friend = conv.friendProfile || {};
    const isOnline = conv.presence?.state === 'online';
    const unread = Number(conv.unreadCount || 0);
    const lastPreview = conv.isTyping
        ? 'Typing...'
        : conv.lastMessage?.previewText ||
          (conv.isOutgoingRequest
              ? 'Request pending...'
              : conv.type === 'group'
              ? `${conv.participants?.length || 2} members`
              : 'Say hello 👋');
    const shortTime = formatConversationTimestamp(conv.lastMessageAt || conv.updatedAt);

    return (
        <button
            type="button"
            className={`kk-conv-row ${isSelected ? 'is-selected' : ''}`}
            onClick={() => onSelect(conv.id, { skipRead: conv.isIncomingRequest })}
        >
            {renderAvatar(friend, 48, true, isOnline, statusRing)}
            <div style={{ flex: 1, minWidth: 0 }}>
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 2
                    }}
                >
                    <span
                        style={{
                            fontWeight: unread > 0 || conv.isIncomingRequest ? 700 : 600,
                            fontSize: '0.9rem',
                            color: 'var(--text-main)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                        }}
                    >
                        {friend.displayName || 'Student'}
                    </span>
                    {conv.isOutgoingRequest && (
                        <span
                            style={{
                                padding: '1px 7px',
                                borderRadius: 999,
                                background: 'color-mix(in srgb, var(--primary) 15%, transparent)',
                                color: 'var(--accent-fg, var(--primary))',
                                fontSize: '0.64rem',
                                fontWeight: 700,
                                flexShrink: 0
                            }}
                        >
                            Requested
                        </span>
                    )}
                </div>

                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: '0.8rem',
                        color: conv.isTyping
                            ? 'var(--accent-fg, var(--primary))'
                            : unread > 0
                            ? 'var(--text-main)'
                            : 'var(--text-muted)',
                        fontWeight: unread > 0 || conv.isTyping ? 600 : 400
                    }}
                >
                    <span
                        style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            fontStyle: conv.isTyping ? 'italic' : 'normal',
                            minWidth: 0
                        }}
                    >
                        {lastPreview}
                    </span>
                    {shortTime && (
                        <span style={{ color: 'var(--text-muted)', flexShrink: 0, fontWeight: 400 }}>
                            · {shortTime}
                        </span>
                    )}
                </div>
            </div>
            {(unread > 0 || conv.isIncomingRequest) && (
                <span
                    aria-label={
                        conv.isIncomingRequest
                            ? 'Pending message request'
                            : `${unread} unread messages`
                    }
                    style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: 'var(--primary)',
                        flexShrink: 0
                    }}
                />
            )}
        </button>
    );
});

const ConversationListPane = React.memo(function ConversationListPane({
    isMobileView,
    currentHandleLabel,
    openStatusComposer,
    onOpenSettings,
    onOpenNewChat,
    searchQuery,
    onSearchQueryChange,
    inboxView,
    onSwitchToMessages,
    onSwitchToRequests,
    requestCount,
    visibleConversations,
    activeConversationId,
    onSelectConversation,
    getStatusRingForUser,
    messageRequestsTitle = 'Message Requests',
    requestsLabel = 'Requests'
}) {
    const listScrollRef = useRef(null);

    const getConversationKey = useCallback((conv) => conv.id, []);

    const renderConversationRow = useCallback(
        (conv) => (
            <ConversationRow
                conv={conv}
                isSelected={conv.id === activeConversationId}
                statusRing={
                    conv.type !== 'group' && getStatusRingForUser
                        ? getStatusRingForUser(conv.otherParticipantId)
                        : null
                }
                onSelect={onSelectConversation}
            />
        ),
        [activeConversationId, getStatusRingForUser, onSelectConversation]
    );

    return (
        <div className={`kk-conv-pane ${isMobileView ? 'kk-conv-pane--mobile' : ''}`}>
            {/* Compact Top Row: @username + Privacy & New Chat icon-only buttons */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 18px 10px',
                    gap: 10
                }}
            >
                <div
                    style={{
                        fontFamily: "'Plus Jakarta Sans', var(--font-sans)",
                        fontWeight: 800,
                        fontSize: '1.08rem',
                        letterSpacing: '-0.02em',
                        color: 'var(--text-main)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                    }}
                >
                    {currentHandleLabel}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    {openStatusComposer && (
                        <button
                            type="button"
                            className="kk-chat-header-btn"
                            onClick={() => openStatusComposer()}
                            title="Add 24h Status"
                            aria-label="Add Status"
                            style={{ color: 'var(--accent-fg, var(--primary))' }}
                        >
                            <Plus size={19} strokeWidth={2.2} aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        className="kk-chat-header-btn"
                        onClick={onOpenSettings}
                        title="Privacy & Alerts"
                        aria-label="Privacy & Alerts"
                    >
                        <Bell size={18} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="kk-chat-header-btn"
                        onClick={onOpenNewChat}
                        title="New Chat"
                        aria-label="New Chat"
                    >
                        <SquarePen size={19} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                </div>
            </div>

            {/* Pill-Shaped Search Bar */}
            <div style={{ padding: '4px 16px 12px' }}>
                <div className="kk-conv-search-box">
                    <Search size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchQueryChange(e.target.value)}
                        placeholder="Search"
                        aria-label="Search conversations"
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-main)',
                            fontSize: '0.86rem',
                            width: '100%',
                            outline: 'none'
                        }}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => onSearchQueryChange('')}
                            aria-label="Clear search"
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                padding: 2
                            }}
                        >
                            <X size={14} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>

            {/* Header Row: Messages (Left) | Requests (Right) OR <- Message Requests */}
            {inboxView === 'requests' ? (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '2px 14px 10px'
                    }}
                >
                    <button
                        type="button"
                        onClick={onSwitchToMessages}
                        aria-label="Back to Messages"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-main)',
                            fontSize: '0.86rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '4px 4px'
                        }}
                    >
                        <ArrowLeft size={16} aria-hidden="true" />
                        <span>{messageRequestsTitle}</span>
                    </button>
                    {requestCount > 0 && (
                        <span
                            style={{
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: 'color-mix(in srgb, var(--primary) 18%, transparent)',
                                color: 'var(--accent-fg, var(--primary))',
                                fontSize: '0.7rem',
                                fontWeight: 800
                            }}
                        >
                            {requestCount}
                        </span>
                    )}
                </div>
            ) : (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '2px 18px 8px',
                        gap: 8
                    }}
                >
                    <span
                        style={{
                            fontSize: '0.84rem',
                            fontWeight: 700,
                            color: 'var(--text-main)'
                        }}
                    >
                        {MESSAGES_SECTION_NAME}
                    </span>
                    <button
                        type="button"
                        onClick={onSwitchToRequests}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            border: 'none',
                            background: 'transparent',
                            color: requestCount > 0 ? 'var(--accent-fg, var(--primary))' : 'var(--text-muted)',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '2px 0'
                        }}
                    >
                        <span>{requestsLabel}</span>
                        {requestCount > 0 && (
                            <span
                                style={{
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    background: 'color-mix(in srgb, var(--primary) 18%, transparent)',
                                    border: '1px solid color-mix(in srgb, var(--primary) 35%, transparent)',
                                    color: 'var(--accent-fg, var(--primary))',
                                    fontSize: '0.68rem',
                                    fontWeight: 800
                                }}
                            >
                                {requestCount}
                            </span>
                        )}
                    </button>
                </div>
            )}

            {/* Conversations Scroll List (Virtualized for long lists) */}
            <div ref={listScrollRef} style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px' }}>
                {visibleConversations.length === 0 ? (
                    <div
                        style={{
                            padding: '42px 20px',
                            textAlign: 'center',
                            color: 'var(--text-secondary)'
                        }}
                    >
                        <MessageSquare
                            size={36}
                            style={{ color: 'var(--primary)', marginBottom: 10, opacity: 0.85 }}
                            aria-hidden="true"
                        />
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                            {inboxView === 'requests' ? 'No message requests' : 'No conversations yet'}
                        </div>
                        {inboxView === 'requests' ? (
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 6 }}>
                                Messages from campus peers you aren&apos;t friends with yet will appear here.
                            </p>
                        ) : (
                            <button
                                type="button"
                                onClick={onOpenNewChat}
                                style={{
                                    marginTop: 12,
                                    padding: '0 18px',
                                    minHeight: 42,
                                    borderRadius: 999,
                                    border: 'none',
                                    background: 'var(--gradient-primary, var(--primary))',
                                    color: 'var(--text-on-primary, #FFFFFF)',
                                    fontWeight: 700,
                                    fontSize: '0.82rem',
                                    cursor: 'pointer'
                                }}
                            >
                                Start a Conversation
                            </button>
                        )}
                    </div>
                ) : (
                    <VirtualList
                        items={visibleConversations}
                        scrollContainerRef={listScrollRef}
                        estimateItemHeight={70}
                        overscan={8}
                        virtualizeThreshold={24}
                        getItemKey={getConversationKey}
                        renderItem={renderConversationRow}
                        ariaLabel="Conversations list"
                    />
                )}
            </div>
        </div>
    );
});

export default ConversationListPane;
