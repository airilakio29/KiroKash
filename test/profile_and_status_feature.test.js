import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BANNER_PRESETS,
  PROFILE_ACCENT_COLORS,
  STATUS_FILTERS,
  STATUS_FONT_STYLES,
  STATUS_QUICK_REACTIONS,
  MAX_MOOD_NOTE_LENGTH
} from '../src/utils/profileCustomization.js';
import {
  STATUS_LIFETIME_MS,
  resetStatusesStateForTesting,
  createStatus,
  getActiveStatusesForViewer,
  getUserStatusRingState,
  markStatusViewed,
  deleteStatus,
  searchITunesSongs
} from '../src/services/statusService.js';
import {
  ensurePublicProfileForUser,
  sendFriendRequest,
  acceptFriendRequest
} from '../src/services/socialService.js';

const root = process.cwd();

test('1. Profile banner presets, accent colors, photo filters, font styles, and reactions are complete', () => {
  assert.equal(BANNER_PRESETS.length, 6);
  assert.equal(PROFILE_ACCENT_COLORS.length, 5);
  assert.equal(STATUS_FILTERS.length, 7);
  assert.equal(STATUS_FONT_STYLES.length, 4);
  assert.deepEqual(STATUS_QUICK_REACTIONS, ['🔥', '😂', '💜', '😮', '👏']);
  assert.equal(MAX_MOOD_NOTE_LENGTH, 60);
});

test('2. 24-hour Status lifecycle: creation, privacy (friends vs everyone), active ring -> viewed ring, and expiry', async () => {
  resetStatusesStateForTesting();

  const owner = ensurePublicProfileForUser({ id: 'u_st_owner', name: 'Airil', username: 'airil_st' });
  const friend = ensurePublicProfileForUser({ id: 'u_st_friend', name: 'Zoki', username: 'zoki_st' });
  const stranger = ensurePublicProfileForUser({ id: 'u_st_stranger', name: 'Nabil', username: 'nabil_st' });

  // Connect owner and friend
  const req = await sendFriendRequest(owner.id, friend.id);
  await acceptFriendRequest(friend.id, req.id);

  // Create a Friends-Only text status with a song
  const st = await createStatus({
    uid: owner.id,
    authorProfile: owner,
    type: 'text',
    textContent: 'Grinding FYP at UTP Library ☕',
    fontStyle: 'mono',
    caption: 'Late night hustle',
    song: {
      title: 'Lowkey',
      artist: 'NIKI',
      coverUrl: 'https://is1-ssl.mzstatic.com/cover.jpg',
      previewUrl: 'https://audio-ssl.itunes.apple.com/preview.m4a'
    },
    privacy: 'friends'
  });

  assert.equal(st.type, 'text');
  assert.equal(st.privacy, 'friends');
  assert.equal(st.expiresAtMs - st.createdAtMs, STATUS_LIFETIME_MS);
  assert.equal(st.song.title, 'Lowkey');

  // Friend sees it with unviewed violet ring; stranger does NOT see Friends-Only status
  const friendRingBefore = getUserStatusRingState(owner.id, friend.id);
  assert.equal(friendRingBefore.hasActive, true);
  assert.equal(friendRingBefore.hasUnviewed, true);

  const strangerVisible = getActiveStatusesForViewer(stranger.id);
  assert.equal(strangerVisible.length, 0);

  // Mark viewed by friend -> transitions ring from unviewed to viewed, records viewer
  const afterView = markStatusViewed(st.id, friend);
  assert.equal(afterView.viewers.length, 1);
  assert.equal(afterView.viewers[0].uid, friend.id);

  const friendRingAfter = getUserStatusRingState(owner.id, friend.id);
  assert.equal(friendRingAfter.hasActive, true);
  assert.equal(friendRingAfter.hasUnviewed, false);

  // Owner viewing own status does NOT inflate viewer count
  const afterOwnerView = markStatusViewed(st.id, owner);
  assert.equal(afterOwnerView.viewers.length, 1);

  // Simulated 25 hours later -> expired statuses disappear automatically
  const after25h = getActiveStatusesForViewer(friend.id, st.createdAtMs + STATUS_LIFETIME_MS + 3600_000);
  assert.equal(after25h.length, 0);

  // Owner can delete status
  await deleteStatus(st.id, owner.id);
  assert.equal(getActiveStatusesForViewer(friend.id).length, 0);
});

test('3. iTunes Search API song picker normalizes tracks with 30s audio preview URLs', async () => {
  const mockFetch = async (url) => {
    assert.ok(url.includes('https://itunes.apple.com/search?term=NIKI'));
    return {
      ok: true,
      json: async () => ({
        results: [
          {
            trackId: 12345,
            trackName: 'Every Summertime',
            artistName: 'NIKI',
            collectionName: 'Shang-Chi',
            artworkUrl100: 'https://is1-ssl.mzstatic.com/art.jpg',
            previewUrl: 'https://audio-ssl.itunes.apple.com/every.m4a',
            trackTimeMillis: 215000
          },
          {
            trackId: 99999,
            trackName: 'No Preview Track',
            artistName: 'Test'
          }
        ]
      })
    };
  };

  const results = await searchITunesSongs('NIKI', mockFetch);
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'Every Summertime');
  assert.equal(results[0].artist, 'NIKI');
  assert.ok(results[0].previewUrl.startsWith('https://'));
});

test('4. UI components, Firestore rules, and Storage rules wire banners, flair, composer, viewer, and active rings', () => {
  const profileModal = fs.readFileSync(path.join(root, 'src/components/ProfileModal.jsx'), 'utf8');
  const publicModal = fs.readFileSync(path.join(root, 'src/components/social/PublicProfileModal.jsx'), 'utf8');
  const composer = fs.readFileSync(path.join(root, 'src/components/social/StatusComposerModal.jsx'), 'utf8');
  const viewer = fs.readFileSync(path.join(root, 'src/components/social/StatusViewerModal.jsx'), 'utf8');
  const firestoreRules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.join(root, 'storage.rules'), 'utf8');

  assert.ok(profileModal.includes('BANNER_PRESETS') && profileModal.includes('PROFILE_ACCENT_COLORS') && profileModal.includes('moodNote'));
  assert.ok(publicModal.includes('public-profile-cover-banner') && publicModal.includes('-mt-12') && publicModal.includes('Add Status'));
  assert.ok(composer.includes('STATUS_FILTERS') && composer.includes('searchITunesSongs') && composer.includes('Friends Only'));
  assert.ok(viewer.includes('Reply to status...') && viewer.includes('Viewed by') && viewer.includes('STATUS_QUICK_REACTIONS'));
  assert.ok(firestoreRules.includes('match /statuses/{statusId}') && firestoreRules.includes("'bannerUrl'") && firestoreRules.includes("'moodNote'"));
  assert.ok(storageRules.includes('match /users/{userId}/banners/{fileName}') && storageRules.includes('match /statuses/{userId}/{fileName}'));
});
