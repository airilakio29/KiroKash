import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    MessageSquare,
    Search,
    Send,
    Image as ImageIcon,
    MapPin,
    Smile,
    Reply,
    Copy,
    Trash2,
    ArrowLeft,
    Check,
    CheckCheck,
    MoreVertical,
    ShieldOff,
    Flag,
    Bell,
    Eye,
    X,
    ExternalLink,
    Plus,
    Loader2,
    Sparkles,
    ChevronUp,
    UserCheck,
    Wallet,
    HandCoins,
    Split,
    ShieldCheck,
    CheckCircle2,
    SquarePen,
    Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { useVisualViewport, useIosBodyScrollLock } from '../hooks/useVisualViewport';
import { DEMO_P2P_BANNER_TEXT } from '../services/demoWalletService';
import UserAvatar from '../components/UserAvatar';
import { getAvatarSvg } from '../components/Avatars';
import NewChatModal from '../components/messages/NewChatModal';
import {
    DEMO_WALLET,
    MESSAGES_SECTION_NAME,
    MESSAGE_TYPES,
    MESSAGE_REACTIONS,
    MESSAGES_PAGE_SIZE
} from '../config/appConstants';
import {
    startDirectConversationOrRequest,
    createGroupChatConversation,
    acceptMessageRequest,
    deleteMessageRequest,
    getUserConversations,
    subscribeToConversationMessages,
    sendMessage,
    markConversationRead,
    toggleMessageReaction,
    deleteMessage,
    validateChatImageFile,
    uploadConversationImage,
    prepareLocationSharePayload,
    requestBrowserLocationWithConsent,
    setTypingIndicator,
    getActiveTypingUsers,
    getUserPresenceForViewer,
    getMessagingNotificationPrefs,
    updateMessagingNotificationPrefs,
    requestMessagingNotificationPermission
} from '../services/messengerService';

const CAMPUS_QUICK_LOCATIONS = [
    { label: 'UM Central Library (Perpustakaan Utama)', lat: 3.1209, lng: 101.6538 },
    { label: 'Kolej Kediaman Cafeteria Hub', lat: 3.1245, lng: 101.6512 },
    { label: 'Student Union Study Lounge', lat: 3.1198, lng: 101.6564 }
];

function renderAvatar(profile, size = 44, showOnlineDot = false, isOnline = false, statusRing = null) {
    const avatarId = profile?.avatarId || profile?.avatar || 'cat';
    const groupEmoji =
        profile?.groupIcon ||
        (typeof avatarId === 'string' && avatarId.startsWith('emoji:') ? avatarId.slice(6) : '');
    const isCustomOrPreset =
        typeof avatarId === 'string' &&
        (avatarId.startsWith('preset-') || avatarId.startsWith('data:') || avatarId.startsWith('http'));

    const core = (
        <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
            {groupEmoji ? (
                <div
                    style={{
                        width: size,
                        height: size,
                        borderRadius: '50%',
                        background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.34), rgba(167, 139, 250, 0.16))',
                        border: '1.5px solid rgba(167, 139, 250, 0.45)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: Math.round(size * 0.48),
                        lineHeight: 1
                    }}
                >
                    {groupEmoji}
                </div>
            ) : isCustomOrPreset ? (
                <UserAvatar avatar={avatarId} name={profile?.displayName || 'Student'} size={size} />
            ) : (
                <div
                    style={{
                        width: size,
                        height: size,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        background: 'var(--bg-secondary)',
                        border: '2px solid var(--border-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                    }}
                >
                    {getAvatarSvg(avatarId)}
                </div>
            )}
            {showOnlineDot && !profile?.isGroup && (
                <span
                    title={isOnline ? 'Online' : 'Offline'}
                    style={{
                        position: 'absolute',
                        bottom: 1,
                        right: 1,
                        width: Math.max(10, Math.round(size * 0.26)),
                        height: Math.max(10, Math.round(size * 0.26)),
                        borderRadius: '50%',
                        background: isOnline ? 'var(--accent-green)' : 'var(--text-muted)',
                        border: '2px solid var(--bg-card)'
                    }}
                />
            )}
        </div>
    );

    if (statusRing?.hasActive && !profile?.isGroup) {
        return (
            <span
                className={`kk-status-ring ${
                    statusRing.hasUnviewed ? 'kk-status-ring--unviewed' : 'kk-status-ring--viewed'
                }`}
            >
                <span className="kk-status-ring-inner">{core}</span>
            </span>
        );
    }

    return core;
}

