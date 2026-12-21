import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Send,
    Image as ImageIcon,
    MapPin,
    ArrowLeft,
    MoreVertical,
    ShieldOff,
    Flag,
    X,
    Sparkles,
    ChevronUp,
    Wallet,
    HandCoins,
    Split,
    Info,
    MessageCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { useVisualViewport, useIosBodyScrollLock } from '../hooks/useVisualViewport';
import NewChatModal from '../components/messages/NewChatModal';
import ConversationListPane from '../components/messages/ConversationListPane';
import MessageBubbleItem, { MessagesListSkeleton } from '../components/messages/MessageBubbleItem';
import MessageModals from '../components/messages/MessageModals';
import { VirtualList } from '../components/VirtualList';
import {
    renderAvatar,
    formatLastSeen,
    buildGroupedMessageItems
} from '../components/messages/messagesHelpers';
import '../styles/messages.css';
import {
    DEMO_WALLET,
    MESSAGES_SECTION_NAME,
    MESSAGE_TYPES,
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
    updateMessagingNotificationPrefs
} from '../services/messengerService';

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

    // Responsive mobile detection + jitter-free rAF window.visualViewport keyboard tracking (iOS/Android)
    const [isMobileView, setIsMobileView] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 860 : false));
    const chatContainerRef = useRef(null);
    const messagesScrollRef = useRef(null);
    const fileInputRef = useRef(null);
    const messagesEndRef = useRef(null);
    const composerInputRef = useRef(null);
    const typingStopTimerRef = useRef(null);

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

    // Modals: Image Preview, Lightbox, Location Share, New Chat, Settings, Report
    const [pendingImageModal, setPendingImageModal] = useState(null);
    const [lightboxImage, setLightboxImage] = useState(null);
    const [locationModalOpen, setLocationModalOpen] = useState(false);
    const [locationDraft, setLocationDraft] = useState(null);
    const [locationLoading, setLocationLoading] = useState(false);
    const [locationError, setLocationError] = useState('');
    const [newChatModalOpen, setNewChatModalOpen] = useState(false);
    const [settingsModalOpen, setSettingsModalOpen] = useState(false);
    const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
    const [reportModalOpen, setReportModalOpen] = useState(false);
    const [reportReason, setReportReason] = useState('Spam or unwanted messages');

    // Phase 3: Chat Demo Wallet Modals
    const [chatPaymentActionModal, setChatPaymentActionModal] = useState(null);
    const [chatSendStep, setChatSendStep] = useState('form');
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

    // Notification & Presence privacy state
    const [notifPrefs, setNotifPrefs] = useState(() => getMessagingNotificationPrefs(userId));
    const [showOnlineStatus, setShowOnlineStatus] = useState(
        publicProfile?.privacySettings?.showOnlineStatus !== false
    );
    const [showLastSeen, setShowLastSeen] = useState(
        publicProfile?.privacySettings?.showLastSeen !== false
    );

    const showToast = useCallback((msg, type = 'success') => {
        setToastMessage({ text: msg, type });
        setTimeout(() => {
            setToastMessage((prev) => (prev?.text === msg ? null : prev));
        }, 3400);
    }, []);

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

    useEffect(() => {
        if (selectedConversation?.isIncomingRequest) {
            setInboxView('requests');
        }
    }, [selectedConversation?.id, selectedConversation?.isIncomingRequest]);

    useEffect(() => {
        if (!isMobileView && !activeConversationId && inboxView === 'messages' && mainConversations.length > 0) {
            setActiveConversationId(mainConversations[0].id);
        }
    }, [isMobileView, activeConversationId, inboxView, mainConversations, setActiveConversationId]);

    const isActiveIncomingRequest = Boolean(selectedConversation?.isIncomingRequest);

    // Subscribe to messages for the active conversation
    useEffect(() => {
        if (!userId || !activeConversationId) {
            setMessagePageState({ messages: [], totalCount: 0, hasMore: false, oldestTimestamp: null });
            return undefined;
        }
        const isIncomingReq = isActiveIncomingRequest;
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
    }, [userId, activeConversationId, pageLimit, isActiveIncomingRequest, showToast]);

    // Poll typing indicator expiry every 1.2s for active conversation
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
    }, [userId, activeConversationId, messagePageState.messages.length]);

    useEffect(() => {
        scrollMessagesToBottom(true);
    }, [messagePageState.messages.length, activeConversationId, scrollMessagesToBottom]);

    const handleSelectConversation = useCallback(
        (convId, { skipRead = false } = {}) => {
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
        },
        [conversations, userId, setActiveConversationId, refreshConversationList]
    );

    const handleStartDirectChat = useCallback(
        (targetUser) => {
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
        },
        [userId, refreshConversationList, handleSelectConversation, showToast]
    );

    const handleCreateGroupChat = useCallback(
        ({ memberIds = [], name = '', icon = '' } = {}) => {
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
        },
        [userId, refreshConversationList, handleSelectConversation, showToast]
    );

    const handleAcceptMessageRequest = useCallback(() => {
        if (!userId || !selectedConversation?.id) return;
        try {
            acceptMessageRequest(selectedConversation.id, userId);
            setInboxView('messages');
            refreshConversationList();
            showToast('Message request accepted! You can now chat freely.');
        } catch (err) {
            showToast(err.message || 'Could not accept message request.', 'error');
        }
    }, [userId, selectedConversation?.id, refreshConversationList, showToast]);

    const handleDeleteMessageRequest = useCallback(() => {
        if (!userId || !selectedConversation?.id) return;
        try {
            deleteMessageRequest(selectedConversation.id, userId);
            setActiveConversationId(null);
            refreshConversationList();
            showToast('Message request deleted.');
        } catch (err) {
            showToast(err.message || 'Could not delete message request.', 'error');
        }
    }, [userId, selectedConversation?.id, setActiveConversationId, refreshConversationList, showToast]);

    const handleBlockMessageRequest = useCallback(async () => {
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
    }, [userId, selectedConversation, block, setActiveConversationId, refreshConversationList, showToast]);

    const handleOpenChatPaymentAction = useCallback(
        (mode) => {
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
        },
        [selectedConversation?.otherParticipantId]
    );

    const handleReviewChatSendMoney = useCallback(
        (e) => {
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
        },
        [chatAmount, demoP2PWallet?.balance]
    );

    const handleConfirmChatSendMoney = useCallback(async () => {
        if (!DEMO_WALLET || !selectedConversation?.otherParticipantId) return;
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
    }, [selectedConversation, sendSocialDemoMoney, chatAmount, chatNote, userId, refreshConversationList]);

    const handleConfirmChatRequestMoney = useCallback(
        async (e) => {
            e.preventDefault();
            if (!DEMO_WALLET || !selectedConversation?.otherParticipantId) return;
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
        },
        [selectedConversation, requestSocialDemoMoney, chatAmount, chatNote, showToast, refreshConversationList]
    );

    const handleConfirmChatSplitBill = useCallback(
        async (e) => {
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
                              { userId, amount: Number(chatSplitCustomMap[userId] || 0) },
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
        },
        [
            chatSplitFriendIds,
            chatSplitType,
            userId,
            chatSplitCustomMap,
            createSocialDemoSplitBill,
            chatSplitTitle,
            chatAmount,
            selectedConversation?.id,
            showToast,
            refreshConversationList
        ]
    );

    const handleRespondPaymentCardRequest = useCallback(
        async (requestId, action) => {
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
        },
        [respondSocialDemoRequest, showToast, refreshConversationList]
    );

    const handlePaySplitShareFromCard = useCallback(
        async (splitBillId) => {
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
        },
        [paySocialDemoSplitBill, userId, showToast, refreshConversationList]
    );

    const handleComposerChange = useCallback(
        (e) => {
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
        },
        [activeConversationId, userId]
    );

    const handleSendTextMessage = useCallback(
        (e) => {
            if (e) e.preventDefault();
            if (!userId || !activeConversationId) return;
            const trimmed = composerText.trim();
            if (!trimmed) return;

            try {
                if (typingStopTimerRef.current) {
                    clearTimeout(typingStopTimerRef.current);
                    typingStopTimerRef.current = null;
                }
                try {
                    setTypingIndicator(activeConversationId, userId, false);
                } catch {
                    // ignore typing clear error
                }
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
                requestAnimationFrame(() => scrollMessagesToBottom(true));
            } catch (err) {
                showToast(err.message || 'Failed to send message.', 'error');
            }
        },
        [
            userId,
            activeConversationId,
            composerText,
            replyingTo,
            selectedConversation,
            refreshConversationList,
            scrollMessagesToBottom,
            showToast
        ]
    );

    const handleQuickWaveGreeting = useCallback(() => {
        if (!userId || !activeConversationId || !selectedConversation) return;
        if (selectedConversation.isBlocked || selectedConversation.isIncomingRequest) return;
        const firstName = (selectedConversation.friendProfile?.displayName || '').trim().split(/\s+/)[0];
        const greeting = firstName ? `Hi ${firstName}! 👋` : 'Hey! 👋';
        try {
            sendMessage({
                conversationId: activeConversationId,
                senderId: userId,
                authenticatedUid: userId,
                type: MESSAGE_TYPES.TEXT,
                text: greeting
            });
            refreshConversationList();
            requestAnimationFrame(() => scrollMessagesToBottom(true));
        } catch (err) {
            showToast(err.message || 'Failed to send greeting.', 'error');
        }
    }, [userId, activeConversationId, selectedConversation, refreshConversationList, scrollMessagesToBottom, showToast]);

    const handleComposerKeyDown = useCallback(
        (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
                e.preventDefault();
                handleSendTextMessage();
            }
        },
        [handleSendTextMessage]
    );

    const handleFileSelect = useCallback(
        (e) => {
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
        },
        [showToast]
    );

    const handleConfirmSendImage = useCallback(async () => {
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
    }, [pendingImageModal, activeConversationId, userId, replyingTo, selectedConversation, refreshConversationList, showToast]);

    const handleOpenLocationModal = useCallback(() => {
        setLocationError('');
        setLocationDraft(null);
        setLocationModalOpen(true);
    }, []);

    const handleRequestBrowserGpsLocation = useCallback(async () => {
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
    }, []);

    const handleSelectQuickCampusPin = useCallback((pin) => {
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
    }, []);

    const handleConfirmSendLocation = useCallback(() => {
        if (!locationDraft || !activeConversationId || !userId) return;
        try {
            sendMessage({
                conversationId: activeConversationId,
                senderId: userId,
                authenticatedUid: userId,
                type: MESSAGE_TYPES.LOCATION,
                text: locationDraft.label || 'Shared Location',
                location: { ...locationDraft, consentGranted: true },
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
    }, [locationDraft, activeConversationId, userId, replyingTo, selectedConversation, refreshConversationList, showToast]);

    const handleToggleReactionPicker = useCallback((msgId) => {
        setActiveReactionPickerMsgId((prev) => (prev === msgId ? null : msgId));
    }, []);

    const handleToggleReaction = useCallback(
        (messageId, emoji) => {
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
        },
        [userId, activeConversationId, showToast]
    );

    const handleReplyToMessage = useCallback((msg) => {
        setReplyingTo(msg);
        composerInputRef.current?.focus();
    }, []);

    const handleDeleteOwnMessage = useCallback(
        (messageId) => {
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
        },
        [userId, activeConversationId, refreshConversationList, showToast]
    );

    const handleCopyMessageText = useCallback(
        async (msg) => {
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
        },
        [showToast]
    );

    const handleBlockOrUnblockPartner = useCallback(() => {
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
    }, [selectedConversation, unblock, block, showToast, refreshConversationList, refreshSocialAndWalletState, user]);

    const handleReportPartner = useCallback(
        (e) => {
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
        },
        [selectedConversation, report, reportReason, showToast]
    );

    const handleSavePrivacyAndNotifSettings = useCallback(async () => {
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
    }, [userId, notifPrefs, updatePrivacySettings, publicProfile?.privacySettings, showOnlineStatus, showLastSeen, refreshConversationList, showToast]);

    const handleSwitchToMessages = useCallback(() => {
        setInboxView('messages');
        if (selectedConversation?.isIncomingRequest) {
            setActiveConversationId(null);
        }
    }, [selectedConversation?.isIncomingRequest, setActiveConversationId]);

    const handleSwitchToRequests = useCallback(() => {
        setInboxView('requests');
        if (selectedConversation && !selectedConversation.isIncomingRequest) {
            setActiveConversationId(null);
        }
    }, [selectedConversation, setActiveConversationId]);

    const handleOpenSettings = useCallback(() => setSettingsModalOpen(true), []);
    const handleOpenNewChat = useCallback(() => setNewChatModalOpen(true), []);
    const handleCloseNewChat = useCallback(() => setNewChatModalOpen(false), []);

    const showConversationListPane = !isMobileView || !selectedConversation;
    const showChatPane = !isMobileView || Boolean(selectedConversation);
    const isMobileLockedChat = isMobileView && Boolean(selectedConversation);

    const { isMobileViewport, isKeyboardOpen } = useVisualViewport({
        targetRef: chatContainerRef,
        enabled: isMobileLockedChat,
        maxWidth: 859,
        onViewportResize: ({ shrunk }) => {
            if (shrunk) {
                scrollMessagesToBottom(true);
            }
        }
    });

    // True iOS body scroll lock when inside mobile full-screen chat
    useIosBodyScrollLock(isMobileLockedChat);

    const partnerPresence = useMemo(
        () =>
            selectedConversation
                ? getUserPresenceForViewer(selectedConversation.otherParticipantId, userId)
                : null,
        [selectedConversation, userId]
    );

    const currentHandleLabel =
        publicProfile?.handle ||
        publicProfile?.username ||
        user?.handle ||
        user?.username ||
        MESSAGES_SECTION_NAME;

    const groupedTimelineItems = useMemo(
        () => buildGroupedMessageItems(messagePageState.messages),
        [messagePageState.messages]
    );

    const getTimelineItemKey = useCallback((item) => item.id, []);

    const estimateTimelineItemHeight = useCallback(
        (item) => (item?.kind === 'date' ? 42 : 76),
        []
    );

    const renderTimelineItem = useCallback(
        (item) => {
            if (item.kind === 'date') {
                return (
                    <div className="kk-chat-date-sep" role="separator" aria-label={item.label}>
                        <span className="kk-chat-date-pill">{item.label}</span>
                    </div>
                );
            }
            const msg = item.msg;
            return (
                <MessageBubbleItem
                    msg={msg}
                    userId={userId}
                    isMobileView={isMobileView}
                    isGroupConversation={selectedConversation?.type === 'group'}
                    otherParticipantId={selectedConversation?.otherParticipantId}
                    isFirstInGroup={item.isFirstInGroup}
                    isLastInGroup={item.isLastInGroup}
                    isSingleInGroup={item.isSingleInGroup}
                    demoP2PRequests={demoP2PRequests}
                    demoP2PSplitBills={demoP2PSplitBills}
                    isReactionPickerOpen={activeReactionPickerMsgId === msg.id}
                    isCopied={copiedMsgId === msg.id}
                    onOpenLightbox={setLightboxImage}
                    onSelectPaymentCardDetail={setSelectedPaymentCardDetail}
                    onRespondPaymentCardRequest={handleRespondPaymentCardRequest}
                    onPaySplitShareFromCard={handlePaySplitShareFromCard}
                    onToggleReactionPicker={handleToggleReactionPicker}
                    onToggleReaction={handleToggleReaction}
                    onReply={handleReplyToMessage}
                    onCopy={handleCopyMessageText}
                    onDelete={handleDeleteOwnMessage}
                />
            );
        },
        [
            userId,
            isMobileView,
            selectedConversation?.type,
            selectedConversation?.otherParticipantId,
            demoP2PRequests,
            demoP2PSplitBills,
            activeReactionPickerMsgId,
            copiedMsgId,
            handleRespondPaymentCardRequest,
            handlePaySplitShareFromCard,
            handleToggleReactionPicker,
            handleToggleReaction,
            handleReplyToMessage,
            handleCopyMessageText,
            handleDeleteOwnMessage
        ]
    );

    const partnerDisplayName = selectedConversation?.friendProfile?.displayName || 'Friend';
    const partnerFirstName = partnerDisplayName.trim().split(/\s+/)[0] || partnerDisplayName;

    const splitShellContent = (
        <div
            ref={chatContainerRef}
            className={isMobileLockedChat ? 'kk-mobile-chat-portal' : !isMobileView ? 'kk-messages-split-shell' : undefined}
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
                          background: 'var(--bg-app)',
                          borderRadius: 0,
                          border: 'none',
                          boxShadow: 'none'
                      }
                    : isMobileView
                    ? {
                          display: 'flex',
                          minHeight: 'calc(100dvh - 160px)',
                          borderRadius: 16,
                          overflow: 'hidden',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-light)'
                      }
                    : undefined
            }
        >
            {/* LEFT PANE: VIRTUALIZED CONVERSATION LIST */}
            {showConversationListPane && (
                <ConversationListPane
                    isMobileView={isMobileView}
                    currentHandleLabel={currentHandleLabel}
                    openStatusComposer={openStatusComposer}
                    onOpenSettings={handleOpenSettings}
                    onOpenNewChat={handleOpenNewChat}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    inboxView={inboxView}
                    onSwitchToMessages={handleSwitchToMessages}
                    onSwitchToRequests={handleSwitchToRequests}
                    requestCount={requestConversations.length}
                    visibleConversations={visibleSidebarConversations}
                    activeConversationId={activeConversationId}
                    onSelectConversation={handleSelectConversation}
                    getStatusRingForUser={getStatusRingForUser}
                    messageRequestsTitle="Message Requests"
                    requestsLabel="Requests"
                />
            )}

            {/* RIGHT PANE: SELECTED CONVERSATION CHAT */}
            {showChatPane && (
                <div className="kk-chat-pane">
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
                                color: 'var(--text-muted)'
                            }}
                        >
                            <div
                                style={{
                                    width: 64,
                                    height: 64,
                                    borderRadius: 20,
                                    background: 'color-mix(in srgb, var(--primary) 16%, var(--bg-card-subtle))',
                                    color: 'var(--primary)',
                                    border: '1px solid color-mix(in srgb, var(--primary) 26%, transparent)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginBottom: 14
                                }}
                            >
                                <Sparkles size={28} aria-hidden="true" />
                            </div>
                            <h2 style={{ margin: '0 0 6px', fontSize: '1.1rem', color: 'var(--text-main)' }}>
                                Select a conversation
                            </h2>
                            <p style={{ maxWidth: 360, fontSize: '0.85rem', margin: '0 0 18px', lineHeight: 1.5 }}>
                                Choose a friend from the left panel to send messages, share photos, or pin campus study locations in real time.
                            </p>
                            <button
                                type="button"
                                onClick={handleOpenNewChat}
                                style={{
                                    padding: '10px 20px',
                                    borderRadius: 999,
                                    border: 'none',
                                    background: 'var(--gradient-primary, var(--primary))',
                                    color: 'var(--text-on-primary, #ffffff)',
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
                            {/* Conversation Top Bar */}
                            <div
                                className={`kk-chat-header ${isMobileLockedChat ? 'kk-chat-header--mobile' : ''}`}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                                    {isMobileView && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveConversationId(null)}
                                            aria-label="Back to conversations"
                                            className="kk-chat-header-btn"
                                            style={{
                                                borderRadius: 12,
                                                borderColor: 'var(--border-light)',
                                                background: 'var(--bg-card-subtle)'
                                            }}
                                        >
                                            <ArrowLeft size={18} aria-hidden="true" />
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
                                            gap: 11,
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
                                                    fontSize: '0.96rem',
                                                    color: 'var(--text-main)',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                    lineHeight: 1.25
                                                }}
                                            >
                                                {partnerDisplayName}
                                            </div>
                                            <div
                                                style={{
                                                    fontSize: '0.75rem',
                                                    color:
                                                        typingUsers.length > 0
                                                            ? 'var(--primary)'
                                                            : selectedConversation.type === 'group'
                                                            ? 'var(--text-muted)'
                                                            : partnerPresence?.state === 'online'
                                                            ? 'var(--income, #10B981)'
                                                            : 'var(--text-muted)',
                                                    fontWeight: typingUsers.length > 0 || partnerPresence?.state === 'online' ? 600 : 500,
                                                    marginTop: 1
                                                }}
                                            >
                                                {typingUsers.length > 0 ? (
                                                    'Typing...'
                                                ) : selectedConversation.type === 'group' ? (
                                                    `${selectedConversation.participants?.length || 1} group members`
                                                ) : partnerPresence?.state === 'online' ? (
                                                    <span className="kk-chat-online-pill">
                                                        <span className="kk-chat-online-dot" aria-hidden="true" />
                                                        <span>Online</span>
                                                    </span>
                                                ) : partnerPresence?.lastSeen ? (
                                                    formatLastSeen(partnerPresence.lastSeen)
                                                ) : (
                                                    `@${selectedConversation.friendProfile?.username || 'student'}`
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Header Actions Menu */}
                                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSelectedPublicProfileId &&
                                            setSelectedPublicProfileId(selectedConversation.otherParticipantId)
                                        }
                                        title="View profile & info"
                                        aria-label="View profile"
                                        className="kk-chat-header-btn"
                                    >
                                        <Info size={19} strokeWidth={1.9} aria-hidden="true" />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setHeaderMenuOpen((v) => !v)}
                                        title="Conversation options"
                                        aria-label="Conversation options"
                                        aria-expanded={headerMenuOpen}
                                        className="kk-chat-header-btn"
                                    >
                                        <MoreVertical size={19} strokeWidth={1.9} aria-hidden="true" />
                                    </button>

                                    {headerMenuOpen && (
                                        <div
                                            style={{
                                                position: 'absolute',
                                                top: 44,
                                                right: 0,
                                                width: 204,
                                                borderRadius: 14,
                                                background: 'var(--surface-solid, var(--bg-card))',
                                                border: '1px solid var(--border-light)',
                                                boxShadow: 'var(--shadow-card)',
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
                                                    color: 'var(--expense, #EF4444)',
                                                    fontSize: '0.82rem',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    textAlign: 'left'
                                                }}
                                            >
                                                <ShieldOff size={15} aria-hidden="true" />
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
                                                    color: 'var(--text-main)',
                                                    fontSize: '0.82rem',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    textAlign: 'left'
                                                }}
                                            >
                                                <Flag size={15} aria-hidden="true" />
                                                <span>Report Conversation</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Messages History Scroll Area (Virtualized for long threads) */}
                            <div
                                ref={messagesScrollRef}
                                className={`kk-chat-scroll ${isMobileLockedChat ? 'kk-chat-scroll--mobile' : ''}`}
                            >
                                {/* Incoming Message Request: Sender Profile Summary Card */}
                                {selectedConversation.isIncomingRequest && (
                                    <div className="kk-chat-column">
                                        <div
                                            style={{
                                                margin: '6px auto 14px',
                                                padding: '18px 20px',
                                                maxWidth: 360,
                                                width: '100%',
                                                borderRadius: 18,
                                                background: 'var(--surface-solid, var(--bg-card))',
                                                border: '1px solid var(--border-light)',
                                                boxShadow: 'var(--shadow-sm)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'center',
                                                textAlign: 'center',
                                                gap: 6
                                            }}
                                        >
                                            {renderAvatar(selectedConversation.friendProfile, 60, false, false)}
                                            <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-main)', marginTop: 4 }}>
                                                {selectedConversation.friendProfile?.displayName || 'KampusKash Student'}
                                            </div>
                                            <div style={{ fontSize: '0.78rem', color: 'var(--accent-fg, var(--primary))', fontWeight: 600 }}>
                                                @{selectedConversation.friendProfile?.handle || selectedConversation.friendProfile?.username || 'student'}
                                            </div>
                                            {selectedConversation.friendProfile?.university && (
                                                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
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
                                                        background: 'var(--bg-card-subtle)',
                                                        border: '1px solid var(--border-light)',
                                                        color: 'var(--text-muted)',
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
                                                        border: '1px solid color-mix(in srgb, var(--primary) 35%, transparent)',
                                                        background: 'color-mix(in srgb, var(--primary) 14%, var(--bg-card-subtle))',
                                                        color: 'var(--accent-fg, var(--primary))',
                                                        fontSize: '0.68rem',
                                                        fontWeight: 700,
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    View Profile
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Pagination: Load Older Messages */}
                                {messagePageState.hasMore && (
                                    <div className="kk-chat-column" style={{ alignItems: 'center', marginBottom: 10 }}>
                                        <button
                                            type="button"
                                            onClick={() => setPageLimit((prev) => prev + MESSAGES_PAGE_SIZE)}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                padding: '6px 14px',
                                                borderRadius: 999,
                                                border: '1px solid var(--border-light)',
                                                background: 'var(--surface-solid, var(--bg-card))',
                                                color: 'var(--accent-fg, var(--primary))',
                                                fontSize: '0.78rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                boxShadow: 'var(--shadow-sm)'
                                            }}
                                        >
                                            <ChevronUp size={14} aria-hidden="true" />
                                            <span>Load older messages</span>
                                        </button>
                                    </div>
                                )}

                                {isLoadingMessages ? (
                                    <MessagesListSkeleton />
                                ) : messagePageState.messages.length === 0 ? (
                                    <div className="kk-chat-column kk-chat-column--fill">
                                        <div className="kk-chat-empty-state">
                                            <div className="kk-chat-empty-icon-wrap">
                                                {renderAvatar(
                                                    selectedConversation.friendProfile,
                                                    68,
                                                    false,
                                                    false
                                                )}
                                                <span className="kk-chat-empty-badge" aria-hidden="true">
                                                    <MessageCircle size={14} strokeWidth={2.2} />
                                                </span>
                                            </div>
                                            <h3 className="kk-chat-empty-title">
                                                Say hi to {partnerFirstName} 👋
                                            </h3>
                                            <p className="kk-chat-empty-sub">
                                                No messages yet with {partnerDisplayName}. Send a note, share a photo, or pin a campus hangout spot below.
                                            </p>
                                            {!selectedConversation.isBlocked && !selectedConversation.isIncomingRequest && (
                                                <button
                                                    type="button"
                                                    className="kk-chat-empty-cta"
                                                    onClick={handleQuickWaveGreeting}
                                                >
                                                    <span>Wave hello 👋</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <VirtualList
                                        items={groupedTimelineItems}
                                        scrollContainerRef={messagesScrollRef}
                                        estimateItemHeight={estimateTimelineItemHeight}
                                        overscan={10}
                                        virtualizeThreshold={25}
                                        gap={0}
                                        innerClassName="kk-chat-column"
                                        getItemKey={getTimelineItemKey}
                                        renderItem={renderTimelineItem}
                                        ariaLabel="Conversation messages"
                                    />
                                )}

                                {/* Live Typing Indicator Bubble */}
                                {typingUsers.length > 0 && (
                                    <div className="kk-chat-column" style={{ marginTop: 4 }}>
                                        <div
                                            style={{
                                                alignSelf: 'flex-start',
                                                padding: '8px 14px',
                                                borderRadius: '18px 18px 18px 6px',
                                                background: 'var(--surface-solid, var(--bg-card))',
                                                border: '1px solid var(--border-light)',
                                                color: 'var(--primary)',
                                                fontSize: '0.78rem',
                                                fontWeight: 600,
                                                boxShadow: 'var(--shadow-sm)'
                                            }}
                                        >
                                            {typingUsers[0].displayName} is typing...
                                        </div>
                                    </div>
                                )}

                                <div ref={messagesEndRef} />
                            </div>

                            {/* Reply Banner above Composer */}
                            {replyingTo && (
                                <div
                                    style={{
                                        padding: '8px 18px',
                                        background: 'var(--surface-solid, var(--bg-card))',
                                        borderTop: '1px solid var(--border-light)',
                                        flexShrink: 0
                                    }}
                                >
                                    <div
                                        className="kk-chat-column"
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 8,
                                            fontSize: '0.8rem'
                                        }}
                                    >
                                        <div
                                            style={{
                                                minWidth: 0,
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap'
                                            }}
                                        >
                                            <span style={{ fontWeight: 700, color: 'var(--accent-fg, var(--primary))' }}>
                                                Replying to{' '}
                                                {replyingTo.senderId === userId
                                                    ? 'yourself'
                                                    : selectedConversation.friendProfile?.displayName}
                                                :{' '}
                                            </span>
                                            <span style={{ color: 'var(--text-muted)' }}>
                                                {replyingTo.text || 'Attachment'}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setReplyingTo(null)}
                                            aria-label="Cancel reply"
                                            style={{
                                                border: 'none',
                                                background: 'transparent',
                                                color: 'var(--text-muted)',
                                                cursor: 'pointer',
                                                padding: 4,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}
                                        >
                                            <X size={15} aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Composer Input Bar (or Blocked Banner / Incoming Request Action Bar) */}
                            {selectedConversation.isBlocked ? (
                                <div
                                    style={{
                                        padding: isMobileLockedChat
                                            ? '14px 16px max(16px, env(safe-area-inset-bottom, 0px))'
                                            : '14px 20px',
                                        background: 'var(--surface-solid, var(--bg-card))',
                                        borderTop: '1px solid var(--border-light)',
                                        flexShrink: 0
                                    }}
                                >
                                    <div
                                        className="kk-chat-column"
                                        style={{
                                            flexDirection: 'row',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            gap: 12
                                        }}
                                    >
                                        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                                            Messaging is disabled because this user is blocked.
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleBlockOrUnblockPartner}
                                            style={{
                                                padding: '7px 14px',
                                                borderRadius: 999,
                                                border: '1px solid var(--border-light)',
                                                background: 'var(--bg-card-subtle)',
                                                color: 'var(--text-main)',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                cursor: 'pointer'
                                            }}
                                        >
                                            Unblock
                                        </button>
                                    </div>
                                </div>
                            ) : selectedConversation.isIncomingRequest ? (
                                <div
                                    style={{
                                        padding: isMobileLockedChat
                                            ? '14px 14px max(16px, env(safe-area-inset-bottom, 0px))'
                                            : '16px 20px 18px',
                                        background: 'var(--surface-solid, var(--bg-card))',
                                        borderTop: '1px solid var(--border-light)',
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
                                            color: 'var(--text-muted)',
                                            textAlign: 'center',
                                            maxWidth: 460,
                                            lineHeight: 1.45
                                        }}
                                    >
                                        Accept message request from{' '}
                                        <strong style={{ color: 'var(--text-main)' }}>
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
                                                border: '1px solid color-mix(in srgb, var(--expense, #EF4444) 30%, transparent)',
                                                background: 'transparent',
                                                color: 'var(--expense, #EF4444)',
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
                                                border: '1px solid var(--border-light)',
                                                background: 'var(--bg-card-subtle)',
                                                color: 'var(--text-main)',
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
                                                background: 'var(--gradient-primary, var(--primary))',
                                                color: 'var(--text-on-primary, #FFFFFF)',
                                                fontSize: '0.84rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                boxShadow: '0 4px 16px color-mix(in srgb, var(--primary) 35%, transparent)'
                                            }}
                                        >
                                            Accept
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div
                                    className={[
                                        'kk-chat-composer-dock',
                                        isMobileLockedChat ? 'kk-chat-composer-dock--mobile' : '',
                                        isMobileLockedChat && isKeyboardOpen ? 'kk-chat-composer-dock--keyboard' : ''
                                    ]
                                        .filter(Boolean)
                                        .join(' ')}
                                >
                                    <div className="kk-chat-column">
                                        {/* Anti-Spam Notice for Outgoing Pending Message Requests */}
                                        {selectedConversation.isOutgoingRequest ? (
                                            <div
                                                style={{
                                                    padding: '2px 12px 8px',
                                                    fontSize: '0.74rem',
                                                    color: 'var(--text-muted)',
                                                    textAlign: 'center'
                                                }}
                                            >
                                                Waiting for @{selectedConversation.friendProfile?.handle || selectedConversation.friendProfile?.username || 'user'} to accept your request · {DEMO_WALLET ? 'Splits & location unlock once accepted.' : 'Location unlocks once accepted.'}
                                            </div>
                                        ) : DEMO_WALLET ? (
                                            /* Phase 3: Chat Wallet Action Controls Bar (smoothly collapses when mobile keyboard opens) */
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
                                                            padding: '0 4px 8px',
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
                                                                border: '1px solid var(--primary)',
                                                                background: 'color-mix(in srgb, var(--primary) 14%, var(--bg-card-subtle))',
                                                                color: 'var(--accent-fg, var(--primary))',
                                                                fontSize: '0.74rem',
                                                                fontWeight: 800,
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap'
                                                            }}
                                                        >
                                                            <Wallet size={13} aria-hidden="true" />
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
                                                                border: '1px solid var(--border-light)',
                                                                background: 'var(--bg-card-subtle)',
                                                                color: 'var(--text-main)',
                                                                fontSize: '0.74rem',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap'
                                                            }}
                                                        >
                                                            <HandCoins size={13} aria-hidden="true" />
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
                                                                border: '1px solid var(--border-light)',
                                                                background: 'var(--bg-card-subtle)',
                                                                color: 'var(--text-main)',
                                                                fontSize: '0.74rem',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                                whiteSpace: 'nowrap'
                                                            }}
                                                        >
                                                            <Split size={13} aria-hidden="true" />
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

                                        <form onSubmit={handleSendTextMessage} style={{ width: '100%' }}>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,image/gif"
                                                onChange={handleFileSelect}
                                                style={{ display: 'none' }}
                                            />

                                            <div className="kk-chat-composer-pill">
                                                <input
                                                    ref={composerInputRef}
                                                    type="text"
                                                    enterKeyHint="send"
                                                    autoComplete="off"
                                                    aria-label="Message input"
                                                    className="kk-chat-composer-input"
                                                    value={composerText}
                                                    onChange={handleComposerChange}
                                                    onKeyDown={handleComposerKeyDown}
                                                    onFocus={() => {
                                                        requestAnimationFrame(() => scrollMessagesToBottom(true));
                                                    }}
                                                    placeholder={
                                                        selectedConversation.isOutgoingRequest
                                                            ? 'Send a text message request...'
                                                            : `Message ${partnerFirstName}...`
                                                    }
                                                    maxLength={2000}
                                                    style={{ fontSize: '16px' }}
                                                />

                                                {!selectedConversation.isOutgoingRequest && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            className="kk-chat-icon-btn"
                                                            onClick={() => fileInputRef.current?.click()}
                                                            title="Share photo"
                                                            aria-label="Share photo"
                                                        >
                                                            <ImageIcon size={18} aria-hidden="true" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="kk-chat-icon-btn"
                                                            onClick={handleOpenLocationModal}
                                                            title="Share location"
                                                            aria-label="Share location"
                                                        >
                                                            <MapPin size={18} aria-hidden="true" />
                                                        </button>
                                                    </>
                                                )}

                                                <button
                                                    type="submit"
                                                    className="kk-chat-send-btn"
                                                    disabled={!composerText.trim()}
                                                    onMouseDown={(e) => e.preventDefault()}
                                                    aria-label="Send message"
                                                    title="Send message"
                                                >
                                                    <Send size={16} aria-hidden="true" />
                                                </button>
                                            </div>
                                        </form>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );

    return (
        <div
            className="ig-messages-root"
            style={
                isMobileView
                    ? {
                          maxWidth: '100%',
                          margin: '0 auto',
                          paddingBottom: 'calc(var(--mobile-nav-height, 66px) + 24px + env(safe-area-inset-bottom, 0px))'
                      }
                    : {
                          width: '100%',
                          height: '100%',
                          minHeight: 0,
                          display: 'flex',
                          flexDirection: 'column',
                          background: 'var(--bg-app)'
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
                        background: toastMessage.type === 'error' ? 'var(--expense, #EF4444)' : 'var(--primary)',
                        color: 'var(--text-on-primary, #ffffff)',
                        fontWeight: 600,
                        fontSize: '0.88rem',
                        boxShadow: 'var(--shadow-card)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8
                    }}
                >
                    <span>{toastMessage.text}</span>
                </div>
            )}

            {/* Main Messenger Split Container (portaled to document.body on mobile chat so transforms/nav never clip composer) */}
            {isMobileLockedChat && typeof document !== 'undefined' && document.body
                ? createPortal(splitShellContent, document.body)
                : splitShellContent}

            {/* MODAL 4: UNIFIED NEW MESSAGE & CREATE GROUP MODAL */}
            <NewChatModal
                isOpen={newChatModalOpen}
                onClose={handleCloseNewChat}
                currentUserId={userId}
                friendsList={friendsList}
                blockedUserIds={blockedUserIds}
                searchPublicProfiles={searchPublicProfiles}
                onStartDirectChat={handleStartDirectChat}
                onCreateGroup={handleCreateGroupChat}
            />

            {/* MODALS 1, 2, 3, 5, 6, 7, 8 (AnimatedModal overlays) */}
            <MessageModals
                userId={userId}
                friendsList={friendsList}
                selectedConversation={selectedConversation}
                demoP2PWallet={demoP2PWallet}
                showToast={showToast}
                pendingImageModal={pendingImageModal}
                setPendingImageModal={setPendingImageModal}
                onConfirmSendImage={handleConfirmSendImage}
                lightboxImage={lightboxImage}
                setLightboxImage={setLightboxImage}
                locationModalOpen={locationModalOpen}
                setLocationModalOpen={setLocationModalOpen}
                locationDraft={locationDraft}
                locationLoading={locationLoading}
                locationError={locationError}
                onRequestBrowserGpsLocation={handleRequestBrowserGpsLocation}
                onSelectQuickCampusPin={handleSelectQuickCampusPin}
                onConfirmSendLocation={handleConfirmSendLocation}
                settingsModalOpen={settingsModalOpen}
                setSettingsModalOpen={setSettingsModalOpen}
                showOnlineStatus={showOnlineStatus}
                setShowOnlineStatus={setShowOnlineStatus}
                showLastSeen={showLastSeen}
                setShowLastSeen={setShowLastSeen}
                notifPrefs={notifPrefs}
                setNotifPrefs={setNotifPrefs}
                onSavePrivacyAndNotifSettings={handleSavePrivacyAndNotifSettings}
                reportModalOpen={reportModalOpen}
                setReportModalOpen={setReportModalOpen}
                reportReason={reportReason}
                setReportReason={setReportReason}
                onReportPartner={handleReportPartner}
                chatPaymentActionModal={chatPaymentActionModal}
                setChatPaymentActionModal={setChatPaymentActionModal}
                chatSendStep={chatSendStep}
                setChatSendStep={setChatSendStep}
                chatAmount={chatAmount}
                setChatAmount={setChatAmount}
                chatNote={chatNote}
                setChatNote={setChatNote}
                chatSplitTitle={chatSplitTitle}
                setChatSplitTitle={setChatSplitTitle}
                chatSplitType={chatSplitType}
                setChatSplitType={setChatSplitType}
                chatSplitFriendIds={chatSplitFriendIds}
                setChatSplitFriendIds={setChatSplitFriendIds}
                chatSplitCustomMap={chatSplitCustomMap}
                setChatSplitCustomMap={setChatSplitCustomMap}
                chatPaymentError={chatPaymentError}
                setChatPaymentError={setChatPaymentError}
                chatPaymentProcessing={chatPaymentProcessing}
                chatCompletedReceipt={chatCompletedReceipt}
                onReviewChatSendMoney={handleReviewChatSendMoney}
                onConfirmChatSendMoney={handleConfirmChatSendMoney}
                onConfirmChatRequestMoney={handleConfirmChatRequestMoney}
                onConfirmChatSplitBill={handleConfirmChatSplitBill}
                selectedPaymentCardDetail={selectedPaymentCardDetail}
                setSelectedPaymentCardDetail={setSelectedPaymentCardDetail}
            />
        </div>
    );
}
