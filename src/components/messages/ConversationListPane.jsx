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
            onClick={() => onSelect(conv.id, { skipRead: conv.isIncomingRequest })}
            style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                marginBottom: 2,
                borderRadius: 12,
                border: 'none',
                background: isSelected ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background-color 150ms ease'
            }}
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
                            color: 'var(--text-main, #FAFAFA)',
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
                                padding: '1px 6px',
                                borderRadius: 999,
                                background: 'rgba(124, 58, 237, 0.16)',
                                color: '#C4B5FD',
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
                        color: conv.isTyping ? '#A78BFA' : unread > 0 ? '#FAFAFA' : '#71717A',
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
                        <span style={{ color: '#71717A', flexShrink: 0, fontWeight: 400 }}>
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
                        background: '#7C3AED',
                        boxShadow: '0 0 8px rgba(124, 58, 237, 0.7)',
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
        <div
            style={{
                width: isMobileView ? '100%' : 344,
                flexShrink: 0,
                borderRight: isMobileView ? 'none' : '1px solid rgba(255, 255, 255, 0.1)',
                display: 'flex',
                flexDirection: 'column',
                background: 'var(--bg-app, #09090B)'
            }}
        >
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
                        color: 'var(--text-main, #FAFAFA)',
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
                            onClick={() => openStatusComposer()}
                            title="Add 24h Status"
                            aria-label="Add Status"
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: '50%',
                                border: 'none',
                                background: 'transparent',
                                color: '#A78BFA',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                            }}
                        >
                            <Plus size={19} strokeWidth={2.2} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onOpenSettings}
                        title="Privacy & Alerts"
                        aria-label="Privacy & Alerts"
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-main, #E4E4E7)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                        }}
                    >
                        <Bell size={18} strokeWidth={1.9} />
                    </button>
                    <button
                        type="button"
                        onClick={onOpenNewChat}
                        title="New Chat"
                        aria-label="New Chat"
                        style={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-main, #FAFAFA)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                        }}
                    >
                        <SquarePen size={19} strokeWidth={1.9} />
                    </button>
                </div>
            </div>

            {/* Pill-Shaped Search Bar */}
            <div style={{ padding: '4px 16px 12px' }}>
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '9px 14px',
                        borderRadius: 999,
                        background: 'rgba(255, 255, 255, 0.05)',
                        border: '1px solid rgba(255, 255, 255, 0.07)'
                    }}
                >
                    <Search size={15} style={{ color: '#71717A', flexShrink: 0 }} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchQueryChange(e.target.value)}
                        placeholder="Search"
                        aria-label="Search conversations"
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-main, #FAFAFA)',
                            fontSize: '0.86rem',
                            width: '100%',
                            outline: 'none'
                        }}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => onSearchQueryChange('')}
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#71717A',
                                cursor: 'pointer',
                                padding: 2
                            }}
                        >
                            <X size={14} />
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
                            color: 'var(--text-main, #FAFAFA)',
                            fontSize: '0.86rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '4px 4px'
                        }}
                    >
                        <ArrowLeft size={16} />
                        <span>{messageRequestsTitle}</span>
                    </button>
                    {requestCount > 0 && (
                        <span
                            style={{
                                padding: '2px 7px',
                                borderRadius: 999,
                                background: 'rgba(124, 58, 237, 0.22)',
                                color: '#C4B5FD',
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
                            color: 'var(--text-main, #FAFAFA)'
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
                            color: requestCount > 0 ? '#A78BFA' : '#71717A',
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
                                    background: 'rgba(124, 58, 237, 0.22)',
                                    border: '1px solid rgba(167, 139, 250, 0.35)',
                                    color: '#DDD6FE',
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
                            style={{ color: 'var(--accent-primary)', marginBottom: 10, opacity: 0.8 }}
                        />
                        <div style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                            {inboxView === 'requests' ? 'No message requests' : 'No conversations yet'}
                        </div>
                        {inboxView === 'requests' ? (
                            <p style={{ fontSize: '0.78rem', color: '#71717A', marginTop: 6 }}>
                                Messages from campus peers you aren&apos;t friends with yet will appear here.
                            </p>
                        ) : (
                            <button
                                type="button"
                                onClick={onOpenNewChat}
                                style={{
                                    marginTop: 12,
                                    padding: '0 16px',
                                    minHeight: 40,
                                    borderRadius: 999,
                                    border: 'none',
                                    background: '#7C3AED',
                                    color: '#fff',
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
