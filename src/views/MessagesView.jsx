import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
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
    Info
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { useVisualViewport, useIosBodyScrollLock } from '../hooks/useVisualViewport';
import NewChatModal from '../components/messages/NewChatModal';
import ConversationListPane from '../components/messages/ConversationListPane';
import MessageBubbleItem, { MessagesListSkeleton } from '../components/messages/MessageBubbleItem';
import MessageModals from '../components/messages/MessageModals';
import { VirtualList } from '../components/VirtualList';
import { renderAvatar, formatLastSeen } from '../components/messages/messagesHelpers';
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
    }, [userId, activeConversationId, messagePageState]);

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
        },
        [userId, activeConversationId, composerText, replyingTo, selectedConversation, refreshConversationList, showToast]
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

    const getMessageKey = useCallback((msg) => msg.id, []);

    const renderMessageBubble = useCallback(
        (msg) => (
            <MessageBubbleItem
                msg={msg}
                userId={userId}
                isMobileView={isMobileView}
                isGroupConversation={selectedConversation?.type === 'group'}
                otherParticipantId={selectedConversation?.otherParticipantId}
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
        ),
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

            {/* Main Messenger Split Container */}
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
                                    onClick={handleOpenNewChat}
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
                                {/* Conversation Top Bar */}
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

                                {/* Messages History Scroll Area (Virtualized for long threads) */}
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
                                        <MessagesListSkeleton />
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
                                        <VirtualList
                                            items={messagePageState.messages}
                                            scrollContainerRef={messagesScrollRef}
                                            estimateItemHeight={84}
                                            overscan={10}
                                            virtualizeThreshold={25}
                                            gap={10}
                                            getItemKey={getMessageKey}
                                            renderItem={renderMessageBubble}
                                            ariaLabel="Conversation messages"
                                        />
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
