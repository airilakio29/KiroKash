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
            style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '8px 4px' }}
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

const MessageBubbleItem = React.memo(function MessageBubbleItem({
    msg,
    userId,
    isMobileView,
    isGroupConversation,
    otherParticipantId,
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

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: isMine ? 'flex-end' : 'flex-start',
                maxWidth: '100%'
            }}
        >
            {isGroupConversation && !isMine && msg.senderName && (
                <div
                    style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: 'var(--primary)',
                        marginBottom: 2,
                        paddingLeft: 4
                    }}
                >
                    {msg.senderName}
                </div>
            )}
            <div
                style={{
                    maxWidth: isMobileView ? '84%' : '64%',
                    borderRadius: isMine ? '20px 20px 6px 20px' : '20px 20px 20px 6px',
                    padding: '10px 15px',
                    background: msg.deleted
                        ? 'rgba(255, 255, 255, 0.04)'
                        : isMine
                        ? 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)'
                        : '#18181B',
                    color: msg.deleted ? '#71717A' : isMine ? '#FFFFFF' : '#F4F4F5',
                    border: isMine ? 'none' : '1px solid rgba(255, 255, 255, 0.07)',
                    boxShadow: 'none',
                    position: 'relative'
                }}
            >
                {/* Reply Quote Header */}
                {msg.replyTo && !msg.deleted && (
                    <div
                        style={{
                            padding: '6px 10px',
                            marginBottom: 8,
                            borderRadius: 10,
                            background: isMine ? 'rgba(0,0,0,0.18)' : 'var(--bg-secondary)',
                            borderLeft: '3px solid var(--accent-secondary)',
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
                                maxHeight: 250,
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
                            background: isMine ? 'rgba(0,0,0,0.2)' : 'var(--bg-secondary)',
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
                            <MapPin size={16} />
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
                                            color: 'var(--text-primary)',
                                            fontSize: '0.73rem',
                                            fontWeight: 700,
                                            textDecoration: 'none'
                                        }}
                                    >
                                        <span>Google Maps</span>
                                        <ExternalLink size={12} />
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
                                            color: 'var(--text-primary)',
                                            fontSize: '0.73rem',
                                            fontWeight: 700,
                                            textDecoration: 'none'
                                        }}
                                    >
                                        <span>Apple Maps</span>
                                        <ExternalLink size={12} />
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
                                    <ShieldCheck size={12} />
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
                                                    color: '#ffffff',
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
                                                    color: '#ffffff',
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
                            fontSize: '0.9rem',
                            lineHeight: 1.45,
                            wordBreak: 'break-word',
                            fontStyle: msg.deleted ? 'italic' : 'normal'
                        }}
                    >
                        {msg.deleted ? '🚫 This message was deleted' : msg.text}
                    </div>
                )}

                {/* Timestamp & Read Receipt Footer */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-end',
                        gap: 5,
                        marginTop: 4,
                        fontSize: '0.68rem',
                        opacity: 0.85
                    }}
                >
                    <span>{formatMessageTime(msg.createdAt)}</span>
                    {isMine && !msg.deleted && (
                        <span
                            title={isReadByPartner ? 'Seen' : `Status: ${msg.status || 'sent'}`}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                fontWeight: 700
                            }}
                        >
                            {isReadByPartner ? (
                                <>
                                    <CheckCheck size={13} />
                                    <span>Seen</span>
                                </>
                            ) : (
                                <>
                                    <Check size={13} />
                                    <span>Delivered</span>
                                </>
                            )}
                        </span>
                    )}
                </div>
            </div>

            {/* Active Emoji Reactions Pill */}
            {reactionEntries.length > 0 && !msg.deleted && (
                <div
                    style={{
                        display: 'flex',
                        gap: 4,
                        marginTop: 3,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-primary)',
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

            {/* Message Action Controls (Reply, React, Copy, Delete own) */}
            {!msg.deleted && (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        marginTop: 4
                    }}
                >
                    <button
                        type="button"
                        onClick={() => onToggleReactionPicker(msg.id)}
                        title="React"
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: 2,
                            display: 'inline-flex',
                            alignItems: 'center'
                        }}
                    >
                        <Smile size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => onReply(msg)}
                        title="Reply"
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: 2,
                            display: 'inline-flex',
                            alignItems: 'center'
                        }}
                    >
                        <Reply size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={() => onCopy(msg)}
                        title="Copy text"
                        style={{
                            border: 'none',
                            background: 'transparent',
                            color: isCopied ? 'var(--accent-green)' : 'var(--text-muted)',
                            cursor: 'pointer',
                            padding: 2,
                            display: 'inline-flex',
                            alignItems: 'center'
                        }}
                    >
                        <Copy size={14} />
                    </button>
                    {isMine && (
                        <button
                            type="button"
                            onClick={() => onDelete(msg.id)}
                            title="Delete your message"
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--text-muted)',
                                cursor: 'pointer',
                                padding: 2,
                                display: 'inline-flex',
                                alignItems: 'center'
                            }}
                        >
                            <Trash2 size={14} />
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
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-primary)',
                        boxShadow: 'var(--shadow-card)'
                    }}
                >
                    {MESSAGE_REACTIONS.map((emoji) => (
                        <button
                            key={emoji}
                            type="button"
                            onClick={() => onToggleReaction(msg.id, emoji)}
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
