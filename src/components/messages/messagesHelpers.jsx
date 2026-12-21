import React from 'react';
import UserAvatar from '../UserAvatar';
import { getAvatarSvg } from '../Avatars';

export const CAMPUS_QUICK_LOCATIONS = [
    { label: 'UM Central Library (Perpustakaan Utama)', lat: 3.1209, lng: 101.6538 },
    { label: 'Kolej Kediaman Cafeteria Hub', lat: 3.1245, lng: 101.6512 },
    { label: 'Student Union Study Lounge', lat: 3.1198, lng: 101.6564 }
];

export function renderAvatar(profile, size = 44, showOnlineDot = false, isOnline = false, statusRing = null) {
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
                        background: 'color-mix(in srgb, var(--primary) 22%, var(--bg-card-subtle))',
                        border: '1.5px solid color-mix(in srgb, var(--primary) 45%, transparent)',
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

export function formatMessageTime(iso) {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

export function formatConversationTimestamp(iso) {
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

export function formatLastSeen(iso) {
    if (!iso) return 'Offline';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return 'Offline';
        return `Last seen ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
        return 'Offline';
    }
}

export {
    getMessageDateKey,
    formatDateSeparatorLabel,
    buildGroupedMessageItems
} from './messageGrouping';