function formatMessageTime(iso) {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

function formatConversationTimestamp(iso) {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        const now = new Date();
        const sameDay = d.toDateString() === now.toDateString();
        if (sameDay) {
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    } catch {
        return '';
    }
}

function formatLastSeen(iso) {
    if (!iso) return 'Offline';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return 'Offline';
        return `Last seen ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
        return 'Offline';
    }
}

export default function MessagesView() {
    const { user } = useAuth();
    const {
        publicProfile,
        friendsList = [],
        blockedUserIds = [],
        searchPublicProfiles,
        conversations: contextConversations = [],
        activeConversationId,
        setActiveConversationId,
        setSelectedPublicProfileId,
        updatePrivacySettings,
        block,
        unblock,
        report,
        refreshSocialAndWalletState,
        demoP2PWallet,
        demoP2PRequests = [],
        demoP2PSplitBills = [],
        sendSocialDemoMoney,
        requestSocialDemoMoney,
        respondSocialDemoRequest,
        createSocialDemoSplitBill,
        paySocialDemoSplitBill,
        getStatusRingForUser,
        openStatusComposer,
        openStatusViewer
    } = useSocialWallet() || {};

    const userId = user?.id;

    // Responsive mobile detection + jitter-free rAF VisualViewport keyboard tracking (iOS/Android)
    const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 860 : false));
    const chatContainerRef = useRef(null);
    const messagesScrollRef = useRef(null);

    const scrollMessagesToBottom = useCallback((smooth = true) => {
        const el = messagesScrollRef.current;
        if (el && typeof el.scrollTo === 'function') {
            el.scrollTo({
                top: el.scrollHeight,
                behavior: smooth ? 'smooth' : 'auto'
            });
        } else if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
            messagesEndRef.current.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
        }
    }, []);

    const { isMobileViewport, isKeyboardOpen } = useVisualViewport({
        targetRef: chatContainerRef,
        enabled: isMobileView && Boolean(activeConversationId),
        onViewportResize: ({ shrunk }) => {
            if (shrunk) {
                scrollMessagesToBottom(true);
            }
        }
    });

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const onResize = () => {
            setIsMobileView(window.innerWidth < 860);
        };
        window.addEventListener('resize', onResize);
        return () => {
            window.removeEventListener('resize', onResize);
        };
    }, []);

    const [searchQuery, setSearchQuery] = useState('');
    const [inboxView, setInboxView] = useState('messages'); // 'messages' | 'requests'
    const [conversations, setConversations] = useState([]);
    const [pageLimit, setPageLimit] = useState(MESSAGES_PAGE_SIZE);
    const [messagePageState, setMessagePageState] = useState({
        messages: [],
        totalCount: 0,
        hasMore: false,
        oldestTimestamp: null
    });
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);

    // Composer & interaction states
    const [composerText, setComposerText] = useState('');
    const [replyingTo, setReplyingTo] = useState(null);
    const [activeReactionPickerMsgId, setActiveReactionPickerMsgId] = useState(null);
    const [copiedMsgId, setCopiedMsgId] = useState(null);
    const [toastMessage, setToastMessage] = useState(null);
    const [typingUsers, setTypingUsers] = useState([]);

    // Modals: Image Preview before sending, Lightbox, Location Share with explicit consent, New Chat, Settings, Report
    const [pendingImageModal, setPendingImageModal] = useState(null); // { file, previewUrl, caption, uploading, error }
    const [lightboxImage, setLightboxImage] = useState(null); // { url, caption, fileName }
    const [locationModalOpen, setLocationModalOpen] = useState(false);
    const [locationDraft, setLocationDraft] = useState(null); // { lat, lng, label, accuracy, consentGranted }
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationError, setLocationError] = useState('');
    const [newChatModalOpen, setNewChatModalOpen] = useState(false);
    const [settingsModalOpen, setSettingsModalOpen] = useState(false);
    const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportReason, setReportReason] = useState('Spam or unwanted messages');

    // Phase 3: Chat Demo Wallet Modals (Send Money, Request Money, Split Bill, Payment Card Details)
    const [chatPaymentActionModal, setChatPaymentActionModal] = useState(null); // null | 'send' | 'request' | 'split'
    const [chatSendStep, setChatSendStep] = useState('form'); // 'form' | 'review' | 'receipt'
    const [chatAmount, setChatAmount] = useState('');
    const [chatNote, setChatNote] = useState('');
    const [chatSplitTitle, setChatSplitTitle] = useState('Group Meal');
    const [chatSplitType, setChatSplitType] = useState('equal');
    const [chatSplitFriendIds, setChatSplitFriendIds] = useState([]);
    const [chatSplitCustomMap, setChatSplitCustomMap] = useState({});
    const [chatPaymentError, setChatPaymentError] = useState('');
    const [chatPaymentProcessing, setChatPaymentProcessing] = useState(false);
    const [chatCompletedReceipt, setChatCompletedReceipt] = useState(null);
    const [selectedPaymentCardDetail, setSelectedPaymentCardDetail] = useState(null);

    const handleOpenChatPaymentAction = (mode) => {
        if (!DEMO_WALLET) return;
        setChatPaymentError('');
        setChatAmount('');
        setChatNote('');
        setChatSendStep('form');
        setChatCompletedReceipt(null);
        if (mode === 'split' && selectedConversation?.otherParticipantId) {
            setChatSplitFriendIds([selectedConversation.otherParticipantId]);
            setChatSplitCustomMap({});
        }
        setChatPaymentActionModal(mode);
    };

    const handleReviewChatSendMoney = (e) => {
        e.preventDefault();
        setChatPaymentError('');
        const amt = Number(chatAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
            setChatPaymentError('Please enter a valid positive RM amount.');
            return;
        }
        if (amt > Number(demoP2PWallet?.balance ?? 0)) {
            setChatPaymentError(
                `Insufficient demo balance. Available: RM ${Number(demoP2PWallet?.balance ?? 0).toFixed(2)}`
            );
            return;
        }
        setChatSendStep('review');
    };

    const handleConfirmChatSendMoney = async () => {
        if (!DEMO_WALLET) return;
        if (!selectedConversation?.otherParticipantId) return;
        setChatPaymentError('');
        setChatPaymentProcessing(true);
        try {
            const res = await sendSocialDemoMoney({
                recipientId: selectedConversation.otherParticipantId,
                amount: Number(chatAmount),
                note: chatNote,
                confirmed: true,
                conversationId: selectedConversation.id,
                postToChat: true,
                idempotencyKey: `chat_send_${userId}_${selectedConversation.otherParticipantId}_${Date.now()}`
            });
            setChatCompletedReceipt({
                amount: res.transferReference.amount,
                recipientName: res.transferReference.recipientName,
                referenceCode: res.referenceCode,
                createdAt: res.transferReference.createdAt
            });
            setChatSendStep('receipt');
            refreshConversationList();
        } catch (err) {
            setChatPaymentError(err.message || 'Transfer failed.');
        } finally {
            setChatPaymentProcessing(false);
        }
    };

    const handleConfirmChatRequestMoney = async (e) => {
        e.preventDefault();
        if (!DEMO_WALLET) return;
        if (!selectedConversation?.otherParticipantId) return;
        setChatPaymentError('');
        setChatPaymentProcessing(true);
        try {
            const res = await requestSocialDemoMoney({
                recipientId: selectedConversation.otherParticipantId,
                amount: Number(chatAmount),
                note: chatNote,
                conversationId: selectedConversation.id,
                postToChat: true
            });
            const req = res.request || res;
            showToast(`Requested RM ${Number(req.amount).toFixed(2)} (${req.referenceCode})`);
            setChatPaymentActionModal(null);
            refreshConversationList();
        } catch (err) {
            setChatPaymentError(err.message || 'Request failed.');
        } finally {
            setChatPaymentProcessing(false);
        }
    };

    const handleConfirmChatSplitBill = async (e) => {
        e.preventDefault();
        if (!DEMO_WALLET) return;
        setChatPaymentError('');
        if (chatSplitFriendIds.length === 0) {
            setChatPaymentError('Select at least one friend to split with.');
            return;
        }
        setChatPaymentProcessing(true);
        try {
            const participants =
                chatSplitType === 'custom'
                    ? [
                          {
                              userId,
                              amount: Number(chatSplitCustomMap[userId] || 0)
                          },
                          ...chatSplitFriendIds.map((fid) => ({
                              userId: fid,
                              amount: Number(chatSplitCustomMap[fid] || 0)
                          }))
                      ]
                    : chatSplitFriendIds;
            const res = await createSocialDemoSplitBill({
                title: chatSplitTitle,
                totalAmount: Number(chatAmount),
                splitMode: chatSplitType,
                participants,
                conversationId: selectedConversation.id,
                postToChat: true
            });
            const bill = res.splitBill || res;
            showToast(`Split bill created (${bill.referenceCode})!`);
            setChatPaymentActionModal(null);
            refreshConversationList();
        } catch (err) {
            setChatPaymentError(err.message || 'Could not create split bill.');
        } finally {
            setChatPaymentProcessing(false);
        }
    };

    const handleRespondPaymentCardRequest = async (requestId, action) => {
        if (!DEMO_WALLET) return;
        try {
            const res = await respondSocialDemoRequest({
                requestId,
                action,
                idempotencyKey: `chat_req_${requestId}_${action}`
            });
            if (action === 'accept') {
                const amt = res.transferResult?.transferReference?.amount || 0;
                const ref = res.transferResult?.referenceCode || '';
                showToast(`Paid RM ${Number(amt).toFixed(2)} (${ref})`);
            } else {
                showToast(`Request ${action}d.`);
            }
            refreshConversationList();
        } catch (err) {
            showToast(err.message || 'Could not update request.', 'error');
        }
    };

    const handlePaySplitShareFromCard = async (splitBillId) => {
        if (!DEMO_WALLET) return;
        try {
            const res = await paySocialDemoSplitBill({
                splitBillId,
                idempotencyKey: `chat_split_${splitBillId}_${userId}`
            });
            showToast(`Paid your split share (${res.transferResult?.referenceCode})!`);
            refreshConversationList();
        } catch (err) {
            showToast(err.message || 'Could not pay split share.', 'error');
        }
    };

    // Notification & Presence privacy state
    const [notifPrefs, setNotifPrefs] = useState(() => getMessagingNotificationPrefs(userId));
    const [showOnlineStatus, setShowOnlineStatus] = useState(
        publicProfile?.privacySettings?.showOnlineStatus !== false
    );
    const [showLastSeen, setShowLastSeen] = useState(
        publicProfile?.privacySettings?.showLastSeen !== false
    );

    const fileInputRef = useRef(null);
    const messagesEndRef = useRef(null);
    const composerInputRef = useRef(null);
    const typingStopTimerRef = useRef(null);

    const showToast = useCallback((msg, type = 'success') => {
        setToastMessage({ text: msg, type });
        setTimeout(() => {
            setToastMessage((prev) => (prev?.text === msg ? null : prev));
        }, 3400);
    }, []);

    // Refresh local conversation list whenever searchQuery or contextConversations change
    const refreshConversationList = useCallback(() => {
        if (!userId) return;
        const list = getUserConversations(userId, { searchQuery, includeEmptyFriends: true });
        setConversations(list);
    }, [userId, searchQuery]);

    useEffect(() => {
        refreshConversationList();
    }, [refreshConversationList, contextConversations]);

    // Separate main inbox threads from incoming Message Requests (non-friends)
    const mainConversations = useMemo(
        () => conversations.filter((c) => !c.isIncomingRequest),
        [conversations]
    );

    const requestConversations = useMemo(
        () => conversations.filter((c) => c.isIncomingRequest && !c.isBlocked),
        [conversations]
    );

    const visibleSidebarConversations = inboxView === 'requests' ? requestConversations : mainConversations;

    const selectedConversation = useMemo(() => {
        if (!activeConversationId) return null;
        return conversations.find((c) => c.id === activeConversationId) || null;
    }, [conversations, activeConversationId]);

    // Keep inboxView synced if an incoming request conversation is selected directly
    useEffect(() => {
        if (selectedConversation?.isIncomingRequest) {
            setInboxView('requests');
        }
    }, [selectedConversation?.id, selectedConversation?.isIncomingRequest]);

    // Auto-select first main conversation on desktop if none selected
    useEffect(() => {
        if (!isMobileView && !activeConversationId && inboxView === 'messages' && mainConversations.length > 0) {
            setActiveConversationId(mainConversations[0].id);
        }
    }, [isMobileView, activeConversationId, inboxView, mainConversations, setActiveConversationId]);

    // Subscribe to messages for the active conversation
    useEffect(() => {
        if (!userId || !activeConversationId) {
            setMessagePageState({ messages: [], totalCount: 0, hasMore: false, oldestTimestamp: null });
            return undefined;
        }
        const isIncomingReq = Boolean(
            conversations.find((c) => c.id === activeConversationId)?.isIncomingRequest
        );
        setIsLoadingMessages(true);
        let unsub = null;
        try {
            unsub = subscribeToConversationMessages(
                activeConversationId,
                userId,
                (pageData) => {
                    setMessagePageState(pageData);
                    setIsLoadingMessages(false);
                    // Never send read receipts for unaccepted incoming message requests
                    if (!isIncomingReq) {
                        try {
                            markConversationRead(activeConversationId, userId);
                            refreshConversationList();
                        } catch {
                            // ignore read mark error
                        }
                    }
                },
                { pageSize: pageLimit }
            );
        } catch (err) {
            setIsLoadingMessages(false);
            showToast(err.message || 'Unable to load conversation.', 'error');
        }

        return () => {
            if (typeof unsub === 'function') unsub();
        };
    }, [userId, activeConversationId, pageLimit, refreshConversationList, showToast, conversations]);

    // Poll typing indicator expiry every 1.2s for active conversation so expired indicators disappear smoothly
    useEffect(() => {
        if (!userId || !activeConversationId) {
            setTypingUsers([]);
            return undefined;
        }
        const updateTyping = () => {
            try {
                const active = getActiveTypingUsers(activeConversationId, userId);
                setTypingUsers(active);
            } catch {
                setTypingUsers([]);
            }
        };
        updateTyping();
        const timer = setInterval(updateTyping, 1200);
        return () => clearInterval(timer);
    }, [userId, activeConversationId, messagePageState]);

    // Smoothly scroll to bottom when new messages arrive or conversation switches
    useEffect(() => {
        scrollMessagesToBottom(true);
    }, [messagePageState.messages.length, activeConversationId, scrollMessagesToBottom]);

    const handleSelectConversation = (convId, { skipRead = false } = {}) => {
        setPageLimit(MESSAGES_PAGE_SIZE);
        setReplyingTo(null);
        setActiveReactionPickerMsgId(null);
        setHeaderMenuOpen(false);
        setActiveConversationId(convId);
        const target = conversations.find((c) => c.id === convId);
        if (userId && convId && !skipRead && !target?.isIncomingRequest) {
            try {
                markConversationRead(convId, userId);
                refreshConversationList();
            } catch {
                // ignore
            }
        }
    };

    const handleStartDirectChat = (targetUser) => {
        const targetId = typeof targetUser === 'string' ? targetUser : targetUser?.id;
        if (!userId || !targetId) return;
        try {
            const conv = startDirectConversationOrRequest(userId, targetId);
            setNewChatModalOpen(false);
            setInboxView('messages');
            refreshConversationList();
            handleSelectConversation(conv.id);
            if (conv.status === 'pending_request') {
                const handle = targetUser?.handle || targetUser?.username || 'user';
                showToast(`Message request started with @${handle}.`);
            }
        } catch (err) {
            showToast(err.message || 'Could not start conversation.', 'error');
        }
    };

    const handleCreateGroupChat = ({ memberIds = [], name = '', icon = '' } = {}) => {
        if (!userId) return;
        try {
            const conv = createGroupChatConversation({
                creatorId: userId,
                memberIds,
                name,
                icon
            });
            setNewChatModalOpen(false);
            setInboxView('messages');
            refreshConversationList();
            handleSelectConversation(conv.id);
            showToast(`Group "${conv.name || conv.title}" created!`);
        } catch (err) {
            showToast(err.message || 'Could not create group chat.', 'error');
        }
    };

    const handleAcceptMessageRequest = () => {
        if (!userId || !selectedConversation?.id) return;
        try {
            acceptMessageRequest(selectedConversation.id, userId);
            setInboxView('messages');
            refreshConversationList();
            showToast('Message request accepted! You can now chat freely.');
        } catch (err) {
            showToast(err.message || 'Could not accept message request.', 'error');
        }
    };

    const handleDeleteMessageRequest = () => {
        if (!userId || !selectedConversation?.id) return;
        try {
            deleteMessageRequest(selectedConversation.id, userId);
            setActiveConversationId(null);
            refreshConversationList();
            showToast('Message request deleted.');
        } catch (err) {
            showToast(err.message || 'Could not delete message request.', 'error');
        }
    };

    const handleBlockMessageRequest = async () => {
        if (!userId || !selectedConversation?.id || !selectedConversation?.otherParticipantId) return;
        try {
            const handle =
                selectedConversation.friendProfile?.handle ||
                selectedConversation.friendProfile?.username ||
                'user';
            deleteMessageRequest(selectedConversation.id, userId);
            if (block) {
                await block(selectedConversation.otherParticipantId);
            }
            setActiveConversationId(null);
            refreshConversationList();
            showToast(`Blocked @${handle} and deleted request.`);
        } catch (err) {
            showToast(err.message || 'Could not block user.', 'error');
        }
    };

    const handleComposerChange = (e) => {
        const val = e.target.value;
        setComposerText(val);
        if (!activeConversationId || !userId) return;

        try {
            if (val.trim().length > 0) {
                setTypingIndicator(activeConversationId, userId, true);
                if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
                typingStopTimerRef.current = setTimeout(() => {
                    try {
                        setTypingIndicator(activeConversationId, userId, false);
                    } catch {
                        // ignore
                    }
                }, 3200);
            } else {
                setTypingIndicator(activeConversationId, userId, false);
            }
        } catch {
            // ignore typing indicator error
        }
    };

    const handleSendTextMessage = (e) => {
        if (e) e.preventDefault();
        if (!userId || !activeConversationId) return;
        const trimmed = composerText.trim();
        if (!trimmed) return;

        try {
            sendMessage({
                conversationId: activeConversationId,
                senderId: userId,
                authenticatedUid: userId,
                type: MESSAGE_TYPES.TEXT,
                text: trimmed,
                replyTo: replyingTo
                    ? {
                          messageId: replyingTo.id,
                          senderId: replyingTo.senderId,
                          senderName:
                              replyingTo.senderId === userId
                                  ? 'You'
                                  : selectedConversation?.friendProfile?.displayName || 'Friend',
                          previewText: replyingTo.text || 'Attachment',
                          type: replyingTo.type
                      }
                    : null
            });
            setComposerText('');
            setReplyingTo(null);
            refreshConversationList();
        } catch (err) {
            showToast(err.message || 'Failed to send message.', 'error');
        }
    };

    const handleFileSelect = (e) => {
        const file = e.target.files?.[0];
        if (e.target) e.target.value = '';
        if (!file) return;

        const check = validateChatImageFile(file);
        if (!check.valid) {
            showToast(check.error, 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            setPendingImageModal({
                file,
                previewUrl: String(reader.result || ''),
                caption: '',
                uploading: false,
                error: ''
            });
        };
        reader.onerror = () => {
            showToast('Failed to read selected image file.', 'error');
        };
        reader.readAsDataURL(file);
    };

    const handleConfirmSendImage = async () => {
        if (!pendingImageModal || !activeConversationId || !userId) return;
        setPendingImageModal((prev) => ({ ...prev, uploading: true, error: '' }));

        try {
            const uploaded = await uploadConversationImage({
                conversationId: activeConversationId,
                senderId: userId,
                file: pendingImageModal.file,
                previewUrl: pendingImageModal.previewUrl
            });

            sendMessage({
                conversationId: activeConversationId,
                senderId: userId,
                authenticatedUid: userId,
                type: MESSAGE_TYPES.IMAGE,
                text: pendingImageModal.caption.trim(),
                attachment: uploaded,
                replyTo: replyingTo
                    ? {
                          messageId: replyingTo.id,
                          senderId: replyingTo.senderId,
                          senderName:
                              replyingTo.senderId === userId
                                  ? 'You'
                                  : selectedConversation?.friendProfile?.displayName || 'Friend',
                          previewText: replyingTo.text || '📷 Photo',
                          type: replyingTo.type
                      }
                    : null
            });

            setPendingImageModal(null);
            setReplyingTo(null);
            refreshConversationList();
            showToast('Image sent.');
        } catch (err) {
            setPendingImageModal((prev) =>
                prev ? { ...prev, uploading: false, error: err.message || 'Failed to upload image.' } : null
            );
        }
    };

    const handleOpenLocationModal = () => {
        setLocationError('');
        setLocationDraft(null);
        setLocationModalOpen(true);
    };

    const handleRequestBrowserGpsLocation = async () => {
        setLocationLoading(true);
        setLocationError('');
        try {
            const payload = await requestBrowserLocationWithConsent({
                userInitiated: true,
                label: 'Current GPS Location'
            });
            setLocationDraft(payload);
        } catch (err) {
            setLocationError(err.message || 'Could not retrieve GPS location.');
        } finally {
            setLocationLoading(false);
        }
    };

    const handleSelectQuickCampusPin = (pin) => {
        setLocationError('');
        try {
            const payload = prepareLocationSharePayload({
                lat: pin.lat,
                lng: pin.lng,
                label: pin.label,
                consentGranted: true
            });
            setLocationDraft(payload);
        } catch (err) {
            setLocationError(err.message);
        }
    };

    const handleConfirmSendLocation = () => {
        if (!locationDraft || !activeConversationId || !userId) return;
        try {
            sendMessage({
                conversationId: activeConversationId,
                senderId: userId,
                authenticatedUid: userId,
                type: MESSAGE_TYPES.LOCATION,
                text: locationDraft.label || 'Shared Location',
                location: {
                    ...locationDraft,
                    consentGranted: true
                },
                replyTo: replyingTo
                    ? {
                          messageId: replyingTo.id,
                          senderId: replyingTo.senderId,
                          senderName:
                              replyingTo.senderId === userId
                                  ? 'You'
                                  : selectedConversation?.friendProfile?.displayName || 'Friend',
                          previewText: replyingTo.text || '📍 Location',
                          type: replyingTo.type
                      }
                    : null
            });
            setLocationModalOpen(false);
            setLocationDraft(null);
            setReplyingTo(null);
            refreshConversationList();
            showToast('Location shared.');
        } catch (err) {
            setLocationError(err.message || 'Failed to share location.');
        }
    };

    const handleToggleReaction = (messageId, emoji) => {
        if (!userId || !activeConversationId) return;
        try {
            toggleMessageReaction({
                conversationId: activeConversationId,
                messageId,
                actorId: userId,
                emoji
            });
            setActiveReactionPickerMsgId(null);
        } catch (err) {
            showToast(err.message || 'Could not add reaction.', 'error');
        }
    };

    const handleDeleteOwnMessage = (messageId) => {
        if (!userId || !activeConversationId) return;
        try {
            deleteMessage({
                conversationId: activeConversationId,
                messageId,
                actorId: userId
            });
            refreshConversationList();
            showToast('Message deleted.');
        } catch (err) {
            showToast(err.message || 'Could not delete message.', 'error');
        }
    };

    const handleCopyMessageText = async (msg) => {
        const textToCopy = msg.text || msg.location?.googleMapsUrl || '';
        if (!textToCopy) return;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(textToCopy);
            }
            setCopiedMsgId(msg.id);
            setTimeout(() => setCopiedMsgId(null), 1800);
            showToast('Copied to clipboard.');
        } catch {
            showToast('Copied message text.');
        }
    };

    const handleBlockOrUnblockPartner = () => {
        if (!selectedConversation) return;
        const targetId = selectedConversation.otherParticipantId;
        try {
            if (selectedConversation.isBlocked) {
                unblock(targetId);
                showToast(`Unblocked ${selectedConversation.friendProfile?.displayName}.`);
            } else {
                block(targetId);
                showToast(`Blocked ${selectedConversation.friendProfile?.displayName}.`);
            }
            setHeaderMenuOpen(false);
            refreshConversationList();
            if (refreshSocialAndWalletState) refreshSocialAndWalletState(user);
        } catch (err) {
            showToast(err.message || 'Action failed.', 'error');
        }
    };

    const handleReportPartner = (e) => {
        e.preventDefault();
        if (!selectedConversation) return;
        try {
            report({
                targetType: 'user',
                targetId: selectedConversation.otherParticipantId,
                reason: reportReason
            });
            setReportModalOpen(false);
            setHeaderMenuOpen(false);
            showToast('Report submitted. Thank you for keeping KampusKash safe.');
        } catch (err) {
            showToast(err.message || 'Could not submit report.', 'error');
        }
    };

    const handleSavePrivacyAndNotifSettings = async () => {
        if (!userId) return;
        try {
            updateMessagingNotificationPrefs(userId, notifPrefs);
            if (updatePrivacySettings) {
                await updatePrivacySettings({
                    ...publicProfile?.privacySettings,
                    showOnlineStatus,
                    showLastSeen
                });
            }
            setSettingsModalOpen(false);
            refreshConversationList();
            showToast('Messenger privacy & notification preferences saved.');
        } catch (err) {
            showToast(err.message || 'Failed to save preferences.', 'error');
        }
    };

    const showConversationListPane = !isMobileView || !selectedConversation;
    const showChatPane = !isMobileView || Boolean(selectedConversation);
    const isMobileLockedChat = isMobileView && Boolean(selectedConversation);

    // True iOS body scroll lock when inside mobile full-screen WhatsApp-style chat
    useIosBodyScrollLock(isMobileLockedChat);

    const partnerPresence = selectedConversation
        ? getUserPresenceForViewer(selectedConversation.otherParticipantId, userId)
        : null;

    const currentHandleLabel =
        publicProfile?.handle ||
        publicProfile?.username ||
        user?.handle ||
        user?.username ||
        MESSAGES_SECTION_NAME;

    return (
        <div
            className="ig-messages-root"
            style={
                isMobileView
                    ? {
                          maxWidth: '100%',
                          margin: '0 auto',
                          paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))'
                      }
                    : {
                          width: '100%',
                          height: '100%',
                          minHeight: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          background: 'var(--bg-app, #09090B)'
                      }
            }
        >
            {/* Toast Alert */}
            {toastMessage && (
                <div
                    role="status"
                    style={{
                        position: 'fixed',
                        top: 20,
                        right: 20,
                        zIndex: 1300,
                        padding: '12px 18px',
                        borderRadius: 12,
                        background: toastMessage.type === 'error' ? 'var(--accent-red)' : 'var(--accent-primary)',
                        color: '#ffffff',
                        fontWeight: 600,
                        fontSize: '0.88rem',
                        boxShadow: 'var(--shadow-lg)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                    }}
                >
                    <span>{toastMessage.text}</span>
                </div>
            )}

            {/* Main Messenger Split Container (Full-Height Edge-to-Edge IG DM Split on Desktop; Locked Full-Screen on Mobile) */}
            <div
                ref={chatContainerRef}
                style={
                    isMobileLockedChat
                        ? {
                              position: 'fixed',
                              top: 0,
                              left: 0,
                              right: 0,
                              zIndex: 1050,
                              width: '100%',
                              height: isMobileViewport ? 'var(--app-height, 100dvh)' : '100dvh',
                              maxHeight: isMobileViewport ? 'var(--app-height, 100dvh)' : '100dvh',
                              transform: isMobileViewport
                                  ? 'translate3d(0, var(--app-offset-top, 0px), 0)'
                                  : 'none',
                              display: 'flex',
                              flexDirection: 'column',
                              overflow: 'hidden',
                              background: 'var(--bg-app, #09090B)',
                              borderRadius: 0,
                              border: 'none',
                              boxShadow: 'none'
                          }
                        : isMobileView
                        ? {
                              display: 'flex',
                              minHeight: 'calc(100dvh - 150px)',
                              borderRadius: 16,
                              overflow: 'hidden',
                              background: 'var(--bg-app, #09090B)',
                              border: '1px solid rgba(255, 255, 255, 0.08)'
                          }
                        : {
                              display: 'flex',
                              flex: 1,
                              height: '100%',
                              minHeight: 0,
                              borderRadius: 0,
                              overflow: 'hidden',
                              background: 'var(--bg-app, #09090B)',
                              border: 'none',
                              boxShadow: 'none'
                          }
                }
            >
                {/* LEFT PANE: CONVERSATION LIST (Instagram DM-Inspired) */}
                {showConversationListPane && (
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
                                    onClick={() => setSettingsModalOpen(true)}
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
                                    onClick={() => setNewChatModalOpen(true)}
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
                                    onChange={(e) => setSearchQuery(e.target.value)}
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
                                        onClick={() => setSearchQuery('')}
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

                        {/* Instagram-Style Header Row: Messages (Left) | Requests (Right) OR ← Message Requests */}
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
                                    onClick={() => {
                                        setInboxView('messages');
                                        if (selectedConversation?.isIncomingRequest) {
                                            setActiveConversationId(null);
                                        }
                                    }}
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
                                    <span>Message Requests</span>
                                </button>
                                {requestConversations.length > 0 && (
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
                                        {requestConversations.length}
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
                                    onClick={() => {
                                        setInboxView('requests');
                                        if (selectedConversation && !selectedConversation.isIncomingRequest) {
                                            setActiveConversationId(null);
                                        }
                                    }}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        border: 'none',
                                        background: 'transparent',
                                        color:
                                            requestConversations.length > 0
                                                ? '#A78BFA'
                                                : '#71717A',
                                        fontSize: '0.8rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        padding: '2px 0'
                                    }}
                                >
                                    <span>Requests</span>
                                    {requestConversations.length > 0 && (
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
                                            {requestConversations.length}
                                        </span>
                                    )}
                                </button>
                            </div>
                        )}

                        {/* Conversations Scroll List (Flat IG Rows) */}
                        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px' }}>
                            {visibleSidebarConversations.length === 0 ? (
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
                                        {inboxView === 'requests'
                                            ? 'No message requests'
                                            : 'No conversations yet'}
                                    </div>
                                    {inboxView === 'requests' ? (
                                        <p style={{ fontSize: '0.78rem', color: '#71717A', marginTop: 6 }}>
                                            Messages from campus peers you aren&apos;t friends with yet will appear here.
                                        </p>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setNewChatModalOpen(true)}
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
                                visibleSidebarConversations.map((conv) => {
                                    const isSelected = conv.id === activeConversationId;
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
                                            key={conv.id}
                                            type="button"
                                            onClick={() =>
                                                handleSelectConversation(conv.id, {
                                                    skipRead: conv.isIncomingRequest
                                                })
                                            }
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 12,
                                                padding: '10px 12px',
                                                marginBottom: 2,
                                                borderRadius: 12,
                                                border: 'none',
                                                background: isSelected
                                                    ? 'rgba(255, 255, 255, 0.06)'
                                                    : 'transparent',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                                transition: 'background-color 150ms ease'
                                            }}
                                        >
                                            {renderAvatar(
                                                friend,
                                                48,
                                                true,
                                                isOnline,
                                                conv.type !== 'group' && getStatusRingForUser
                                                    ? getStatusRingForUser(conv.otherParticipantId)
                                                    : null
                                            )}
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
                                                        color: conv.isTyping
                                                            ? '#A78BFA'
                                                            : unread > 0
                                                            ? '#FAFAFA'
                                                            : '#71717A',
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
                                })
                            )}
                        </div>
                    </div>
                )}

                {/* RIGHT PANE: SELECTED CONVERSATION CHAT */}
                {showChatPane && (
                    <div
                        style={{
                            flex: 1,
                            minHeight: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            background: 'var(--bg-app, #09090B)',
                            minWidth: 0,
                            width: '100%',
                            overflow: 'hidden'
                        }}
                    >
                        {!selectedConversation ? (
                            <div
                                style={{
                                    flex: 1,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    padding: 32,
                                    textAlign: 'center',
                                    color: 'var(--text-secondary)'
                                }}
                            >
                                <div
                                    style={{
                                        width: 64,
                                        height: 64,
                                        borderRadius: 20,
                                        background: 'var(--accent-glow)',
                                        color: 'var(--accent-primary)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        marginBottom: 14
                                    }}
                                >
                                    <Sparkles size={30} />
                                </div>
                                <h2 style={{ margin: '0 0 6px', fontSize: '1.1rem', color: 'var(--text-primary)' }}>
                                    Select a conversation
                                </h2>
                                <p style={{ maxWidth: 360, fontSize: '0.85rem', margin: '0 0 16px' }}>
                                    Choose a friend from the left panel to send messages, share photos, or pin campus study locations in real time.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setNewChatModalOpen(true)}
                                    style={{
                                        padding: '10px 18px',
                                        borderRadius: 12,
                                        border: 'none',
                                        background: 'var(--gradient-primary)',
                                        color: '#ffffff',
                                        fontWeight: 700,
                                        fontSize: '0.86rem',
                                        cursor: 'pointer'
                                    }}
                                >
                                    Start New Chat
                                </button>
                            </div>
                        ) : (
                            <>
                                {/* Conversation Top Bar (Slim 64px IG DM Header) */}
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 10,
                                        minHeight: 64,
                                        padding: isMobileLockedChat
                                            ? 'max(10px, env(safe-area-inset-top, 0px)) 12px 10px'
                                            : '0 20px',
                                        background: 'var(--bg-app, #09090B)',
                                        borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
                                        flexShrink: 0,
                                        width: '100%',
                                        boxSizing: 'border-box'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                        {isMobileView && (
                                            <button
                                                type="button"
                                                onClick={() => setActiveConversationId(null)}
                                                aria-label="Back to conversations"
                                                style={{
                                                    width: 38,
                                                    height: 38,
                                                    borderRadius: 10,
                                                    border: '1px solid var(--border-primary)',
                                                    background: 'var(--bg-secondary)',
                                                    color: 'var(--text-primary)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    cursor: 'pointer',
                                                    flexShrink: 0
                                                }}
                                            >
                                                <ArrowLeft size={18} />
                                            </button>
                                        )}

                                        <div
                                            onClick={() => {
                                                const ring =
                                                    selectedConversation.type !== 'group' && getStatusRingForUser
                                                        ? getStatusRingForUser(selectedConversation.otherParticipantId)
                                                        : null;
                                                if (ring?.hasActive && openStatusViewer) {
                                                    openStatusViewer(selectedConversation.otherParticipantId);
                                                } else if (setSelectedPublicProfileId) {
                                                    setSelectedPublicProfileId(selectedConversation.otherParticipantId);
                                                }
                                            }}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 10,
                                                cursor: 'pointer',
                                                minWidth: 0
                                            }}
                                        >
                                            {renderAvatar(
                                                selectedConversation.friendProfile,
                                                42,
                                                true,
                                                partnerPresence?.state === 'online',
                                                selectedConversation.type !== 'group' && getStatusRingForUser
                                                    ? getStatusRingForUser(selectedConversation.otherParticipantId)
                                                    : null
                                            )}
                                            <div style={{ minWidth: 0 }}>
                                                <div
                                                    style={{
                                                        fontWeight: 800,
                                                        fontSize: '0.95rem',
                                                        color: 'var(--text-primary)',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    {selectedConversation.friendProfile?.displayName || 'Friend'}
                                                </div>
                                                <div
                                                    style={{
                                                        fontSize: '0.76rem',
                                                        color:
                                                            typingUsers.length > 0
                                                                ? 'var(--accent-primary)'
                                                                : selectedConversation.type === 'group'
                                                                ? 'var(--text-muted)'
                                                                : partnerPresence?.state === 'online'
                                                                ? 'var(--accent-green)'
                                                                : 'var(--text-muted)',
                                                        fontWeight: typingUsers.length > 0 ? 700 : 500
                                                    }}
                                                >
                                                    {typingUsers.length > 0
                                                        ? 'Typing...'
                                                        : selectedConversation.type === 'group'
                                                        ? `👥 ${selectedConversation.participants?.length || 1} group members`
                                                        : partnerPresence?.state === 'online'
                                                        ? '● Online'
                                                        : partnerPresence?.lastSeen
                                                        ? formatLastSeen(partnerPresence.lastSeen)
                                                        : `@${selectedConversation.friendProfile?.username || 'student'}`}
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Header Actions Menu (Icon-Only Profile/Info + More) */}
                                    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 4 }}>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setSelectedPublicProfileId &&
                                                setSelectedPublicProfileId(selectedConversation.otherParticipantId)
                                            }
                                            title="View profile & info"
                                            aria-label="View profile"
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
                                            <Info size={19} strokeWidth={1.9} />
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setHeaderMenuOpen((v) => !v)}
                                            title="Conversation options"
                                            aria-label="Conversation options"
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
                                            <MoreVertical size={19} strokeWidth={1.9} />
                                        </button>

                                        {headerMenuOpen && (
                                            <div
                                                style={{
                                                    position: 'absolute',
                                                    top: 42,
                                                    right: 0,
                                                    width: 200,
                                                    borderRadius: 14,
                                                    background: 'var(--bg-card)',
                                                    border: '1px solid var(--border-primary)',
                                                    boxShadow: 'var(--shadow-lg)',
                                                    padding: 6,
                                                    zIndex: 50
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={handleBlockOrUnblockPartner}
                                                    style={{
                                                        width: '100%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                        padding: '9px 10px',
                                                        borderRadius: 9,
                                                        border: 'none',
                                                        background: 'transparent',
                                                        color: 'var(--accent-red)',
                                                        fontSize: '0.82rem',
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        textAlign: 'left'
                                                    }}
                                                >
                                                    <ShieldOff size={15} />
                                                    <span>
                                                        {selectedConversation.isBlocked ? 'Unblock User' : 'Block User'}
                                                    </span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setHeaderMenuOpen(false);
                                                        setReportModalOpen(true);
                                                    }}
                                                    style={{
                                                        width: '100%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                        padding: '9px 10px',
                                                        borderRadius: 9,
                                                        border: 'none',
                                                        background: 'transparent',
                                                        color: 'var(--text-secondary)',
                                                        fontSize: '0.82rem',
                                                        fontWeight: 600,
                                                        cursor: 'pointer',
                                                        textAlign: 'left'
                                                    }}
                                                >
                                                    <Flag size={15} />
                                                    <span>Report Conversation</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Messages History Scroll Area */}
                                <div
                                    ref={messagesScrollRef}
                                    style={{
                                        flex: 1,
                                        minHeight: 0,
                                        overflowY: 'auto',
                                        overflowX: 'hidden',
                                        overscrollBehavior: 'contain',
                                        WebkitOverflowScrolling: 'touch',
                                        touchAction: 'pan-y',
                                        padding: isMobileLockedChat ? '14px 12px' : '16px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 10,
                                        width: '100%',
                                        boxSizing: 'border-box'
                                    }}
                                >
                                    {/* Incoming Message Request: Sender Profile Summary Card */}
                                    {selectedConversation.isIncomingRequest && (
                                        <div
                                            style={{
                                                margin: '8px auto 12px',
                                                padding: '18px 20px',
                                                maxWidth: 360,
                                                width: '100%',
                                                borderRadius: 18,
                                                background: 'rgba(255, 255, 255, 0.03)',
                                                border: '1px solid rgba(255, 255, 255, 0.09)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                textAlign: 'center',
                                                gap: 6
                                            }}
                                        >
                                            {renderAvatar(selectedConversation.friendProfile, 60, false, false)}
                                            <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#FAFAFA', marginTop: 4 }}>
                                                {selectedConversation.friendProfile?.displayName || 'KampusKash Student'}
                                            </div>
                                            <div style={{ fontSize: '0.78rem', color: '#A78BFA', fontWeight: 600 }}>
                                                @{selectedConversation.friendProfile?.handle || selectedConversation.friendProfile?.username || 'student'}
                                            </div>
                                            {selectedConversation.friendProfile?.university && (
                                                <div style={{ fontSize: '0.76rem', color: '#A1A1AA' }}>
                                                    {selectedConversation.friendProfile.university}
                                                </div>
                                            )}
                                            <div
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    marginTop: 4
                                                }}
                                            >
                                                <span
                                                    style={{
                                                        padding: '3px 9px',
                                                        borderRadius: 999,
                                                        background: 'rgba(255, 255, 255, 0.06)',
                                                        border: '1px solid rgba(255, 255, 255, 0.1)',
                                                        color: '#A1A1AA',
                                                        fontSize: '0.68rem',
                                                        fontWeight: 700
                                                    }}
                                                >
                                                    Message Request · Not friends yet
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSelectedPublicProfileId &&
                                                        setSelectedPublicProfileId(selectedConversation.otherParticipantId)
                                                    }
                                                    style={{
                                                        padding: '3px 9px',
                                                        borderRadius: 999,
                                                        border: '1px solid rgba(124, 58, 237, 0.4)',
                                                        background: 'rgba(124, 58, 237, 0.14)',
                                                        color: '#DDD6FE',
                                                        fontSize: '0.68rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    View Profile
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* Pagination: Load Older Messages */}
                                    {messagePageState.hasMore && (
                                        <div style={{ textAlign: 'center', marginBottom: 8 }}>
                                            <button
                                                type="button"
                                                onClick={() => setPageLimit((prev) => prev + MESSAGES_PAGE_SIZE)}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    padding: '6px 14px',
                                                    borderRadius: 999,
                                                    border: '1px solid var(--border-primary)',
                                                    background: 'var(--bg-card)',
                                                    color: 'var(--accent-primary)',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                <ChevronUp size={14} />
                                                <span>Load older messages</span>
                                            </button>
                                        </div>
                                    )}

                                    {isLoadingMessages ? (
                                        <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
                                            Loading messages...
                                        </div>
                                    ) : messagePageState.messages.length === 0 ? (
                                        <div
                                            style={{
                                                margin: 'auto',
                                                padding: '28px 20px',
                                                textAlign: 'center',
                                                maxWidth: 320,
                                                borderRadius: 16,
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-primary)'
                                            }}
                                        >
                                            <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                                                Connected with {selectedConversation.friendProfile?.displayName}
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                                Messages are private between conversation participants. Say hi below!
                                            </div>
                                        </div>
                                    ) : (
                                        messagePageState.messages.map((msg) => {
                                            const isMine = msg.senderId === userId;
                                            const isReadByPartner =
                                                Array.isArray(msg.readBy) &&
                                                msg.readBy.includes(selectedConversation.otherParticipantId);
                                            const reactionEntries = Object.entries(msg.reactions || {});

                                            return (
                                                <div
                                                    key={msg.id}
                                                    style={{
                                                        display: 'flex',
                                                        flexDirection: 'column',
                                                        alignItems: isMine ? 'flex-end' : 'flex-start',
                                                        maxWidth: '100%'
                                                    }}
                                                >
                                                    {selectedConversation.type === 'group' && !isMine && msg.senderName && (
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
                                                            borderRadius: isMine
                                                                ? '20px 20px 6px 20px'
                                                                : '20px 20px 20px 6px',
                                                            padding: '10px 15px',
                                                            background: msg.deleted
                                                                ? 'rgba(255, 255, 255, 0.04)'
                                                                : isMine
                                                                ? 'linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%)'
                                                                : '#18181B',
                                                            color: msg.deleted
                                                                ? '#71717A'
                                                                : isMine
                                                                ? '#FFFFFF'
                                                                : '#F4F4F5',
                                                            border: isMine
                                                                ? 'none'
                                                                : '1px solid rgba(255, 255, 255, 0.07)',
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
                                                                    background: isMine
                                                                        ? 'rgba(0,0,0,0.18)'
                                                                        : 'var(--bg-secondary)',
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
                                                        {!msg.deleted &&
                                                            msg.type === MESSAGE_TYPES.IMAGE &&
                                                            msg.attachment && (
                                                                <div style={{ marginBottom: msg.text ? 8 : 4 }}>
                                                                    <img
                                                                        src={msg.attachment.downloadUrl}
                                                                        alt={msg.attachment.fileName || 'Shared photo'}
                                                                        onClick={() =>
                                                                            setLightboxImage({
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
                                                        {!msg.deleted &&
                                                            msg.type === MESSAGE_TYPES.LOCATION &&
                                                            msg.location && (
                                                                <div
                                                                    style={{
                                                                        padding: 10,
                                                                        borderRadius: 12,
                                                                        background: isMine
                                                                            ? 'rgba(0,0,0,0.2)'
                                                                            : 'var(--bg-secondary)',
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
                                                                        const validCoords = Number.isFinite(latNum) && Number.isFinite(lngNum)
                                                                            && latNum >= -90 && latNum <= 90 && lngNum >= -180 && lngNum <= 180;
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
                                                            msg.paymentMetadata && (() => {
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
                                                                        onClick={() => setSelectedPaymentCardDetail(pm)}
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
                                                                                            handleRespondPaymentCardRequest(
                                                                                                pm.requestId,
                                                                                                'accept'
                                                                                            )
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
                                                                                            handleRespondPaymentCardRequest(
                                                                                                pm.requestId,
                                                                                                'decline'
                                                                                            )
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
                                                                                        onClick={() =>
                                                                                            handlePaySplitShareFromCard(pm.splitBillId)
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
                                                                    title={
                                                                        isReadByPartner
                                                                            ? 'Seen'
                                                                            : `Status: ${msg.status || 'sent'}`
                                                                    }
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
                                                                onClick={() =>
                                                                    setActiveReactionPickerMsgId((prev) =>
                                                                        prev === msg.id ? null : msg.id
                                                                    )
                                                                }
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
                                                                onClick={() => {
                                                                    setReplyingTo(msg);
                                                                    composerInputRef.current?.focus();
                                                                }}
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
                                                                onClick={() => handleCopyMessageText(msg)}
                                                                title="Copy text"
                                                                style={{
                                                                    border: 'none',
                                                                    background: 'transparent',
                                                                    color:
                                                                        copiedMsgId === msg.id
                                                                            ? 'var(--accent-green)'
                                                                            : 'var(--text-muted)',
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
                                                                    onClick={() => handleDeleteOwnMessage(msg.id)}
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
                                                    {activeReactionPickerMsgId === msg.id && !msg.deleted && (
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
                                                                    onClick={() => handleToggleReaction(msg.id, emoji)}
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
                                        })
                                    )}

                                    {/* Live Typing Indicator Bubble */}
                                    {typingUsers.length > 0 && (
                                        <div
                                            style={{
                                                alignSelf: 'flex-start',
                                                padding: '8px 14px',
                                                borderRadius: 16,
                                                background: 'var(--bg-card)',
                                                border: '1px solid var(--border-primary)',
                                                color: 'var(--accent-primary)',
                                                fontSize: '0.78rem',
                                                fontWeight: 600
                                            }}
                                        >
                                            {typingUsers[0].displayName} is typing...
                                        </div>
                                    )}

                                    <div ref={messagesEndRef} />
                                </div>

                                {/* Reply Banner above Composer */}
                                {replyingTo && (
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 8,
                                            padding: '8px 16px',
                                            background: 'var(--bg-secondary)',
                                            borderTop: '1px solid var(--border-primary)',
                                            fontSize: '0.8rem'
                                        }}
                                    >
                                        <div style={{ minWidth: 0 }}>
                                            <span style={{ fontWeight: 700, color: 'var(--accent-primary)' }}>
                                                Replying to{' '}
                                                {replyingTo.senderId === userId
                                                    ? 'yourself'
                                                    : selectedConversation.friendProfile?.displayName}
                                                :{' '}
                                            </span>
                                            <span style={{ color: 'var(--text-secondary)' }}>
                                                {replyingTo.text || 'Attachment'}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setReplyingTo(null)}
                                            style={{
                                                border: 'none',
                                                background: 'transparent',
                                                color: 'var(--text-muted)',
                                                cursor: 'pointer'
                                            }}
                                        >
                                            <X size={15} />
                                        </button>
                                    </div>
                                )}

                                {/* Composer Input Bar (or Blocked Banner / Incoming Request Action Bar) */}
                                {selectedConversation.isBlocked ? (
                                    <div
                                        style={{
                                            padding: '14px 16px',
                                            background: 'var(--bg-card)',
                                            borderTop: '1px solid var(--border-primary)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 12
                                        }}
                                    >
                                        <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                                            Messaging is disabled because this user is blocked.
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleBlockOrUnblockPartner}
                                            style={{
                                                padding: '7px 12px',
                                                borderRadius: 9,
                                                border: '1px solid var(--border-primary)',
                                                background: 'var(--bg-secondary)',
                                                color: 'var(--text-primary)',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Unblock
                                        </button>
                                    </div>
                                ) : selectedConversation.isIncomingRequest ? (
                                    <div
                                        style={{
                                            padding: isMobileLockedChat
                                                ? '14px 14px max(16px, env(safe-area-inset-bottom, 0px))'
                                                : '16px 20px 18px',
                                            background: '#09090B',
                                            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            gap: 12,
                                            flexShrink: 0
                                        }}
                                    >
                                        <p
                                            style={{
                                                margin: 0,
                                                fontSize: '0.8rem',
                                                color: '#A1A1AA',
                                                textAlign: 'center',
                                                maxWidth: 460,
                                                lineHeight: 1.45
                                            }}
                                        >
                                            Accept message request from{' '}
                                            <strong style={{ color: '#FAFAFA' }}>
                                                {selectedConversation.friendProfile?.displayName || 'this user'}
                                            </strong>{' '}
                                            (@{selectedConversation.friendProfile?.handle || selectedConversation.friendProfile?.username || 'student'})?
                                            They won&apos;t know you&apos;ve seen it until you accept.
                                        </p>

                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: 10,
                                                width: '100%',
                                                maxWidth: 420
                                            }}
                                        >
                                            <button
                                                type="button"
                                                onClick={handleBlockMessageRequest}
                                                style={{
                                                    flex: 1,
                                                    padding: '10px 14px',
                                                    borderRadius: 11,
                                                    border: '1px solid rgba(239, 68, 68, 0.2)',
                                                    background: 'transparent',
                                                    color: '#F87171',
                                                    fontSize: '0.84rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                Block
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handleDeleteMessageRequest}
                                                style={{
                                                    flex: 1,
                                                    padding: '10px 14px',
                                                    borderRadius: 11,
                                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                                    background: 'rgba(255, 255, 255, 0.06)',
                                                    color: '#E4E4E7',
                                                    fontSize: '0.84rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer'
                                                }}
                                            >
                                                Delete
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handleAcceptMessageRequest}
                                                style={{
                                                    flex: 1.2,
                                                    padding: '10px 16px',
                                                    borderRadius: 11,
                                                    border: 'none',
                                                    background: '#7C3AED',
                                                    color: '#FFFFFF',
                                                    fontSize: '0.84rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    boxShadow: '0 4px 16px rgba(124, 58, 237, 0.35)'
                                                }}
                                            >
                                                Accept
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        style={{
                                            background: 'var(--bg-card)',
                                            borderTop: '1px solid var(--border-primary)',
                                            flexShrink: 0,
                                            width: '100%',
                                            boxSizing: 'border-box',
                                            touchAction: 'none',
                                            paddingBottom: isMobileLockedChat
                                                ? 'max(6px, env(safe-area-inset-bottom, 0px))'
                                                : 0
                                        }}
                                    >
                                        {/* Anti-Spam Notice for Outgoing Pending Message Requests */}
                                        {selectedConversation.isOutgoingRequest ? (
                                            <div
                                                style={{
                                                    padding: '8px 16px 2px',
                                                    fontSize: '0.74rem',
                                                    color: '#A1A1AA',
                                                    textAlign: 'center'
                                                }}
                                            >
                                                Waiting for @{selectedConversation.friendProfile?.handle || selectedConversation.friendProfile?.username || 'user'} to accept your request · {DEMO_WALLET ? 'Splits & location unlock once accepted.' : 'Location unlocks once accepted.'}
                                            </div>
                                        ) : DEMO_WALLET ? (
                                            /* Phase 3: Chat Wallet Action Controls Bar (smoothly collapses when mobile keyboard opens — no teleport) */
                                            <div
                                                className={`chat-collapsible-slot ${isMobileLockedChat && isKeyboardOpen ? 'is-collapsed' : ''}`}
                                                aria-hidden={isMobileLockedChat && isKeyboardOpen}
                                            >
                                            <div className="chat-collapsible-inner">
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    padding: '8px 14px 2px',
                                                    overflowX: 'auto'
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenChatPaymentAction('send')}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '5px 10px',
                                                        borderRadius: 999,
                                                        border: '1px solid var(--accent-primary)',
                                                        background: 'var(--accent-glow)',
                                                        color: 'var(--accent-primary)',
                                                        fontSize: '0.74rem',
                                                        fontWeight: 800,
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    <Wallet size={13} />
                                                    <span>Send Money</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenChatPaymentAction('request')}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '5px 10px',
                                                        borderRadius: 999,
                                                        border: '1px solid var(--border-primary)',
                                                        background: 'var(--bg-secondary)',
                                                        color: 'var(--text-primary)',
                                                        fontSize: '0.74rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    <HandCoins size={13} />
                                                    <span>Request Money</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenChatPaymentAction('split')}
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: 5,
                                                        padding: '5px 10px',
                                                        borderRadius: 999,
                                                        border: '1px solid var(--border-primary)',
                                                        background: 'var(--bg-secondary)',
                                                        color: 'var(--text-primary)',
                                                        fontSize: '0.74rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    <Split size={13} />
                                                    <span>Split Bill</span>
                                                </button>

                                                <span
                                                    style={{
                                                        marginLeft: 'auto',
                                                        fontSize: '0.7rem',
                                                        fontWeight: 700,
                                                        color: 'var(--text-muted)',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    Demo Wallet: RM {Number(demoP2PWallet?.balance ?? 100).toFixed(2)}
                                                </span>
                                            </div>
                                            </div>
                                            </div>
                                        ) : null}

                                        <form
                                            onSubmit={handleSendTextMessage}
                                            style={{
                                                padding: isMobileLockedChat ? '8px 10px' : '10px 18px 16px'
                                            }}
                                        >
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,image/gif"
                                                onChange={handleFileSelect}
                                                style={{ display: 'none' }}
                                            />

                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    padding: '4px 6px 4px 10px',
                                                    borderRadius: 999,
                                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                                    background: 'rgba(255, 255, 255, 0.04)'
                                                }}
                                            >
                                                {/* Text Input */}
                                                <input
                                                    ref={composerInputRef}
                                                    type="text"
                                                    value={composerText}
                                                    onChange={handleComposerChange}
                                                    onFocus={() => {
                                                        requestAnimationFrame(() => scrollMessagesToBottom(true));
                                                    }}
                                                    placeholder={
                                                        selectedConversation.isOutgoingRequest
                                                            ? 'Send a text message request...'
                                                            : 'Message...'
                                                    }
                                                    maxLength={2000}
                                                    style={{
                                                        flex: 1,
                                                        minHeight: 38,
                                                        padding: '6px 8px',
                                                        borderRadius: 999,
                                                        border: 'none',
                                                        background: 'transparent',
                                                        color: 'var(--text-main, #FAFAFA)',
                                                        fontSize: '16px',
                                                        outline: 'none',
                                                        minWidth: 0
                                                    }}
                                                />

                                                {/* Inline Photo & Location Buttons (disabled while request is pending) */}
                                                {!selectedConversation.isOutgoingRequest && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => fileInputRef.current?.click()}
                                                            title="Share photo"
                                                            aria-label="Share photo"
                                                            style={{
                                                                width: 34,
                                                                height: 34,
                                                                borderRadius: '50%',
                                                                border: 'none',
                                                                background: 'transparent',
                                                                color: '#A1A1AA',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                cursor: 'pointer',
                                                                flexShrink: 0
                                                            }}
                                                        >
                                                            <ImageIcon size={18} />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={handleOpenLocationModal}
                                                            title="Share location"
                                                            aria-label="Share location"
                                                            style={{
                                                                width: 34,
                                                                height: 34,
                                                                borderRadius: '50%',
                                                                border: 'none',
                                                                background: 'transparent',
                                                                color: '#A1A1AA',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'center',
                                                                cursor: 'pointer',
                                                                flexShrink: 0
                                                            }}
                                                        >
                                                            <MapPin size={18} />
                                                        </button>
                                                    </>
                                                )}

                                                {/* Send Button */}
                                                <button
                                                    type="submit"
                                                    disabled={!composerText.trim()}
                                                    aria-label="Send message"
                                                    style={{
                                                        width: 36,
                                                        height: 36,
                                                        borderRadius: '50%',
                                                        border: 'none',
                                                        background: composerText.trim()
                                                            ? '#7C3AED'
                                                            : 'rgba(255, 255, 255, 0.06)',
                                                        color: composerText.trim() ? '#ffffff' : '#71717A',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: composerText.trim() ? 'pointer' : 'not-allowed',
                                                        flexShrink: 0,
                                                        transition: 'background-color 150ms ease, color 150ms ease'
                                                    }}
                                                >
                                                    <Send size={16} />
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* MODAL 1: IMAGE PREVIEW BEFORE SENDING */}
            {pendingImageModal && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        zIndex: 1200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: 440,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 14
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--text-primary)' }}>
                                Preview Image Before Sending
                            </h3>
                            <button
                                type="button"
                                onClick={() => setPendingImageModal(null)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div
                            style={{
                                borderRadius: 14,
                                overflow: 'hidden',
                                background: 'var(--bg-secondary)',
                                marginBottom: 12,
                                textAlign: 'center'
                            }}
                        >
                            <img
                                src={pendingImageModal.previewUrl}
                                alt="Upload preview"
                                style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain' }}
                            />
                        </div>

                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                            {pendingImageModal.file.name} • {(pendingImageModal.file.size / 1024).toFixed(1)} KB
                        </div>

                        <input
                            type="text"
                            value={pendingImageModal.caption}
                            onChange={(e) =>
                                setPendingImageModal((prev) => ({ ...prev, caption: e.target.value }))
                            }
                            placeholder="Add an optional caption..."
                            style={{
                                width: '100%',
                                padding: '10px 12px',
                                borderRadius: 11,
                                border: '1px solid var(--border-primary)',
                                background: 'var(--bg-input)',
                                color: 'var(--text-primary)',
                                fontSize: '0.86rem',
                                marginBottom: 12,
                                boxSizing: 'border-box'
                            }}
                        />

                        {pendingImageModal.error && (
                            <div
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 9,
                                    background: 'rgba(239,68,68,0.12)',
                                    color: 'var(--accent-red)',
                                    fontSize: '0.8rem',
                                    marginBottom: 12
                                }}
                            >
                                {pendingImageModal.error}
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => setPendingImageModal(null)}
                                style={{
                                    padding: '9px 14px',
                                    borderRadius: 10,
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={pendingImageModal.uploading}
                                onClick={handleConfirmSendImage}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '9px 16px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: 'var(--gradient-primary)',
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    cursor: pendingImageModal.uploading ? 'wait' : 'pointer'
                                }}
                            >
                                {pendingImageModal.uploading && <Loader2 size={15} className="spin" />}
                                <span>{pendingImageModal.uploading ? 'Uploading...' : 'Send Photo'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 2: ENLARGED IMAGE LIGHTBOX */}
            {lightboxImage && (
                <div
                    onClick={() => setLightboxImage(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.85)',
                        zIndex: 1250,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 20
                    }}
                >
                    <img
                        src={lightboxImage.url}
                        alt={lightboxImage.fileName || 'Enlarged chat photo'}
                        style={{
                            maxWidth: '92vw',
                            maxHeight: '80vh',
                            borderRadius: 14,
                            objectFit: 'contain'
                        }}
                    />
                    {lightboxImage.caption && (
                        <div style={{ color: '#ffffff', marginTop: 12, fontSize: '0.92rem', fontWeight: 600 }}>
                            {lightboxImage.caption}
                        </div>
                    )}
                </div>
            )}

            {/* MODAL 3: LOCATION SHARING WITH EXPLICIT CONSENT & PREVIEW */}
            {locationModalOpen && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        zIndex: 1200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: 460,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 10
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--text-primary)' }}>
                                Share Location (Explicit Consent)
                            </h3>
                            <button
                                type="button"
                                onClick={() => setLocationModalOpen(false)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 12px' }}>
                            KampusKash never tracks your location in the background. Choose to share a one-time GPS pin or a campus landmark below, then review the preview before sending.
                        </p>

                        <button
                            type="button"
                            onClick={handleRequestBrowserGpsLocation}
                            disabled={locationLoading}
                            style={{
                                width: '100%',
                                padding: '10px 14px',
                                borderRadius: 12,
                                border: '1px solid var(--accent-primary)',
                                background: 'var(--accent-glow)',
                                color: 'var(--accent-primary)',
                                fontWeight: 700,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                marginBottom: 12,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8
                            }}
                        >
                            <MapPin size={16} />
                            <span>
                                {locationLoading
                                    ? 'Requesting GPS permission...'
                                    : 'Use My Current GPS Location'}
                            </span>
                        </button>

                        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                            Or pick a Campus Landmark:
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                            {CAMPUS_QUICK_LOCATIONS.map((pin) => (
                                <button
                                    key={pin.label}
                                    type="button"
                                    onClick={() => handleSelectQuickCampusPin(pin)}
                                    style={{
                                        padding: '8px 12px',
                                        borderRadius: 10,
                                        border: '1px solid var(--border-primary)',
                                        background:
                                            locationDraft?.label === pin.label
                                                ? 'var(--accent-glow)'
                                                : 'var(--bg-secondary)',
                                        color: 'var(--text-primary)',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        textAlign: 'left',
                                        cursor: 'pointer'
                                    }}
                                >
                                    📍 {pin.label}
                                </button>
                            ))}
                        </div>

                        {locationError && (
                            <div
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 9,
                                    background: 'rgba(239,68,68,0.12)',
                                    color: 'var(--accent-red)',
                                    fontSize: '0.8rem',
                                    marginBottom: 12
                                }}
                            >
                                {locationError}
                            </div>
                        )}

                        {locationDraft && (
                            <div
                                style={{
                                    padding: 12,
                                    borderRadius: 12,
                                    background: 'var(--bg-secondary)',
                                    border: '1px solid var(--border-primary)',
                                    marginBottom: 14
                                }}
                            >
                                <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                                    Preview: {locationDraft.label}
                                </div>
                                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                                    Coordinates: {locationDraft.lat}, {locationDraft.lng}
                                </div>
                            </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => setLocationModalOpen(false)}
                                style={{
                                    padding: '9px 14px',
                                    borderRadius: 10,
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!locationDraft}
                                onClick={handleConfirmSendLocation}
                                style={{
                                    padding: '9px 16px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: locationDraft ? 'var(--gradient-primary)' : 'var(--bg-secondary)',
                                    color: locationDraft ? '#ffffff' : 'var(--text-muted)',
                                    fontWeight: 700,
                                    cursor: locationDraft ? 'pointer' : 'not-allowed'
                                }}
                            >
                                Confirm & Share Location
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 4: UNIFIED NEW MESSAGE & CREATE GROUP MODAL */}
            <NewChatModal
                isOpen={newChatModalOpen}
                onClose={() => setNewChatModalOpen(false)}
                currentUserId={userId}
                friendsList={friendsList}
                blockedUserIds={blockedUserIds}
                searchPublicProfiles={searchPublicProfiles}
                onStartDirectChat={handleStartDirectChat}
                onCreateGroup={handleCreateGroupChat}
            />

            {/* MODAL 5: PRIVACY & NOTIFICATION PREFERENCES */}
            {settingsModalOpen && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        zIndex: 1200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: 440,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)'
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 14
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--text-primary)' }}>
                                Messenger Privacy & Notifications
                            </h3>
                            <button
                                type="button"
                                onClick={() => setSettingsModalOpen(false)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
                            <label
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    fontSize: '0.85rem',
                                    color: 'var(--text-primary)'
                                }}
                            >
                                <span>
                                    <Eye size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
                                    Show my Online Status to friends
                                </span>
                                <input
                                    type="checkbox"
                                    checked={showOnlineStatus}
                                    onChange={(e) => setShowOnlineStatus(e.target.checked)}
                                />
                            </label>

                            <label
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    fontSize: '0.85rem',
                                    color: 'var(--text-primary)'
                                }}
                            >
                                <span>Show my Last Seen timestamp</span>
                                <input
                                    type="checkbox"
                                    checked={showLastSeen}
                                    onChange={(e) => setShowLastSeen(e.target.checked)}
                                />
                            </label>

                            <hr style={{ border: 'none', borderTop: '1px solid var(--border-primary)', width: '100%' }} />

                            <label
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    fontSize: '0.85rem',
                                    color: 'var(--text-primary)'
                                }}
                            >
                                <span>Enable Message Notifications</span>
                                <input
                                    type="checkbox"
                                    checked={notifPrefs.enabled}
                                    onChange={(e) =>
                                        setNotifPrefs((prev) => ({ ...prev, enabled: e.target.checked }))
                                    }
                                />
                            </label>

                            <label
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 10,
                                    fontSize: '0.85rem',
                                    color: 'var(--text-primary)'
                                }}
                            >
                                <span>Show message preview text on lock screen</span>
                                <input
                                    type="checkbox"
                                    checked={notifPrefs.showPreviewText}
                                    onChange={(e) =>
                                        setNotifPrefs((prev) => ({ ...prev, showPreviewText: e.target.checked }))
                                    }
                                />
                            </label>

                            <button
                                type="button"
                                onClick={async () => {
                                    const res = await requestMessagingNotificationPermission(userId);
                                    showToast(`Browser notification permission: ${res.permission}`);
                                }}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: 10,
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Request Browser Push Permission
                            </button>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => setSettingsModalOpen(false)}
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: 10,
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    fontWeight: 600,
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSavePrivacyAndNotifSettings}
                                style={{
                                    padding: '8px 16px',
                                    borderRadius: 10,
                                    border: 'none',
                                    background: 'var(--gradient-primary)',
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                Save Preferences
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 6: REPORT CONVERSATION */}
            {reportModalOpen && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        zIndex: 1200,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <form
                        onSubmit={handleReportPartner}
                        style={{
                            width: '100%',
                            maxWidth: 400,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)'
                        }}
                    >
                        <h3 style={{ margin: '0 0 10px', fontSize: '1rem', color: 'var(--text-primary)' }}>
                            Report Conversation
                        </h3>
                        <textarea
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            rows={3}
                            style={{
                                width: '100%',
                                padding: 10,
                                borderRadius: 10,
                                border: '1px solid var(--border-primary)',
                                background: 'var(--bg-input)',
                                color: 'var(--text-primary)',
                                marginBottom: 12,
                                boxSizing: 'border-box'
                            }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                            <button
                                type="button"
                                onClick={() => setReportModalOpen(false)}
                                style={{
                                    padding: '8px 12px',
                                    borderRadius: 9,
                                    border: '1px solid var(--border-primary)',
                                    background: 'var(--bg-secondary)',
                                    color: 'var(--text-primary)',
                                    cursor: 'pointer'
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                style={{
                                    padding: '8px 14px',
                                    borderRadius: 9,
                                    border: 'none',
                                    background: 'var(--accent-red)',
                                    color: '#ffffff',
                                    fontWeight: 700,
                                    cursor: 'pointer'
                                }}
                            >
                                Submit Report
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODAL 7 (PHASE 3): CHAT DEMO WALLET ACTIONS (SEND MONEY, REQUEST MONEY, SPLIT BILL) */}
            {DEMO_WALLET && chatPaymentActionModal && selectedConversation && (
                <div
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.68)',
                        zIndex: 1300,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: 460,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)',
                            maxHeight: '90vh',
                            overflowY: 'auto'
                        }}
                    >
                        <div
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '4px 10px',
                                borderRadius: 999,
                                background: 'var(--accent-glow)',
                                color: 'var(--accent-primary)',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                marginBottom: 10
                            }}
                        >
                            <ShieldCheck size={13} />
                            <span>{DEMO_P2P_BANNER_TEXT}</span>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 12
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                                {chatPaymentActionModal === 'send'
                                    ? `Send Demo Money to ${selectedConversation.friendProfile?.displayName}`
                                    : chatPaymentActionModal === 'request'
                                    ? `Request Demo Money from ${selectedConversation.friendProfile?.displayName}`
                                    : 'Split Bill with Friends'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setChatPaymentActionModal(null)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div
                            style={{
                                fontSize: '0.78rem',
                                color: 'var(--text-secondary)',
                                marginBottom: 12
                            }}
                        >
                            Available KampusKash Demo Balance:{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                                RM {Number(demoP2PWallet?.balance ?? 100).toFixed(2)}
                            </strong>
                        </div>

                        {chatPaymentError && (
                            <div
                                style={{
                                    padding: '8px 10px',
                                    borderRadius: 10,
                                    background: 'rgba(239,68,68,0.12)',
                                    color: 'var(--accent-red)',
                                    fontSize: '0.8rem',
                                    marginBottom: 12
                                }}
                            >
                                {chatPaymentError}
                            </div>
                        )}

                        {/* CHAT SEND MONEY: FORM STEP */}
                        {chatPaymentActionModal === 'send' && chatSendStep === 'form' && (
                            <form onSubmit={handleReviewChatSendMoney}>
                                <div style={{ marginBottom: 12 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Amount (RM)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        placeholder="25.00"
                                        value={chatAmount}
                                        onChange={(e) => setChatAmount(e.target.value)}
                                        required
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            borderRadius: 11,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-input)',
                                            color: 'var(--text-primary)',
                                            fontSize: '0.95rem',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>

                                <div style={{ marginBottom: 14 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Optional Note
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Nasi Lemak lunch share"
                                        value={chatNote}
                                        onChange={(e) => setChatNote(e.target.value)}
                                        maxLength={140}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            borderRadius: 11,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-input)',
                                            color: 'var(--text-primary)',
                                            fontSize: '0.88rem',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setChatPaymentActionModal(null)}
                                        style={{
                                            padding: '9px 14px',
                                            borderRadius: 10,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        style={{
                                            padding: '9px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: 'var(--gradient-primary)',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Review Payment Details
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* CHAT SEND MONEY: REVIEW & CONFIRM STEP */}
                        {chatPaymentActionModal === 'send' && chatSendStep === 'review' && (
                            <div>
                                <div
                                    style={{
                                        padding: 14,
                                        borderRadius: 14,
                                        background: 'var(--bg-secondary)',
                                        border: '1px solid var(--border-primary)',
                                        marginBottom: 14
                                    }}
                                >
                                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                                        Review Simulated Transfer
                                    </div>
                                    <div
                                        style={{
                                            fontSize: '1.5rem',
                                            fontWeight: 800,
                                            color: 'var(--text-primary)',
                                            margin: '4px 0 8px'
                                        }}
                                    >
                                        RM {Number(chatAmount || 0).toFixed(2)}
                                    </div>
                                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                        <div>
                                            <strong>Recipient:</strong>{' '}
                                            {selectedConversation.friendProfile?.displayName} (@
                                            {selectedConversation.friendProfile?.username})
                                        </div>
                                        <div>
                                            <strong>Note:</strong> {chatNote || 'Simulated P2P Transfer'}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setChatSendStep('form')}
                                        style={{
                                            padding: '9px 14px',
                                            borderRadius: 10,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Edit
                                    </button>
                                    <button
                                        type="button"
                                        disabled={chatPaymentProcessing}
                                        onClick={handleConfirmChatSendMoney}
                                        style={{
                                            padding: '9px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: 'var(--accent-green)',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {chatPaymentProcessing ? 'Processing...' : 'Confirm Transfer'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* CHAT SEND MONEY: SUCCESS RECEIPT STEP */}
                        {chatPaymentActionModal === 'send' &&
                            chatSendStep === 'receipt' &&
                            chatCompletedReceipt && (
                                <div style={{ textAlign: 'center' }}>
                                    <CheckCircle2
                                        size={38}
                                        color="var(--accent-green)"
                                        style={{ margin: '0 auto 6px' }}
                                    />
                                    <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>
                                        Demo Transfer Successful
                                    </div>
                                    <div
                                        style={{
                                            fontSize: '1.55rem',
                                            fontWeight: 800,
                                            color: 'var(--accent-green)',
                                            margin: '4px 0 10px'
                                        }}
                                    >
                                        RM {Number(chatCompletedReceipt.amount).toFixed(2)}
                                    </div>
                                    <div
                                        style={{
                                            textAlign: 'left',
                                            padding: 12,
                                            borderRadius: 12,
                                            background: 'var(--bg-secondary)',
                                            fontSize: '0.8rem',
                                            display: 'grid',
                                            gap: 5,
                                            marginBottom: 14
                                        }}
                                    >
                                        <div>
                                            <strong>Recipient:</strong> {chatCompletedReceipt.recipientName}
                                        </div>
                                        <div>
                                            <strong>Reference:</strong>{' '}
                                            <code>{chatCompletedReceipt.referenceCode}</code>
                                        </div>
                                        <div>
                                            <strong>Date &amp; Time:</strong>{' '}
                                            {new Date(chatCompletedReceipt.createdAt).toLocaleString()}
                                        </div>
                                        <div>
                                            <strong>Status:</strong> DEMO COMPLETED
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setChatPaymentActionModal(null)}
                                        style={{
                                            width: '100%',
                                            padding: '10px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: 'var(--gradient-primary)',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Done
                                    </button>
                                </div>
                            )}

                        {/* CHAT REQUEST MONEY */}
                        {chatPaymentActionModal === 'request' && (
                            <form onSubmit={handleConfirmChatRequestMoney}>
                                <div style={{ marginBottom: 12 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Request Amount (RM)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        placeholder="15.00"
                                        value={chatAmount}
                                        onChange={(e) => setChatAmount(e.target.value)}
                                        required
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            borderRadius: 11,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-input)',
                                            color: 'var(--text-primary)',
                                            fontSize: '0.95rem',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>

                                <div style={{ marginBottom: 14 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Reason / Note
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Grab ride share"
                                        value={chatNote}
                                        onChange={(e) => setChatNote(e.target.value)}
                                        maxLength={140}
                                        style={{
                                            width: '100%',
                                            padding: '10px 12px',
                                            borderRadius: 11,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-input)',
                                            color: 'var(--text-primary)',
                                            fontSize: '0.88rem',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setChatPaymentActionModal(null)}
                                        style={{
                                            padding: '9px 14px',
                                            borderRadius: 10,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={chatPaymentProcessing}
                                        style={{
                                            padding: '9px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: 'var(--gradient-primary)',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {chatPaymentProcessing ? 'Sending...' : 'Send Demo Request'}
                                    </button>
                                </div>
                            </form>
                        )}

                        {/* CHAT SPLIT BILL */}
                        {chatPaymentActionModal === 'split' && (
                            <form onSubmit={handleConfirmChatSplitBill}>
                                <div style={{ marginBottom: 10 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Bill Title
                                    </label>
                                    <input
                                        type="text"
                                        value={chatSplitTitle}
                                        onChange={(e) => setChatSplitTitle(e.target.value)}
                                        required
                                        style={{
                                            width: '100%',
                                            padding: '9px 12px',
                                            borderRadius: 10,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-input)',
                                            color: 'var(--text-primary)',
                                            boxSizing: 'border-box'
                                        }}
                                    />
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                                    <div>
                                        <label
                                            style={{
                                                display: 'block',
                                                fontSize: '0.78rem',
                                                fontWeight: 700,
                                                marginBottom: 4,
                                                color: 'var(--text-secondary)'
                                            }}
                                        >
                                            Total Bill (RM)
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.02"
                                            placeholder="90.00"
                                            value={chatAmount}
                                            onChange={(e) => setChatAmount(e.target.value)}
                                            required
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                borderRadius: 10,
                                                border: '1px solid var(--border-primary)',
                                                background: 'var(--bg-input)',
                                                color: 'var(--text-primary)',
                                                boxSizing: 'border-box'
                                            }}
                                        />
                                    </div>
                                    <div>
                                        <label
                                            style={{
                                                display: 'block',
                                                fontSize: '0.78rem',
                                                fontWeight: 700,
                                                marginBottom: 4,
                                                color: 'var(--text-secondary)'
                                            }}
                                        >
                                            Split Mode
                                        </label>
                                        <select
                                            value={chatSplitType}
                                            onChange={(e) => setChatSplitType(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '9px 12px',
                                                borderRadius: 10,
                                                border: '1px solid var(--border-primary)',
                                                background: 'var(--bg-input)',
                                                color: 'var(--text-primary)',
                                                boxSizing: 'border-box'
                                            }}
                                        >
                                            <option value="equal">Equal Split</option>
                                            <option value="custom">Custom Amounts</option>
                                        </select>
                                    </div>
                                </div>

                                <div style={{ marginBottom: 12 }}>
                                    <label
                                        style={{
                                            display: 'block',
                                            fontSize: '0.78rem',
                                            fontWeight: 700,
                                            marginBottom: 4,
                                            color: 'var(--text-secondary)'
                                        }}
                                    >
                                        Include Friends ({chatSplitFriendIds.length} selected + You)
                                    </label>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                                        {friendsList.map((f) => {
                                            const selected = chatSplitFriendIds.includes(f.id);
                                            return (
                                                <button
                                                    key={f.id}
                                                    type="button"
                                                    onClick={() =>
                                                        setChatSplitFriendIds((prev) =>
                                                            prev.includes(f.id)
                                                                ? prev.filter((id) => id !== f.id)
                                                                : [...prev, f.id]
                                                        )
                                                    }
                                                    style={{
                                                        padding: '5px 10px',
                                                        borderRadius: 999,
                                                        border: selected
                                                            ? '1.5px solid var(--accent-primary)'
                                                            : '1px solid var(--border-primary)',
                                                        background: selected
                                                            ? 'var(--accent-glow)'
                                                            : 'var(--bg-secondary)',
                                                        color: 'var(--text-primary)',
                                                        fontSize: '0.76rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    {selected ? '✓ ' : '+ '}
                                                    {f.displayName}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {chatSplitType === 'custom' && (
                                    <div
                                        style={{
                                            padding: 10,
                                            borderRadius: 10,
                                            background: 'var(--bg-secondary)',
                                            marginBottom: 12,
                                            display: 'grid',
                                            gap: 6
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>Your Share (RM)</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                style={{ width: 100, padding: '5px 8px', borderRadius: 8 }}
                                                value={chatSplitCustomMap[userId] || ''}
                                                onChange={(e) =>
                                                    setChatSplitCustomMap((prev) => ({
                                                        ...prev,
                                                        [userId]: e.target.value
                                                    }))
                                                }
                                            />
                                        </div>
                                        {chatSplitFriendIds.map((fid) => {
                                            const f = friendsList.find((x) => x.id === fid);
                                            return (
                                                <div
                                                    key={fid}
                                                    style={{
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'center'
                                                    }}
                                                >
                                                    <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                                                        {f?.displayName || fid} (RM)
                                                    </span>
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        style={{ width: 100, padding: '5px 8px', borderRadius: 8 }}
                                                        value={chatSplitCustomMap[fid] || ''}
                                                        onChange={(e) =>
                                                            setChatSplitCustomMap((prev) => ({
                                                                ...prev,
                                                                [fid]: e.target.value
                                                            }))
                                                        }
                                                    />
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                                    <button
                                        type="button"
                                        onClick={() => setChatPaymentActionModal(null)}
                                        style={{
                                            padding: '9px 14px',
                                            borderRadius: 10,
                                            border: '1px solid var(--border-primary)',
                                            background: 'var(--bg-secondary)',
                                            color: 'var(--text-primary)',
                                            fontWeight: 600,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={chatPaymentProcessing}
                                        style={{
                                            padding: '9px 16px',
                                            borderRadius: 10,
                                            border: 'none',
                                            background: 'var(--gradient-primary)',
                                            color: '#ffffff',
                                            fontWeight: 800,
                                            cursor: 'pointer'
                                        }}
                                    >
                                        {chatPaymentProcessing ? 'Creating...' : 'Create Split Bill'}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}

            {/* MODAL 8 (PHASE 3): DEMO TRANSACTION DETAILS MODAL FROM PAYMENT MESSAGE CARD */}
            {DEMO_WALLET && selectedPaymentCardDetail && (
                <div
                    onClick={() => setSelectedPaymentCardDetail(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0,0,0,0.68)',
                        zIndex: 1350,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 16
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: 420,
                            borderRadius: 20,
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-primary)',
                            padding: 20,
                            boxShadow: 'var(--shadow-lg)'
                        }}
                    >
                        <div
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '4px 10px',
                                borderRadius: 999,
                                background: 'var(--accent-glow)',
                                color: 'var(--accent-primary)',
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                marginBottom: 10
                            }}
                        >
                            <ShieldCheck size={13} />
                            <span>{DEMO_P2P_BANNER_TEXT}</span>
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 10
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                                {selectedPaymentCardDetail.cardTitle || 'Demo Transaction Details'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setSelectedPaymentCardDetail(null)}
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: 'var(--text-muted)',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div
                            style={{
                                fontSize: '1.6rem',
                                fontWeight: 800,
                                color: 'var(--accent-primary)',
                                marginBottom: 12
                            }}
                        >
                            RM {Number(selectedPaymentCardDetail.amountRM ?? selectedPaymentCardDetail.amount ?? 0).toFixed(2)}
                        </div>

                        <div
                            style={{
                                padding: 12,
                                borderRadius: 12,
                                background: 'var(--bg-secondary)',
                                fontSize: '0.82rem',
                                display: 'grid',
                                gap: 6,
                                marginBottom: 14
                            }}
                        >
                            <div>
                                <strong>From:</strong> {selectedPaymentCardDetail.senderName || 'Student'}
                            </div>
                            <div>
                                <strong>To:</strong> {selectedPaymentCardDetail.recipientName || 'Friend'}
                            </div>
                            <div>
                                <strong>Status:</strong>{' '}
                                <span style={{ textTransform: 'uppercase', fontWeight: 800 }}>
                                    {selectedPaymentCardDetail.status || 'completed'}
                                </span>
                            </div>
                            <div>
                                <strong>Reference:</strong>{' '}
                                <code>
                                    {selectedPaymentCardDetail.referenceCode ||
                                        selectedPaymentCardDetail.transferRefId}
                                </code>
                            </div>
                            {selectedPaymentCardDetail.note && (
                                <div>
                                    <strong>Note:</strong> {selectedPaymentCardDetail.note}
                                </div>
                            )}
                            <div>
                                <strong>Ledger Isolation:</strong> Simulated Social P2P Demo Ledger Only
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setSelectedPaymentCardDetail(null)}
                            style={{
                                width: '100%',
                                padding: '10px 14px',
                                borderRadius: 10,
                                border: 'none',
                                background: 'var(--gradient-primary)',
                                color: '#ffffff',
                                fontWeight: 800,
                                cursor: 'pointer'
                            }}
                        >
                            Close Details
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
