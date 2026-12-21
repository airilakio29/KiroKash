import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
    buildGroupedMessageItems,
    formatDateSeparatorLabel
} from '../src/components/messages/messageGrouping.js';
import { ensurePublicProfileForUser } from '../src/services/socialService.js';
import {
    resetMessengerStateForTesting,
    startDirectConversationOrRequest,
    acceptMessageRequest,
    sendMessage,
    subscribeToConversationMessages,
    getConversationMessages,
    markConversationRead
} from '../src/services/messengerService.js';
import { MESSAGE_TYPES } from '../src/config/appConstants.js';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('Part 1: Mobile Messages portal escapes transform trap, removes touchAction:none, fixes infinite loop & mobile keyboard send', () => {
    const viewCode = read('src/views/MessagesView.jsx');
    const indexCss = read('src/index.css');
    const messagesCss = read('src/styles/messages.css');
    const vvHook = read('src/hooks/useVisualViewport.js');
    const serviceCode = read('src/services/messengerService.js');

    // Portal full-screen mobile chat to document.body so ancestor transforms never offset position:fixed
    assert.ok(viewCode.includes("import { createPortal } from 'react-dom'"));
    assert.ok(viewCode.includes('createPortal(splitShellContent, document.body)'));
    assert.ok(viewCode.includes("className={isMobileLockedChat ? 'kk-mobile-chat-portal'"));

    // Clear transform/will-change on page-transition wrapper in messages-edge-mode
    assert.ok(indexCss.includes('.app-container.messages-edge-mode .page-transition-stage'));
    assert.ok(indexCss.includes('transform: none !important'));

    // VisualViewport tracks up to 859px matching MessagesView mobile breakpoint and binds to isMobileLockedChat
    assert.ok(vvHook.includes('maxWidth = MOBILE_MAX_WIDTH'));
    assert.ok(viewCode.includes('enabled: isMobileLockedChat'));
    assert.ok(viewCode.includes('maxWidth: 859'));

    // No touchAction: 'none' on composer; uses enterKeyHint="send", Enter handler, and onMouseDown blur prevention
    assert.ok(!viewCode.includes("touchAction: 'none'"));
    assert.ok(viewCode.includes('enterKeyHint="send"'));
    assert.ok(viewCode.includes('onKeyDown={handleComposerKeyDown}'));
    assert.ok(viewCode.includes('onMouseDown={(e) => e.preventDefault()}'));
    assert.ok(messagesCss.includes('min-width: 44px'));
    assert.ok(messagesCss.includes('safe-area-inset-bottom'));
    assert.ok(messagesCss.includes('height: var(--app-height, 100dvh)'));

    // Infinite useEffect loop fixed: conversations is NOT in subscribeToConversationMessages effect dependencies
    const subEffectMatch = viewCode.match(/subscribeToConversationMessages\([\s\S]*?\}, \[([^\]]+)\]\);/);
    assert.ok(subEffectMatch, 'subscribeToConversationMessages effect should exist');
    assert.ok(
        !subEffectMatch[1].includes('conversations'),
        `subscribeToConversationMessages effect deps must not include conversations (found: ${subEffectMatch[1]})`
    );

    // Firestore write sequence ensures parent conversation exists before writing message subcollection
    const parentWriteIdx = serviceCode.indexOf('updateDoc(convRef, convMetaPatch)');
    const msgWriteIdx = serviceCode.indexOf('.then(() => setDoc(msgRef, message))');
    assert.ok(parentWriteIdx > 0 && msgWriteIdx > parentWriteIdx, 'Parent conversation write must precede message write');
});

test('Part 1: Message sent by User A is delivered to User B and updates read receipt', () => {
    resetMessengerStateForTesting();

    const sender = ensurePublicProfileForUser({
        id: 'u_mob_sender',
        name: 'Aina Rahman',
        username: 'aina_mob',
        university: 'UM'
    });
    const recipient = ensurePublicProfileForUser({
        id: 'u_mob_recipient',
        name: 'Airil Hakim',
        username: 'airil_mob',
        university: 'UM'
    });

    const conv = startDirectConversationOrRequest(sender.id, recipient.id);
    acceptMessageRequest(conv.id, recipient.id);

    let recipientReceived = [];
    const unsub = subscribeToConversationMessages(conv.id, recipient.id, (page) => {
        recipientReceived = page.messages;
    });

    const sent = sendMessage({
        conversationId: conv.id,
        senderId: sender.id,
        authenticatedUid: sender.id,
        type: MESSAGE_TYPES.TEXT,
        text: 'Meet at cafe 7pm?'
    });

    assert.equal(sent.text, 'Meet at cafe 7pm?');
    assert.equal(recipientReceived.length, 1);
    assert.equal(recipientReceived[0].text, 'Meet at cafe 7pm?');
    assert.equal(recipientReceived[0].senderId, sender.id);

    // Recipient opens thread and marks as read -> sender sees readBy containing recipient
    markConversationRead(conv.id, recipient.id);
    const senderPage = getConversationMessages(conv.id, sender.id);
    assert.ok(senderPage.messages[0].readBy.includes(recipient.id));

    unsub();
});

