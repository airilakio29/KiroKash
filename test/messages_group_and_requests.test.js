import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
    ensurePublicProfileForUser
} from '../src/services/socialService.js';
import {
    resetMessengerStateForTesting,
    startDirectConversationOrRequest,
    createGroupChatConversation,
    acceptMessageRequest,
    deleteMessageRequest,
    getUserConversations,
    getIncomingMessageRequestCount,
    sendMessage
} from '../src/services/messengerService.js';
import { MESSAGE_TYPES } from '../src/config/appConstants.js';

const root = process.cwd();

function seedStudent(id, handle, displayName, university = 'Universiti Teknologi PETRONAS (UTP)') {
    return ensurePublicProfileForUser({
        id,
        name: displayName,
        username: handle,
        university
    });
}

test('1. Group Chat creation creates Firestore-compatible group doc and allows real-time messaging', () => {
    resetMessengerStateForTesting();

    const alice = seedStudent('u_grp_alice', 'grp_alice_utp', 'Alice Tan');
    const bob = seedStudent('u_grp_bob', 'grp_bob_utp', 'Bob Lim');
    const charlie = seedStudent('u_grp_charlie', 'grp_charlie_utp', 'Charlie Ong');

    // Requires at least 2 other members
    assert.throws(
        () => createGroupChatConversation({ creatorId: alice.id, memberIds: [bob.id], name: 'Too Small' }),
        /at least 2 other users/i
    );

    const group = createGroupChatConversation({
        creatorId: alice.id,
        memberIds: [bob.id, charlie.id],
        name: 'UTP Housemates',
        icon: '🏠'
    });

    assert.equal(group.type, 'group');
    assert.equal(group.name, 'UTP Housemates');
    assert.equal(group.title, 'UTP Housemates');
    assert.equal(group.icon, '🏠');
    assert.deepEqual(group.members.sort(), [alice.id, bob.id, charlie.id].sort());
    assert.deepEqual(group.participants.sort(), [alice.id, bob.id, charlie.id].sort());
    assert.deepEqual(group.admins, [alice.id]);
    assert.deepEqual(group.adminIds, [alice.id]);
    assert.ok(group.createdAt);

    // Members can immediately send messages in the group
    const msg = sendMessage({
        conversationId: group.id,
        senderId: alice.id,
        authenticatedUid: alice.id,
        type: MESSAGE_TYPES.TEXT,
        text: 'Welcome to UTP Housemates!'
    });
    assert.equal(msg.text, 'Welcome to UTP Housemates!');

    const bobConvs = getUserConversations(bob.id);
    assert.equal(bobConvs.length, 1);
    assert.equal(bobConvs[0].friendProfile.displayName, 'UTP Housemates');
    assert.equal(bobConvs[0].friendProfile.groupIcon, '🏠');
    assert.equal(bobConvs[0].isIncomingRequest, false);
});

test('2. Message Requests: non-friend DMs route to Requests, enforce anti-spam, and unlock upon Accept', () => {
    resetMessengerStateForTesting();

    const sender = seedStudent('u_req_sender', 'req_sender_my', 'Aiman');
    const receiver = seedStudent('u_req_receiver', 'req_receiver_my', 'Zara');

    // Non-friends can start a message request
    const reqConv = startDirectConversationOrRequest(sender.id, receiver.id);
    assert.equal(reqConv.status, 'pending_request');
    assert.equal(reqConv.requestedBy, sender.id);
    assert.equal(reqConv.recipientId, receiver.id);

    // Sender can send text message while pending
    const firstMsg = sendMessage({
        conversationId: reqConv.id,
        senderId: sender.id,
        authenticatedUid: sender.id,
        type: MESSAGE_TYPES.TEXT,
        text: 'Hey Zara, are we in the same CS lab?'
    });
    assert.equal(firstMsg.type, MESSAGE_TYPES.TEXT);

    // Anti-spam guard: location sharing blocked while pending_request
    assert.throws(
        () =>
            sendMessage({
                conversationId: reqConv.id,
                senderId: sender.id,
                authenticatedUid: sender.id,
                type: MESSAGE_TYPES.LOCATION,
                location: { lat: 4.38, lng: 100.97, label: 'UTP', consentGranted: true }
            }),
        /Only text messages are allowed until your message request is accepted/i
    );

    // Recipient sees it ONLY as incoming request, NOT in main Messages
    const receiverConvs = getUserConversations(receiver.id);
    assert.equal(receiverConvs.length, 1);
    assert.equal(receiverConvs[0].isIncomingRequest, true);
    assert.equal(receiverConvs[0].canUseRichFeatures, false);
    assert.equal(getIncomingMessageRequestCount(receiver.id), 1);

    // Recipient cannot reply before accepting
    assert.throws(
        () =>
            sendMessage({
                conversationId: reqConv.id,
                senderId: receiver.id,
                authenticatedUid: receiver.id,
                type: MESSAGE_TYPES.TEXT,
                text: 'Replying without accepting'
            }),
        /Accept this message request before replying/i
    );

    // Sender cannot accept their own outgoing request
    assert.throws(
        () => acceptMessageRequest(reqConv.id, sender.id),
        /Only the recipient can accept/i
    );

    // Recipient accepts request -> moves to active Messages and unlocks full composer + location
    const accepted = acceptMessageRequest(reqConv.id, receiver.id);
    assert.equal(accepted.status, 'active');
    assert.ok(accepted.acceptedAt);
    assert.equal(getIncomingMessageRequestCount(receiver.id), 0);

    const receiverAfter = getUserConversations(receiver.id)[0];
    assert.equal(receiverAfter.isIncomingRequest, false);
    assert.equal(receiverAfter.canSendMessage, true);
    assert.equal(receiverAfter.canUseRichFeatures, true);

    const reply = sendMessage({
        conversationId: reqConv.id,
        senderId: receiver.id,
        authenticatedUid: receiver.id,
        type: MESSAGE_TYPES.TEXT,
        text: 'Yes! See you at Block 2.'
    });
    assert.equal(reply.text, 'Yes! See you at Block 2.');
});

