import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Users, Check, MessageSquare, Send } from 'lucide-react';
import UserAvatar from '../UserAvatar';
import { getAvatarSvg } from '../Avatars';
import { lockBodyScroll } from '../../hooks/useAnimatedPresence';

const GROUP_ICON_OPTIONS = ['💬', '🏠', '🍜', '💸', '📚', '🚗', '🎓', '☕'];

function renderModalAvatar(profile, size = 40) {
    const avatarId = profile?.avatarId || profile?.avatar || 'cat';
    const isCustomOrPreset =
        typeof avatarId === 'string' &&
        (avatarId.startsWith('preset-') || avatarId.startsWith('data:') || avatarId.startsWith('http'));

    if (isCustomOrPreset) {
        return <UserAvatar avatar={avatarId} name={profile?.displayName || 'Student'} size={size} />;
    }

    return (
        <div
            style={{
                width: size,
                height: size,
                borderRadius: '50%',
                overflow: 'hidden',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1.5px solid rgba(255, 255, 255, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
            }}
        >
            {getAvatarSvg(avatarId)}
        </div>
    );
}

export default function NewChatModal(props) {
    if (!props.isOpen) return null;
    return <NewChatModalInner {...props} />;
}

function NewChatModalInner({
    onClose,
    currentUserId,
    friendsList = [],
    blockedUserIds = [],
    searchPublicProfiles,
    onStartDirectChat,
    onCreateGroup
}) {
    const [query, setQuery] = useState('');
    const [selectedUsers, setSelectedUsers] = useState([]);
    const [explicitGroupMode, setExplicitGroupMode] = useState(false);
    const [groupName, setGroupName] = useState('');
    const [groupIcon, setGroupIcon] = useState('💬');
    const [errorText, setErrorText] = useState('');
    const searchInputRef = useRef(null);

    useEffect(() => {
        const unlockScroll = lockBodyScroll();
        const raf = requestAnimationFrame(() => {
            searchInputRef.current?.focus();
        });
        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose?.();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            unlockScroll();
            cancelAnimationFrame(raf);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [onClose]);

    const friendIdSet = useMemo(
        () => new Set((friendsList || []).map((f) => String(f.id))),
        [friendsList]
    );

    const selectedIdSet = useMemo(
        () => new Set(selectedUsers.map((u) => String(u.id))),
        [selectedUsers]
    );

    // Search ALL KampusKash users (friends prioritized first, then campus peers)
    const candidateUsers = useMemo(() => {
        const rawResults = searchPublicProfiles
            ? searchPublicProfiles(query, {
                  viewerId: currentUserId,
                  excludeUserId: currentUserId,
                  blockedUserIds,
                  pageSize: 40
              })
            : [];

        const list = Array.isArray(rawResults) ? rawResults : rawResults?.results || [];
        const byId = new Map();

        // Ensure connected friends always appear even if their allowDiscovery is off
        const q = query.trim().toLowerCase().replace(/^@+/, '');
        for (const f of friendsList || []) {
            if (!f?.id || f.id === currentUserId) continue;
            if (blockedUserIds.includes(f.id)) continue;
            if (q) {
                const match =
                    (f.displayName || '').toLowerCase().includes(q) ||
                    (f.handle || f.username || '').toLowerCase().includes(q) ||
                    (f.university || '').toLowerCase().includes(q);
                if (!match) continue;
            }
            byId.set(String(f.id), { ...f, isFriend: true });
        }

        for (const person of list) {
            if (!person?.id || person.id === currentUserId) continue;
            const key = String(person.id);
            if (!byId.has(key)) {
                byId.set(key, { ...person, isFriend: friendIdSet.has(key) });
            }
        }

        return Array.from(byId.values()).sort((a, b) => {
            if (Number(b.isFriend) !== Number(a.isFriend)) {
                return Number(b.isFriend) - Number(a.isFriend);
            }
            return (a.displayName || '').localeCompare(b.displayName || '');
        });
    }, [query, searchPublicProfiles, currentUserId, blockedUserIds, friendsList, friendIdSet]);

    const isGroupMode = explicitGroupMode || selectedUsers.length >= 2;
    const singleSelected = selectedUsers.length === 1 ? selectedUsers[0] : null;
    const isSingleNonFriend = Boolean(singleSelected && !isGroupMode && !friendIdSet.has(String(singleSelected.id)));

    const handleToggleUser = (person) => {
        setErrorText('');
        const id = String(person.id);
        setSelectedUsers((prev) => {
            if (prev.some((u) => String(u.id) === id)) {
                return prev.filter((u) => String(u.id) !== id);
            }
            return [...prev, person];
        });
    };

    const handleRemoveChip = (userId) => {
        setErrorText('');
        setSelectedUsers((prev) => prev.filter((u) => String(u.id) !== String(userId)));
    };

    const handleSubmit = () => {
        setErrorText('');
        if (selectedUsers.length === 0) return;

        if (isGroupMode) {
            if (selectedUsers.length < 2) {
                setErrorText('Select at least 2 people to create a group chat.');
                return;
            }
            const fallbackName = selectedUsers
                .slice(0, 3)
                .map((u) => String(u.displayName || u.handle || 'Student').split(/\s+/)[0])
                .join(', ');
            const finalName = groupName.trim() || fallbackName || 'Campus Group';
            onCreateGroup?.({
                memberIds: selectedUsers.map((u) => u.id),
                name: finalName,
                icon: groupIcon
            });
            return;
        }

        if (singleSelected) {
            onStartDirectChat?.(singleSelected);
        }
    };

    const ctaDisabled = isGroupMode ? selectedUsers.length < 2 : selectedUsers.length === 0;
    const ctaLabel = isGroupMode
        ? 'Create Group'
        : isSingleNonFriend
        ? 'Send Request'
        : 'Chat';

    const modalContent = (
        <div
            role="dialog"
            aria-modal="true"
            aria-label={isGroupMode ? 'Create Group Chat' : 'New Message'}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose?.();
            }}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.72)',
                backdropFilter: 'blur(8px)',
                WebkitBackdropFilter: 'blur(8px)',
                zIndex: 1300,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                animation: 'kkModalBackdropIn 200ms cubic-bezier(0.22, 1, 0.36, 1) both'
            }}
        >
            <div
                style={{
                    width: '100%',
                    maxWidth: 460,
                    maxHeight: '86vh',
                    borderRadius: 20,
                    background: '#09090B',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    boxShadow: '0 24px 64px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(124, 58, 237, 0.14)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    animation: 'kkModalPanelIn 240ms cubic-bezier(0.22, 1, 0.36, 1) both'
                }}
            >
                {/* Modal Top Header */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '16px 18px 14px',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        gap: 10
                    }}
                >
                    <h3
                        style={{
                            margin: 0,
                            fontSize: '1rem',
                            fontWeight: 800,
                            color: '#FAFAFA',
                            letterSpacing: '-0.01em'
                        }}
                    >
                        {isGroupMode ? 'New Group' : 'New Message'}
                    </h3>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                            type="button"
                            onClick={() => {
                                setExplicitGroupMode((prev) => !prev);
                                setErrorText('');
                            }}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 11px',
                                borderRadius: 999,
                                border: isGroupMode
                                    ? '1px solid rgba(124, 58, 237, 0.65)'
                                    : '1px solid rgba(255, 255, 255, 0.12)',
                                background: isGroupMode
                                    ? 'rgba(124, 58, 237, 0.22)'
                                    : 'rgba(255, 255, 255, 0.04)',
                                color: isGroupMode ? '#DDD6FE' : '#D4D4D8',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease'
                            }}
                        >
                            <Users size={13} />
                            <span>New Group</span>
                        </button>

                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close modal"
                            style={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                border: 'none',
                                background: 'rgba(255, 255, 255, 0.06)',
                                color: '#A1A1AA',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                            }}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Selected Chips + Search Input */}
                <div
                    style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10
                    }}
                >
                    {selectedUsers.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#71717A', marginRight: 2 }}>
                                To:
                            </span>
                            {selectedUsers.map((person) => (
                                <span
                                    key={person.id}
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        padding: '4px 9px 4px 10px',
                                        borderRadius: 999,
                                        background: 'rgba(124, 58, 237, 0.22)',
                                        border: '1px solid rgba(167, 139, 250, 0.4)',
                                        color: '#EDE9FE',
                                        fontSize: '0.76rem',
                                        fontWeight: 700
                                    }}
                                >
                                    <span>{person.displayName}</span>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveChip(person.id)}
                                        aria-label={`Remove ${person.displayName}`}
                                        style={{
                                            border: 'none',
                                            background: 'transparent',
                                            color: '#C4B5FD',
                                            padding: 0,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <X size={13} />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '9px 13px',
                            borderRadius: 999,
                            background: 'rgba(255, 255, 255, 0.05)',
                            border: '1px solid rgba(255, 255, 255, 0.09)'
                        }}
                    >
                        <Search size={15} style={{ color: '#71717A', flexShrink: 0 }} />
                        <input
                            ref={searchInputRef}
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search any user by @username or name..."
                            aria-label="Search any user by @username or name"
                            style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#FAFAFA',
                                fontSize: '0.86rem',
                                width: '100%',
                                outline: 'none'
                            }}
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                aria-label="Clear search"
                                style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#71717A',
                                    cursor: 'pointer',
                                    padding: 2,
                                    display: 'inline-flex'
                                }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    {/* Automatic Group Mode Inputs (when 2+ users selected OR New Group toggled) */}
                    {isGroupMode && (
                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 8,
                                padding: '10px 12px',
                                borderRadius: 14,
                                background: 'rgba(124, 58, 237, 0.08)',
                                border: '1px solid rgba(124, 58, 237, 0.25)'
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span
                                    style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: '50%',
                                        background: 'rgba(124, 58, 237, 0.25)',
                                        border: '1px solid rgba(167, 139, 250, 0.4)',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '1.05rem',
                                        flexShrink: 0
                                    }}
                                >
                                    {groupIcon}
                                </span>
                                <input
                                    type="text"
                                    value={groupName}
                                    onChange={(e) => setGroupName(e.target.value)}
                                    placeholder="Group name (e.g., UTP Housemates, Mamak Split)"
                                    maxLength={80}
                                    aria-label="Group name"
                                    style={{
                                        flex: 1,
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#FAFAFA',
                                        fontSize: '0.86rem',
                                        fontWeight: 600,
                                        outline: 'none',
                                        minWidth: 0
                                    }}
                                />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {GROUP_ICON_OPTIONS.map((emoji) => (
                                    <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => setGroupIcon(emoji)}
                                        aria-label={`Select group icon ${emoji}`}
                                        style={{
                                            width: 30,
                                            height: 30,
                                            borderRadius: 9,
                                            border:
                                                groupIcon === emoji
                                                    ? '1px solid #7C3AED'
                                                    : '1px solid rgba(255, 255, 255, 0.08)',
                                            background:
                                                groupIcon === emoji
                                                    ? 'rgba(124, 58, 237, 0.28)'
                                                    : 'rgba(255, 255, 255, 0.03)',
                                            cursor: 'pointer',
                                            fontSize: '0.92rem',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* User Results List */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '8px 10px', minHeight: 220, maxHeight: 330 }}>
                    {candidateUsers.length === 0 ? (
                        <div style={{ padding: '32px 16px', textAlign: 'center', color: '#71717A', fontSize: '0.84rem' }}>
                            {query
                                ? `No KampusKash users found for "${query}".`
                                : 'No users available to message right now.'}
                        </div>
                    ) : (
                        candidateUsers.map((person) => {
                            const isSelected = selectedIdSet.has(String(person.id));
                            const isFriend = friendIdSet.has(String(person.id));
                            const handle = person.handle || person.username || 'student';

                            return (
                                <button
                                    key={person.id}
                                    type="button"
                                    onClick={() => handleToggleUser(person)}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: 12,
                                        padding: '9px 10px',
                                        marginBottom: 2,
                                        borderRadius: 12,
                                        border: 'none',
                                        background: isSelected
                                            ? 'rgba(124, 58, 237, 0.14)'
                                            : 'transparent',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        transition: 'background-color 140ms ease'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0, flex: 1 }}>
                                        {renderModalAvatar(person, 40)}
                                        <div style={{ minWidth: 0, flex: 1 }}>
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 6,
                                                    minWidth: 0
                                                }}
                                            >
                                                <span
                                                    style={{
                                                        fontWeight: 700,
                                                        fontSize: '0.88rem',
                                                        color: '#FAFAFA',
                                                        overflow: 'hidden',
                                                        textOverflow: 'ellipsis',
                                                        whiteSpace: 'nowrap'
                                                    }}
                                                >
                                                    {person.displayName}
                                                </span>
                                                {!isFriend && (
                                                    <span
                                                        style={{
                                                            padding: '2px 7px',
                                                            borderRadius: 999,
                                                            background: 'rgba(255, 255, 255, 0.06)',
                                                            border: '1px solid rgba(255, 255, 255, 0.1)',
                                                            color: '#A1A1AA',
                                                            fontSize: '0.66rem',
                                                            fontWeight: 600,
                                                            flexShrink: 0
                                                        }}
                                                    >
                                                        Not friends
                                                    </span>
                                                )}
                                            </div>
                                            <div
                                                style={{
                                                    fontSize: '0.75rem',
                                                    color: '#71717A',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap'
                                                }}
                                            >
                                                @{handle}
                                                {person.university ? ` · ${person.university}` : ''}
                                            </div>
                                        </div>
                                    </div>

                                    <span
                                        aria-hidden="true"
                                        style={{
                                            width: 22,
                                            height: 22,
                                            borderRadius: '50%',
                                            border: isSelected
                                                ? '1px solid #7C3AED'
                                                : '1.5px solid rgba(255, 255, 255, 0.22)',
                                            background: isSelected ? '#7C3AED' : 'transparent',
                                            color: '#FFFFFF',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0,
                                            transition: 'background-color 140ms ease, border-color 140ms ease'
                                        }}
                                    >
                                        {isSelected && <Check size={13} strokeWidth={3} />}
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>

                {/* Footer CTA */}
                <div
                    style={{
                        padding: '12px 16px 16px',
                        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8
                    }}
                >
                    {errorText && (
                        <div style={{ fontSize: '0.76rem', color: '#F87171', fontWeight: 600 }}>
                            {errorText}
                        </div>
                    )}

                    {isSingleNonFriend && !errorText && (
                        <div style={{ fontSize: '0.74rem', color: '#A1A1AA', textAlign: 'center' }}>
                            Not friends yet — your message will go to their Requests tab until accepted.
                        </div>
                    )}

                    <button
                        type="button"
                        disabled={ctaDisabled}
                        onClick={handleSubmit}
                        style={{
                            width: '100%',
                            padding: '11px 16px',
                            borderRadius: 12,
                            border: 'none',
                            background: ctaDisabled ? 'rgba(255, 255, 255, 0.07)' : '#7C3AED',
                            color: ctaDisabled ? '#71717A' : '#FFFFFF',
                            fontWeight: 700,
                            fontSize: '0.88rem',
                            cursor: ctaDisabled ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            boxShadow: ctaDisabled ? 'none' : '0 6px 20px rgba(124, 58, 237, 0.35)',
                            transition: 'background-color 150ms ease, opacity 150ms ease'
                        }}
                    >
                        {isGroupMode ? (
                            <Users size={16} />
                        ) : isSingleNonFriend ? (
                            <Send size={15} />
                        ) : (
                            <MessageSquare size={15} />
                        )}
                        <span>{ctaLabel}</span>
                    </button>
                </div>
            </div>
        </div>
    );

    if (typeof document !== 'undefined') {
        return createPortal(modalContent, document.body);
    }
    return modalContent;
}
