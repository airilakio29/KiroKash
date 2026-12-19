import React from 'react';
import { MapPin, Eye, X, Loader2, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { DEMO_WALLET } from '../../config/appConstants';
import { DEMO_P2P_BANNER_TEXT } from '../../services/demoWalletService';
import { requestMessagingNotificationPermission } from '../../services/messengerService';
import { AnimatedModal } from '../AnimatedOverlay';
import { CAMPUS_QUICK_LOCATIONS } from './messagesHelpers';

const MessageModals = React.memo(function MessageModals({
    userId,
    friendsList,
    selectedConversation,
    demoP2PWallet,
    showToast,
    // Modal 1: Pending Image
    pendingImageModal,
    setPendingImageModal,
    onConfirmSendImage,
    // Modal 2: Lightbox
    lightboxImage,
    setLightboxImage,
    // Modal 3: Location Share
    locationModalOpen,
    setLocationModalOpen,
    locationDraft,
    locationLoading,
    locationError,
    onRequestBrowserGpsLocation,
    onSelectQuickCampusPin,
    onConfirmSendLocation,
    // Modal 5: Privacy & Notifications
    settingsModalOpen,
    setSettingsModalOpen,
    showOnlineStatus,
    setShowOnlineStatus,
    showLastSeen,
    setShowLastSeen,
    notifPrefs,
    setNotifPrefs,
    onSavePrivacyAndNotifSettings,
    // Modal 6: Report Conversation
    reportModalOpen,
    setReportModalOpen,
    reportReason,
    setReportReason,
    onReportPartner,
    // Modal 7: Demo Wallet Chat Actions
    chatPaymentActionModal,
    setChatPaymentActionModal,
    chatSendStep,
    setChatSendStep,
    chatAmount,
    setChatAmount,
    chatNote,
    setChatNote,
    chatSplitTitle,
    setChatSplitTitle,
    chatSplitType,
    setChatSplitType,
    chatSplitFriendIds,
    setChatSplitFriendIds,
    chatSplitCustomMap,
    setChatSplitCustomMap,
    chatPaymentError,
    chatPaymentProcessing,
    chatCompletedReceipt,
    onReviewChatSendMoney,
    onConfirmChatSendMoney,
    onConfirmChatRequestMoney,
    onConfirmChatSplitBill,
    // Modal 8: Demo Transaction Detail
    selectedPaymentCardDetail,
    setSelectedPaymentCardDetail
}) {
    return (
        <>
            {/* MODAL 1: IMAGE PREVIEW BEFORE SENDING */}
            <AnimatedModal
                isOpen={Boolean(pendingImageModal)}
                onClose={() => setPendingImageModal(null)}
                ariaLabel="Preview image before sending"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1200 }}
                contentStyle={{ maxWidth: 440, padding: 20, borderRadius: 20 }}
            >
                {pendingImageModal && (
                    <div>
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
                                onClick={onConfirmSendImage}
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
                )}
            </AnimatedModal>

            {/* MODAL 2: ENLARGED IMAGE LIGHTBOX */}
            <AnimatedModal
                isOpen={Boolean(lightboxImage)}
                onClose={() => setLightboxImage(null)}
                ariaLabel="Enlarged chat photo"
                mobileVariant="scale"
                backdropStyle={{ background: 'rgba(0,0,0,0.85)', zIndex: 1250, padding: 20 }}
                contentStyle={{
                    background: 'transparent',
                    border: 'none',
                    boxShadow: 'none',
                    width: 'auto',
                    maxWidth: '92vw',
                    padding: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center'
                }}
            >
                {lightboxImage && (
                    <>
                        <img
                            src={lightboxImage.url}
                            alt={lightboxImage.fileName || 'Enlarged chat photo'}
                            onClick={() => setLightboxImage(null)}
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
                    </>
                )}
            </AnimatedModal>

            {/* MODAL 3: LOCATION SHARING WITH EXPLICIT CONSENT & PREVIEW */}
            <AnimatedModal
                isOpen={locationModalOpen}
                onClose={() => setLocationModalOpen(false)}
                ariaLabel="Share location"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1200 }}
                contentStyle={{ maxWidth: 460, padding: 20, borderRadius: 20 }}
            >
                <div>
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
                        onClick={onRequestBrowserGpsLocation}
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
                                onClick={() => onSelectQuickCampusPin(pin)}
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
                            onClick={onConfirmSendLocation}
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
                            Confirm &amp; Share Location
                        </button>
                    </div>
                </div>
            </AnimatedModal>

            {/* MODAL 5: PRIVACY & NOTIFICATION PREFERENCES */}
            <AnimatedModal
                isOpen={settingsModalOpen}
                onClose={() => setSettingsModalOpen(false)}
                ariaLabel="Messenger privacy and notifications"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1200 }}
                contentStyle={{ maxWidth: 440, padding: 20, borderRadius: 20 }}
            >
                <div>
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 14
                        }}
                    >
                        <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--text-primary)' }}>
                            Messenger Privacy &amp; Notifications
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
                            onClick={onSavePrivacyAndNotifSettings}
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
            </AnimatedModal>

            {/* MODAL 6: REPORT CONVERSATION */}
            <AnimatedModal
                isOpen={reportModalOpen}
                onClose={() => setReportModalOpen(false)}
                ariaLabel="Report conversation"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1200 }}
                contentStyle={{ maxWidth: 400, padding: 20, borderRadius: 20 }}
            >
                <form onSubmit={onReportPartner}>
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
            </AnimatedModal>

            {/* MODAL 7 (PHASE 3): CHAT DEMO WALLET ACTIONS */}
            <AnimatedModal
                isOpen={Boolean(DEMO_WALLET && chatPaymentActionModal && selectedConversation)}
                onClose={() => setChatPaymentActionModal(null)}
                ariaLabel="Chat demo wallet actions"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1300 }}
                contentStyle={{ maxWidth: 460, padding: 20, borderRadius: 20, maxHeight: '90vh', overflowY: 'auto' }}
            >
                {DEMO_WALLET && chatPaymentActionModal && selectedConversation && (
                    <div>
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

                        {chatPaymentActionModal === 'send' && chatSendStep === 'form' && (
                            <form onSubmit={onReviewChatSendMoney}>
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
                                        onClick={onConfirmChatSendMoney}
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

                        {chatPaymentActionModal === 'request' && (
                            <form onSubmit={onConfirmChatRequestMoney}>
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

                        {chatPaymentActionModal === 'split' && (
                            <form onSubmit={onConfirmChatSplitBill}>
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
                )}
            </AnimatedModal>

            {/* MODAL 8 (PHASE 3): DEMO TRANSACTION DETAILS MODAL */}
            <AnimatedModal
                isOpen={Boolean(DEMO_WALLET && selectedPaymentCardDetail)}
                onClose={() => setSelectedPaymentCardDetail(null)}
                ariaLabel="Demo transaction details"
                mobileVariant="sheet"
                backdropStyle={{ zIndex: 1350 }}
                contentStyle={{ maxWidth: 420, padding: 20, borderRadius: 20 }}
            >
                {DEMO_WALLET && selectedPaymentCardDetail && (
                    <div>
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
                )}
            </AnimatedModal>
        </>
    );
});

export default MessageModals;
