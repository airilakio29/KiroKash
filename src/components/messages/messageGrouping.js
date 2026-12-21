const GROUP_WINDOW_MS = 5 * 60 * 1000; // 5 minutes between consecutive bubbles in one group

export function getMessageDateKey(iso) {
    if (!iso) return 'unknown';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return 'unknown';
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    } catch {
        return 'unknown';
    }
}

export function formatDateSeparatorLabel(iso, nowDate = new Date()) {
    if (!iso) return 'Today';
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return 'Today';
        const todayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
        const msgStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        const diffDays = Math.round((todayStart.getTime() - msgStart.getTime()) / 86400000);
        if (diffDays === 0) return 'Today';
        if (diffDays === 1) return 'Yesterday';
        const opts =
            d.getFullYear() === nowDate.getFullYear()
                ? { weekday: 'short', month: 'short', day: 'numeric' }
                : { month: 'short', day: 'numeric', year: 'numeric' };
        return d.toLocaleDateString([], opts);
    } catch {
        return 'Today';
    }
}

/**
 * Transforms a chronological list of messages into timeline entries with
 * date separator pills ("Today", "Yesterday", formatted dates) and per-bubble
 * sender grouping flags so consecutive bubbles cluster tightly with a tail only
 * on the final bubble of each group.
 */
export function buildGroupedMessageItems(messages = [], nowDate = new Date()) {
    if (!Array.isArray(messages) || messages.length === 0) return [];
    const items = [];
    let lastDateKey = null;

    for (let i = 0; i < messages.length; i += 1) {
        const msg = messages[i];
        const prev = i > 0 ? messages[i - 1] : null;
        const next = i < messages.length - 1 ? messages[i + 1] : null;

        const dateKey = getMessageDateKey(msg.createdAt);
        if (dateKey !== lastDateKey) {
            items.push({
                kind: 'date',
                id: `date_${dateKey}_${i}`,
                dateKey,
                label: formatDateSeparatorLabel(msg.createdAt, nowDate)
            });
            lastDateKey = dateKey;
        }

        const msgTime = msg.createdAt ? new Date(msg.createdAt).getTime() : NaN;
        const prevTime = prev?.createdAt ? new Date(prev.createdAt).getTime() : NaN;
        const nextTime = next?.createdAt ? new Date(next.createdAt).getTime() : NaN;

        const sameAsPrev =
            Boolean(prev) &&
            prev.senderId === msg.senderId &&
            getMessageDateKey(prev.createdAt) === dateKey &&
            (!Number.isFinite(msgTime) || !Number.isFinite(prevTime) || Math.abs(msgTime - prevTime) <= GROUP_WINDOW_MS);

        const sameAsNext =
            Boolean(next) &&
            next.senderId === msg.senderId &&
            getMessageDateKey(next.createdAt) === dateKey &&
            (!Number.isFinite(msgTime) || !Number.isFinite(nextTime) || Math.abs(nextTime - msgTime) <= GROUP_WINDOW_MS);

        items.push({
            kind: 'message',
            id: msg.id,
            msg,
            isFirstInGroup: !sameAsPrev,
            isLastInGroup: !sameAsNext,
            isSingleInGroup: !sameAsPrev && !sameAsNext
        });
    }

    return items;
}
