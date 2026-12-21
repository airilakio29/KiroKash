import React from 'react';
import {
    MapPin,
    Smile,
    Reply,
    Copy,
    Trash2,
    Check,
    CheckCheck,
    ExternalLink,
    ShieldCheck
} from 'lucide-react';
import { DEMO_WALLET, MESSAGE_TYPES, MESSAGE_REACTIONS } from '../../config/appConstants';
import { DEMO_P2P_BANNER_TEXT } from '../../services/demoWalletService';
import { SkeletonBox } from '../Skeleton';
import { formatMessageTime } from './messagesHelpers';

export const MessagesListSkeleton = React.memo(function MessagesListSkeleton() {
    return (
        <div
            aria-label="Loading messages"
            aria-busy="true"
            className="kk-chat-column"
            style={{ gap: 12, padding: '8px 4px' }}
        >
            {[
                { mine: false, width: '58%', height: 48 },
                { mine: true, width: '48%', height: 44 },
                { mine: false, width: '66%', height: 64 },
                { mine: true, width: '52%', height: 48 },
                { mine: false, width: '42%', height: 42 }
            ].map((row, idx) => (
                <div
                    key={idx}
                    style={{
                        display: 'flex',
                        justifyContent: row.mine ? 'flex-end' : 'flex-start'
                    }}
                >
                    <SkeletonBox
                        width={row.width}
                        height={row.height}
                        radius={row.mine ? '20px 20px 6px 20px' : '20px 20px 20px 6px'}
                    />
                </div>
            ))}
        </div>
    );
});

const MessageBubbleTail = React.memo(function MessageBubbleTail({ isMine }) {
    return (
        <svg
            className={`kk-msg-tail ${isMine ? 'kk-msg-tail--mine' : 'kk-msg-tail--theirs'}`}
            viewBox="0 0 11 14"
            fill="currentColor"
            aria-hidden="true"
        >
            {isMine ? (
                <path d="M0 0 C1 6 5 11 11 13.5 C6 13.5 2 12.2 0 10 Z" />
            ) : (
                <path d="M11 0 C10 6 6 11 0 13.5 C5 13.5 9 12.2 11 10 Z" />
            )}
        </svg>
    );
});