test('Part 2: buildGroupedMessageItems groups consecutive messages by sender and inserts Today/Yesterday separators', () => {
    const now = new Date('2026-12-21T15:30:00');
    const msgs = [
        { id: 'm1', senderId: 'airil', text: 'Hey!', createdAt: '2026-12-20T18:00:00' },
        { id: 'm2', senderId: 'airil', text: 'Are you at the library?', createdAt: '2026-12-20T18:02:00' },
        { id: 'm3', senderId: 'me', text: 'Yup just got here', createdAt: '2026-12-21T09:10:00' },
        { id: 'm4', senderId: 'me', text: 'Level 3 quiet zone', createdAt: '2026-12-21T09:11:30' },
        { id: 'm5', senderId: 'me', text: 'Near the windows', createdAt: '2026-12-21T09:13:00' },
        { id: 'm6', senderId: 'me', text: 'Still here btw', createdAt: '2026-12-21T09:40:00' }
    ];

    const timeline = buildGroupedMessageItems(msgs, now);
    const separators = timeline.filter((i) => i.kind === 'date');
    assert.deepEqual(
        separators.map((s) => s.label),
        ['Yesterday', 'Today']
    );

    const byId = Object.fromEntries(timeline.filter((i) => i.kind === 'message').map((i) => [i.id, i]));

    // Yesterday Airil 2-message group
    assert.equal(byId.m1.isFirstInGroup, true);
    assert.equal(byId.m1.isLastInGroup, false);
    assert.equal(byId.m2.isFirstInGroup, false);
    assert.equal(byId.m2.isLastInGroup, true);

    // Today 3-message tight group (m3 -> m4 -> m5)
    assert.equal(byId.m3.isFirstInGroup, true);
    assert.equal(byId.m3.isLastInGroup, false);
    assert.equal(byId.m4.isFirstInGroup, false);
    assert.equal(byId.m4.isLastInGroup, false);
    assert.equal(byId.m5.isFirstInGroup, false);
    assert.equal(byId.m5.isLastInGroup, true);

    // >5 min gap breaks into a single standalone bubble (m6)
    assert.equal(byId.m6.isSingleInGroup, true);
    assert.equal(byId.m6.isFirstInGroup, true);
    assert.equal(byId.m6.isLastInGroup, true);

    // Older date formatting
    const olderLabel = formatDateSeparatorLabel('2025-10-05T12:00:00', now);
    assert.ok(olderLabel.includes('2025'));
});

test('Part 2: Desktop chat redesign has layered depth, 760px centered column, tails, empty state, floating pill & theme tokens', () => {
    const viewCode = read('src/views/MessagesView.jsx');
    const bubbleCode = read('src/components/messages/MessageBubbleItem.jsx');
    const listCode = read('src/components/messages/ConversationListPane.jsx');
    const css = read('src/styles/messages.css');

    // Centered ~760px column, layered gradient + subtle dot texture, animation with reduced-motion
    assert.ok(css.includes('max-width: 760px'));
    assert.ok(css.includes('radial-gradient'));
    assert.ok(css.includes('@keyframes kkMsgPopIn'));
    assert.ok(css.includes('prefers-reduced-motion: reduce'));
    assert.ok(css.includes('[data-theme="light"] .kk-chat-pane'));

    // Distinct bubbles + curved tail only on last bubble of group + ticks inside bubble
    assert.ok(bubbleCode.includes('MessageBubbleTail'));
    assert.ok(bubbleCode.includes('const showTail = isLastInGroup && !msg.deleted'));
    assert.ok(bubbleCode.includes('kk-msg-bubble--mine'));
    assert.ok(bubbleCode.includes('kk-msg-bubble--theirs'));
    assert.ok(bubbleCode.includes('kk-msg-meta'));
    assert.ok(bubbleCode.includes('CheckCheck'));

    // Friendly empty state ("Say hi to ... 👋"), floating pill composer, Image & Location buttons preserved
    assert.ok(viewCode.includes('Say hi to {partnerFirstName} 👋'));
    assert.ok(viewCode.includes('kk-chat-composer-pill'));
    assert.ok(viewCode.includes('aria-label="Share photo"'));
    assert.ok(viewCode.includes('aria-label="Share location"'));
    assert.ok(viewCode.includes('disabled={!composerText.trim()}'));

    // Theme tokens used instead of hardcoded dark hexes in chat UI
    assert.ok(!bubbleCode.includes('#7C3AED'));
    assert.ok(!bubbleCode.includes('#18181B'));
    assert.ok(!listCode.includes('#09090B'));
    assert.ok(!viewCode.includes('#7C3AED'));
    assert.ok(!viewCode.includes('#09090B'));
});