test('3. Deleting a Message Request hides it from the recipient cleanly', () => {
    resetMessengerStateForTesting();

    const sender = seedStudent('u_del_s2', 'del_s2_my', 'Farhan');
    const receiver = seedStudent('u_del_r2', 'del_r2_my', 'Nadia');

    const reqConv = startDirectConversationOrRequest(sender.id, receiver.id);
    sendMessage({
        conversationId: reqConv.id,
        senderId: sender.id,
        authenticatedUid: sender.id,
        type: MESSAGE_TYPES.TEXT,
        text: 'Hi!'
    });

    assert.equal(getIncomingMessageRequestCount(receiver.id), 1);
    const deleted = deleteMessageRequest(reqConv.id, receiver.id);
    assert.equal(deleted.status, 'declined');
    assert.ok(deleted.hiddenFor.includes(receiver.id));
    assert.equal(getIncomingMessageRequestCount(receiver.id), 0);
    assert.equal(getUserConversations(receiver.id).length, 0);
});

test('4. UI & Firestore rules verify NewChatModal, IG Messages/Requests header, Accept/Delete/Block bar, and rules', () => {
    const modalCode = fs.readFileSync(path.join(root, 'src/components/messages/NewChatModal.jsx'), 'utf8');
    const viewCode = fs.readFileSync(path.join(root, 'src/views/MessagesView.jsx'), 'utf8');
    const rulesCode = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

    // NewChatModal requirements
    assert.ok(modalCode.includes('Search any user by @username or name...'));
    assert.ok(modalCode.includes('Not friends'));
    assert.ok(modalCode.includes('New Group'));
    assert.ok(modalCode.includes('Create Group'));
    assert.ok(modalCode.includes('Send Request'));
    assert.ok(modalCode.includes('GROUP_ICON_OPTIONS'));

    // MessagesView IG Requests + Accept/Delete/Block + anti-spam + no premature read receipts
    assert.ok(viewCode.includes('<NewChatModal'));
    assert.ok(viewCode.includes('Message Requests'));
    assert.ok(viewCode.includes('Requests'));
    assert.ok(viewCode.includes("They won&apos;t know you&apos;ve seen it until you accept."));
    assert.ok(viewCode.includes('handleAcceptMessageRequest'));
    assert.ok(viewCode.includes('handleDeleteMessageRequest'));
    assert.ok(viewCode.includes('handleBlockMessageRequest'));
    assert.ok(viewCode.includes('if (!isIncomingReq)'));
    assert.ok(viewCode.includes('Waiting for @'));

    // Firestore rules allow pending_request create/accept/decline and text-only messages on pending_request
    assert.ok(rulesCode.includes("request.resource.data.status == 'pending_request'"));
    assert.ok(rulesCode.includes("resource.data.status == 'pending_request'"));
    assert.ok(rulesCode.includes("request.resource.data.type == 'text'"));
});