const MessageBubbleItem = React.memo(function MessageBubbleItem({
    msg,
    userId,
    isMobileView,
    isGroupConversation,
    otherParticipantId,
    isFirstInGroup = true,
    isLastInGroup = true,
    isSingleInGroup = true,
    demoP2PRequests,
    demoP2PSplitBills,
    isReactionPickerOpen,
    isCopied,
    onOpenLightbox,
    onSelectPaymentCardDetail,
    onRespondPaymentCardRequest,
    onPaySplitShareFromCard,
    onToggleReactionPicker,
    onToggleReaction,
    onReply,
    onCopy,
    onDelete
}) {
    const isMine = msg.senderId === userId;
    const isReadByPartner =
        Array.isArray(msg.readBy) && msg.readBy.includes(otherParticipantId);
    const reactionEntries = Object.entries(msg.reactions || {});

    const posClass = isSingleInGroup
        ? 'kk-pos-single'
        : isFirstInGroup
        ? 'kk-pos-first'
        : isLastInGroup
        ? 'kk-pos-last'
        : 'kk-pos-middle';

    const showTail = isLastInGroup && !msg.deleted;

    const rowClasses = [
        'kk-msg-row',
        isMine ? 'kk-msg-row--mine' : 'kk-msg-row--theirs',
        isLastInGroup ? 'kk-msg-row--spaced' : 'kk-msg-row--tight'
    ].join(' ');

    const bubbleClasses = [
        'kk-msg-bubble',
        isMobileView ? 'kk-msg-bubble--mobile' : '',
        msg.deleted
            ? 'kk-msg-bubble--deleted'
            : isMine
            ? 'kk-msg-bubble--mine'
            : 'kk-msg-bubble--theirs',
        posClass
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={rowClasses}>
            {isGroupConversation && !isMine && isFirstInGroup && msg.senderName && (
                <div
                    style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: 'var(--accent-fg, var(--primary))',
                        marginBottom: 3,
                        paddingLeft: 6
                    }}
                >
                    {msg.senderName}
                </div>
            )}

            <div className="kk-msg-bubble-wrap">
                <div className={bubbleClasses}>
                    {showTail && <MessageBubbleTail isMine={isMine} />}

                    {/* Reply Quote Header */}
                    {msg.replyTo && !msg.deleted && (
                        <div
                            style={{
                                padding: '6px 10px',
                                marginBottom: 8,
                                borderRadius: 10,
                                background: isMine
                                    ? 'color-mix(in srgb, var(--text-on-primary, #FFFFFF) 16%, transparent)'
                                    : 'var(--bg-card-subtle)',
                                borderLeft: isMine
                                    ? '3px solid var(--text-on-primary, #FFFFFF)'
                                    : '3px solid var(--primary)',
                                fontSize: '0.75rem'
                            }}
                        >
                            <div style={{ fontWeight: 700 }}>
                                {msg.replyTo.senderName || 'Reply'}
                            </div>
                            <div
                                style={{
                                    opacity: 0.9,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                {msg.replyTo.previewText}
                            </div>
                        </div>
                    )}

                    {/* Image Message Attachment */}
                    {!msg.deleted && msg.type === MESSAGE_TYPES.IMAGE && msg.attachment && (
                        <div style={{ marginBottom: msg.text ? 8 : 4 }}>
                            <img
                                src={msg.attachment.downloadUrl}
                                alt={msg.attachment.fileName || 'Shared photo'}
                                loading="lazy"
                                onClick={() =>
                                    onOpenLightbox({
                                        url: msg.attachment.downloadUrl,
                                        caption: msg.text,
                                        fileName: msg.attachment.fileName
                                    })
                                }
                                style={{
                                    maxWidth: '100%',
                                    maxHeight: 260,
                                    borderRadius: 12,
                                    display: 'block',
                                    cursor: 'zoom-in',
                                    objectFit: 'cover'
                                }}
                            />
                        </div>
                    )}

                    {/* Location Message Card */}
                    {!msg.deleted && msg.type === MESSAGE_TYPES.LOCATION && msg.location && (
                        <div
                            style={{
                                padding: 10,
                                borderRadius: 12,
                                background: isMine
                                    ? 'color-mix(in srgb, var(--text-on-primary, #FFFFFF) 14%, transparent)'
                                    : 'var(--bg-card-subtle)',
                                marginBottom: 4
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    fontWeight: 700,
                                    fontSize: '0.85rem',
                                    marginBottom: 4
                                }}
                            >
                                <MapPin size={16} aria-hidden="true" />
                                <span>{msg.location.label || 'Pinned Location'}</span>
                            </div>
                            <div
                                style={{
                                    fontSize: '0.74rem',
                                    opacity: 0.88,
                                    marginBottom: 8
                                }}
                            >
                                {msg.location.lat}, {msg.location.lng}
                            </div>
                            {(() => {
                                const latNum = Number(msg.location?.lat);
                                const lngNum = Number(msg.location?.lng);
                                const validCoords =
                                    Number.isFinite(latNum) &&
                                    Number.isFinite(lngNum) &&
                                    latNum >= -90 &&
                                    latNum <= 90 &&
                                    lngNum >= -180 &&
                                    lngNum <= 180;
                                if (!validCoords) return null;
                                const coordsParam = encodeURIComponent(`${latNum},${lngNum}`);
                                const safeGoogleUrl = `https://www.google.com/maps/search/?api=1&query=${coordsParam}`;
                                const safeAppleUrl = `https://maps.apple.com/?ll=${coordsParam}`;
                                return (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                        <a
                                            href={safeGoogleUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                padding: '5px 9px',
                                                borderRadius: 8,
                                                background: 'var(--bg-card)',
                                                color: 'var(--text-main)',
                                                border: '1px solid var(--border-light)',
                                                fontSize: '0.73rem',
                                                fontWeight: 700,
                                                textDecoration: 'none'
                                            }}
                                        >
                                            <span>Google Maps</span>
                                            <ExternalLink size={12} aria-hidden="true" />
                                        </a>
                                        <a
                                            href={safeAppleUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 4,
                                                padding: '5px 9px',
                                                borderRadius: 8,
                                                background: 'var(--bg-card)',
                                                color: 'var(--text-main)',
                                                border: '1px solid var(--border-light)',
                                                fontSize: '0.73rem',
                                                fontWeight: 700,
                                                textDecoration: 'none'
                                            }}
                                        >
                                            <span>Apple Maps</span>
                                            <ExternalLink size={12} aria-hidden="true" />
                                        </a>
                                    </div>
                                );
                            })()}
                        </div>
                    )}

                    {/* Phase 3: Demo Payment Message Card */}
                    {DEMO_WALLET &&
                        !msg.deleted &&
                        msg.type === MESSAGE_TYPES.PAYMENT &&
                        msg.paymentMetadata &&
                        (() => {
                            const pm = msg.paymentMetadata;
                            const matchedRequest = pm.requestId
                                ? demoP2PRequests.find((r) => r.id === pm.requestId)
                                : null;
                            const matchedSplit = pm.splitBillId
                                ? demoP2PSplitBills.find((b) => b.id === pm.splitBillId)
                                : null;
                            const mySplitParticipant = matchedSplit?.participants?.find(
                                (p) => p.userId === userId
                            );
                            const liveStatus = matchedRequest
                                ? matchedRequest.status
                                : mySplitParticipant
                                ? mySplitParticipant.status
                                : pm.status || 'completed';

                            return (
                                <div
                                    onClick={() => onSelectPaymentCardDetail(pm)}
                                    style={{
                                        padding: '12px 14px',
                                        borderRadius: 14,
                                        background: 'var(--bg-card-subtle)',
                                        color: 'var(--text-main)',
                                        border: '1px solid var(--border-light)',
                                        marginBottom: 6,
                                        cursor: 'pointer'
                                    }}
                                >
                                    <div
                                        style={{
                                            fontSize: '0.64rem',
                                            fontWeight: 800,
                                            letterSpacing: '0.04em',
                                            textTransform: 'uppercase',
                                            color: 'var(--primary)',
                                            marginBottom: 4,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 4
                                        }}
                                    >
                                        <ShieldCheck size={12} aria-hidden="true" />
                                        <span>{pm.simulationBanner || DEMO_P2P_BANNER_TEXT}</span>
                                    </div>

                                    <div
                                        style={{
                                            fontWeight: 800,
                                            fontSize: '0.88rem',
                                            marginBottom: 2
                                        }}
                                    >
                                        {pm.cardTitle || 'Demo Money Sent'}
                                    </div>

                                    <div
                                        style={{
                                            fontSize: '1.35rem',
                                            fontWeight: 800,
                                            margin: '4px 0 8px'
                                        }}
                                    >
                                        RM {Number(pm.amountRM ?? pm.amount ?? 0).toFixed(2)}
                                    </div>

                                    <div
                                        style={{
                                            fontSize: '0.76rem',
                                            display: 'grid',
                                            gap: 3,
                                            opacity: 0.94
                                        }}
                                    >
                                        <div>
                                            <strong>From:</strong> {pm.senderName || 'Student'}
                                        </div>
                                        <div>
                                            <strong>To:</strong> {pm.recipientName || 'Friend'}
                                        </div>
                                        <div>
                                            <strong>Status:</strong>{' '}
                                            <span style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                                                {liveStatus}
                                            </span>
                                        </div>
                                        <div style={{ fontFamily: 'monospace', fontSize: '0.72rem' }}>
                                            <strong>Reference:</strong> {pm.referenceCode || pm.transferRefId}
                                        </div>
                                    </div>

                                    {/* Interactive Request Accept/Decline buttons for Recipient */}
                                    {pm.paymentType === 'request' &&
                                        pm.recipientId === userId &&
                                        liveStatus === 'pending' &&
                                        pm.requestId && (
                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                style={{
                                                    display: 'flex',
                                                    gap: 6,
                                                    marginTop: 10
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onRespondPaymentCardRequest(pm.requestId, 'accept')
                                                    }
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 8,
                                                        border: 'none',
                                                        background: 'var(--accent-green)',
                                                        color: 'var(--text-on-income, #ffffff)',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 800,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Accept &amp; Pay RM {Number(pm.amountRM || 0).toFixed(2)}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        onRespondPaymentCardRequest(pm.requestId, 'decline')
                                                    }
                                                    style={{
                                                        padding: '6px 10px',
                                                        borderRadius: 8,
                                                        border: '1px solid var(--border-primary)',
                                                        background: 'var(--bg-card)',
                                                        color: 'var(--text-primary)',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Decline
                                                </button>
                                            </div>
                                        )}

                                    {/* Interactive Split Bill Pay Share button for Participant */}
                                    {pm.paymentType === 'split_bill' &&
                                        pm.recipientId === userId &&
                                        liveStatus === 'pending' &&
                                        pm.splitBillId && (
                                            <div
                                                onClick={(e) => e.stopPropagation()}
                                                style={{ marginTop: 10 }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => onPaySplitShareFromCard(pm.splitBillId)}
                                                    style={{
                                                        padding: '6px 12px',
                                                        borderRadius: 8,
                                                        border: 'none',
                                                        background: 'var(--accent-green)',
                                                        color: 'var(--text-on-income, #ffffff)',
                                                        fontSize: '0.75rem',
                                                        fontWeight: 800,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    Pay Share RM {Number(pm.amountRM || 0).toFixed(2)}
                                                </button>
                                            </div>
                                        )}
                                </div>
                            );
                        })()}

                    {/* Text Body */}
                    {(msg.text || msg.deleted) && (
                        <div
                            style={{
                                fontStyle: msg.deleted ? 'italic' : 'normal',
                                whiteSpace: 'pre-wrap'
                            }}
                        >
                            {msg.deleted ? 'This message was deleted' : msg.text}
                        </div>
                    )}

                    {/* Compact Timestamp & Delivered/Read Ticks inside Bubble */}
                    <div className="kk-msg-meta">
                        <span>{formatMessageTime(msg.createdAt)}</span>
                        {isMine && !msg.deleted && (
                            <span
                                className={`kk-msg-tick ${isReadByPartner ? 'kk-msg-tick--read' : ''}`}
                                title={isReadByPartner ? 'Read' : 'Delivered'}
                                aria-label={isReadByPartner ? 'Read' : 'Delivered'}
                            >
                                {isReadByPartner ? (
                                    <CheckCheck size={14} strokeWidth={2.2} aria-hidden="true" />
                                ) : (
                                    <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                                )}
                            </span>
                        )}
                    </div>
                </div>

                {/* Desktop Hover Actions beside bubble */}
                {!msg.deleted && !isMobileView && (
                    <div className={`kk-msg-actions ${isReactionPickerOpen ? 'is-open' : ''}`}>
                        <button
                            type="button"
                            className="kk-msg-action-btn"
                            onClick={() => onToggleReactionPicker(msg.id)}
                            title="React"
                            aria-label="React to message"
                        >
                            <Smile size={14} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className="kk-msg-action-btn"
                            onClick={() => onReply(msg)}
                            title="Reply"
                            aria-label="Reply to message"
                        >
                            <Reply size={14} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            className="kk-msg-action-btn"
                            onClick={() => onCopy(msg)}
                            title="Copy text"
                            aria-label="Copy message text"
                            style={isCopied ? { color: 'var(--income)' } : undefined}
                        >
                            <Copy size={14} aria-hidden="true" />
                        </button>
                        {isMine && (
                            <button
                                type="button"
                                className="kk-msg-action-btn"
                                onClick={() => onDelete(msg.id)}
                                title="Delete message"
                                aria-label="Delete your message"
                            >
                                <Trash2 size={14} aria-hidden="true" />
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Active Emoji Reactions Pill */}
            {reactionEntries.length > 0 && !msg.deleted && (
                <div
                    style={{
                        display: 'inline-flex',
                        gap: 4,
                        marginTop: 3,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--surface-solid, var(--bg-card))',
                        border: '1px solid var(--border-light)',
                        boxShadow: 'var(--shadow-sm)',
                        fontSize: '0.76rem'
                    }}
                >
                    {reactionEntries.map(([uid, emoji]) => (
                        <span key={uid} title={uid === userId ? 'You' : 'Friend'}>
                            {emoji}
                        </span>
                    ))}
                </div>
            )}

            {/* Mobile Tap Action Controls (shown neatly below last bubble or when reaction picker open) */}
            {!msg.deleted && isMobileView && (isLastInGroup || isReactionPickerOpen) && (
                <div className={`kk-msg-actions ${isReactionPickerOpen ? 'is-open' : ''}`}>
                    <button
                        type="button"
                        className="kk-msg-action-btn"
                        onClick={() => onToggleReactionPicker(msg.id)}
                        title="React"
                        aria-label="React to message"
                    >
                        <Smile size={14} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="kk-msg-action-btn"
                        onClick={() => onReply(msg)}
                        title="Reply"
                        aria-label="Reply to message"
                    >
                        <Reply size={14} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="kk-msg-action-btn"
                        onClick={() => onCopy(msg)}
                        title="Copy text"
                        aria-label="Copy message text"
                        style={isCopied ? { color: 'var(--income)' } : undefined}
                    >
                        <Copy size={14} aria-hidden="true" />
                    </button>
                    {isMine && (
                        <button
                            type="button"
                            className="kk-msg-action-btn"
                            onClick={() => onDelete(msg.id)}
                            title="Delete message"
                            aria-label="Delete your message"
                        >
                            <Trash2 size={14} aria-hidden="true" />
                        </button>
                    )}
                </div>
            )}

            {/* Reaction Emoji Picker Popover */}
            {isReactionPickerOpen && !msg.deleted && (
                <div
                    style={{
                        display: 'flex',
                        gap: 6,
                        marginTop: 4,
                        padding: '6px 10px',
                        borderRadius: 999,
                        background: 'var(--surface-solid, var(--bg-card))',
                        border: '1px solid var(--border-light)',
                        boxShadow: 'var(--shadow-card)'
                    }}
                >
                    {MESSAGE_REACTIONS.map((emoji) => (
                        <button
                            key={emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, emoji)}
                            aria-label={`React with ${emoji}`}
                            style={{
                                border: 'none',
                                background: 'transparent',
                                fontSize: '1.05rem',
                                cursor: 'pointer',
                                padding: '2px 4px'
                            }}
                        >
                            {emoji}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
});

export default MessageBubbleItem;
