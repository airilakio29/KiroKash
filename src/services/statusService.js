/**
 * KampusKash 24-Hour Status Service (WhatsApp / IG Style)
 * Manages status creation, Firebase Storage uploads (banners & status photos),
 * Firestore `statuses` collection with `expiresAt > Timestamp.now()` filtering,
 * viewer tracking, and real 30s iTunes Search API song previews.
 */

import {
  db,
  storage,
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  Timestamp,
  arrayUnion,
  storageRef,
  uploadBytes,
  getDownloadURL
} from '../firebase.js';
import { areFriends, isBlockedBetween } from './socialService.js';
import { sanitizeText } from '../utils/safetyUtils.js';
import {
  compressImageToJpeg,
  resolveStatusFilterCss
} from '../utils/profileCustomization.js';

export const STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000; // 24 hours
const STATUSES_STORAGE_KEY = 'kk_active_statuses_v1';

let memoryStatuses = null;
const statusSubscribers = new Set();

function readStatusesStore() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STATUSES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
  }
  if (Array.isArray(memoryStatuses)) {
    return JSON.parse(JSON.stringify(memoryStatuses));
  }
  return [];
}

function writeStatusesStore(list) {
  memoryStatuses = JSON.parse(JSON.stringify(list));
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STATUSES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore quota errors
    }
  }
}

export function resetStatusesStateForTesting() {
  memoryStatuses = [];
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(STATUSES_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  statusSubscribers.clear();
}

export function toEpochMs(val) {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val === 'object' && typeof val.seconds === 'number') return val.seconds * 1000;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function normaliseStatusDoc(raw, idFallback = '') {
  if (!raw || typeof raw !== 'object') return null;
  const createdMs = toEpochMs(raw.createdAt) || Date.now();
  const expiresMs = toEpochMs(raw.expiresAt) || createdMs + STATUS_LIFETIME_MS;
  const viewers = Array.isArray(raw.viewers) ? raw.viewers : [];
  const viewerIds = Array.isArray(raw.viewerIds)
    ? raw.viewerIds
    : viewers.map((v) => (typeof v === 'string' ? v : v?.uid)).filter(Boolean);

  return {
    id: raw.id || idFallback,
    uid: String(raw.uid || ''),
    authorName: raw.authorName || 'Student',
    authorHandle: raw.authorHandle || 'student',
    authorAvatar: raw.authorAvatar || 'preset-scholar',
    type: raw.type === 'image' ? 'image' : 'text',
    mediaUrl: raw.mediaUrl || null,
    fitMode: raw.fitMode === 'contain' ? 'contain' : 'cover',
    textContent: raw.textContent || '',
    bgGradient: raw.bgGradient || 'linear-gradient(160deg, #1E1136 0%, #09090B 55%, #2E1065 100%)',
    fontStyle: raw.fontStyle || 'sans',
    filter: raw.filter || 'original',
    caption: raw.caption || '',
    textOverlay: raw.textOverlay || null,
    stickers: Array.isArray(raw.stickers) ? raw.stickers : [],
    song: raw.song && raw.song.title ? {
      title: sanitizeText(raw.song.title, 100),
      artist: sanitizeText(raw.song.artist || '', 80),
      coverUrl: String(raw.song.coverUrl || ''),
      previewUrl: String(raw.song.previewUrl || '')
    } : null,
    privacy: raw.privacy === 'everyone' ? 'everyone' : 'friends',
    viewers,
    viewerIds: Array.from(new Set(viewerIds.map(String))),
    createdAt: new Date(createdMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    createdAtMs: createdMs,
    expiresAtMs: expiresMs
  };
}

function notifyAllSubscribers() {
  for (const entry of statusSubscribers) {
    try {
      entry.deliver();
    } catch {
      // ignore callback error
    }
  }
}

/**
 * Upload compressed profile banner image to Firebase Storage (falls back to compressed data URL offline).
 */
export async function uploadProfileBannerImage(uid, file) {
  if (!uid) throw new Error('Sign in required to upload a profile banner.');
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).');
  }

  const compressed = await compressImageToJpeg(file, {
    maxWidth: 1200,
    maxHeight: 480,
    quality: 0.82
  });

  if (storage && compressed.blob) {
    try {
      const path = `users/${uid}/banners/banner_${Date.now()}.jpg`;
      const ref = storageRef(storage, path);
      await uploadBytes(ref, compressed.blob, {
        contentType: 'image/jpeg',
        customMetadata: { uid }
      });
      return await getDownloadURL(ref);
    } catch {
      // Fallback to compressed dataUrl if Storage network/rules unavailable
    }
  }

  return compressed.dataUrl;
}

/**
 * Upload compressed status photo to Firebase Storage (optionally baking filter via canvas).
 */
export async function uploadStatusPhoto(uid, file, filterId = 'original') {
  if (!uid) throw new Error('Sign in required to upload a status photo.');
  if (!file || !String(file.type || '').startsWith('image/')) {
    throw new Error('Please choose a valid photo for your status.');
  }

  const filterCss = resolveStatusFilterCss(filterId);
  const compressed = await compressImageToJpeg(file, {
    maxWidth: 1080,
    maxHeight: 1920,
    quality: 0.84,
    filterCss
  });

  if (storage && compressed.blob) {
    try {
      const path = `statuses/${uid}/status_${Date.now()}.jpg`;
      const ref = storageRef(storage, path);
      await uploadBytes(ref, compressed.blob, {
        contentType: 'image/jpeg',
        customMetadata: { uid, filter: filterId }
      });
      return await getDownloadURL(ref);
    } catch {
      // Fallback to compressed dataUrl
    }
  }

  return compressed.dataUrl;
}

/**
 * Filters unexpired statuses visible to `viewerUid` (respecting `friends` vs `everyone` privacy & blocks).
 */
export function getActiveStatusesForViewer(viewerUid, nowMs = Date.now()) {
  const all = readStatusesStore()
    .map((item) => normaliseStatusDoc(item, item?.id))
    .filter(Boolean)
    .filter((s) => s.expiresAtMs > nowMs);

  // Prune expired statuses from local cache opportunistically
  const visible = all.filter((s) => {
    if (!viewerUid) return s.privacy === 'everyone';
    if (String(s.uid) === String(viewerUid)) return true;
    if (isBlockedBetween(viewerUid, s.uid)) return false;
    if (s.privacy === 'everyone') return true;
    return areFriends(viewerUid, s.uid);
  });

  visible.sort((a, b) => a.createdAtMs - b.createdAtMs);
  return visible;
}

/**
 * Returns status ring metadata for a target user relative to `viewerUid`:
 * - hasActive: user has >=1 unexpired visible status
 * - hasUnviewed: user has >=1 status not yet viewed by viewerUid
 * - statuses: array of active statuses ordered oldest -> newest
 */
export function getUserStatusRingState(targetUid, viewerUid, preloadedStatuses = null) {
  if (!targetUid) return { hasActive: false, hasUnviewed: false, statuses: [] };
  const source = Array.isArray(preloadedStatuses)
    ? preloadedStatuses
    : getActiveStatusesForViewer(viewerUid);

  const nowMs = Date.now();
  const mine = source.filter(
    (s) => String(s.uid) === String(targetUid) && s.expiresAtMs > nowMs
  );
  if (mine.length === 0) {
    return { hasActive: false, hasUnviewed: false, statuses: [] };
  }

  const isOwn = Boolean(viewerUid && String(targetUid) === String(viewerUid));
  const hasUnviewed = isOwn
    ? true
    : mine.some((s) => !Array.isArray(s.viewerIds) || !s.viewerIds.includes(String(viewerUid)));

  return {
    hasActive: true,
    hasUnviewed,
    statuses: mine
  };
}

/**
 * Create a new 24-hour status and persist to Firestore `statuses` collection + local cache.
 */
export async function createStatus({
  uid,
  authorProfile = {},
  type = 'text',
  mediaUrl = null,
  fitMode = 'cover',
  textContent = '',
  bgGradient = 'linear-gradient(160deg, #1E1136 0%, #09090B 55%, #2E1065 100%)',
  fontStyle = 'sans',
  filter = 'original',
  caption = '',
  textOverlay = null,
  stickers = [],
  song = null,
  privacy = 'friends'
} = {}) {
  if (!uid) throw new Error('Authentication required to post a status.');
  const safeType = type === 'image' ? 'image' : 'text';
  const cleanText = sanitizeText(textContent || '', 400);
  const cleanCaption = sanitizeText(caption || '', 220);

  if (safeType === 'text' && !cleanText) {
    throw new Error('Please write something for your text status.');
  }
  if (safeType === 'image' && !mediaUrl) {
    throw new Error('Please select or capture a photo for your status.');
  }

  const nowMs = Date.now();
  const expiresMs = nowMs + STATUS_LIFETIME_MS;
  const statusId = `st_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

  const cleanStickers = Array.isArray(stickers)
    ? stickers.slice(0, 8).map((st, idx) => ({
        id: String(st?.id || `stk_${idx}`),
        text: sanitizeText(String(st?.text || st || ''), 40),
        x: Number.isFinite(Number(st?.x)) ? Number(st.x) : 50,
        y: Number.isFinite(Number(st?.y)) ? Number(st.y) : 25 + idx * 10
      })).filter((s) => s.text)
    : [];

  const cleanOverlay = textOverlay && typeof textOverlay === 'object' && sanitizeText(textOverlay.text || '', 120)
    ? {
        text: sanitizeText(textOverlay.text, 120),
        x: Number.isFinite(Number(textOverlay.x)) ? Number(textOverlay.x) : 50,
        y: Number.isFinite(Number(textOverlay.y)) ? Number(textOverlay.y) : 50,
        color: String(textOverlay.color || '#FFFFFF').slice(0, 20)
      }
    : null;

  const cleanSong = song && song.title
    ? {
        title: sanitizeText(song.title, 100),
        artist: sanitizeText(song.artist || '', 80),
        coverUrl: String(song.coverUrl || '').slice(0, 500),
        previewUrl: String(song.previewUrl || '').slice(0, 500)
      }
    : null;

  const record = normaliseStatusDoc({
    id: statusId,
    uid: String(uid),
    authorName: sanitizeText(authorProfile.displayName || authorProfile.username || 'Student', 50),
    authorHandle: sanitizeText(authorProfile.handle || 'student', 30),
    authorAvatar: authorProfile.avatarId || authorProfile.avatar || 'preset-scholar',
    type: safeType,
    mediaUrl: safeType === 'image' ? String(mediaUrl) : null,
    fitMode: fitMode === 'contain' ? 'contain' : 'cover',
    textContent: cleanText,
    bgGradient: String(bgGradient || '').slice(0, 240),
    fontStyle: String(fontStyle || 'sans').slice(0, 30),
    filter: String(filter || 'original').slice(0, 40),
    caption: cleanCaption,
    textOverlay: cleanOverlay,
    stickers: cleanStickers,
    song: cleanSong,
    privacy: privacy === 'everyone' ? 'everyone' : 'friends',
    viewers: [],
    viewerIds: [],
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString()
  }, statusId);

  const list = readStatusesStore().filter((item) => toEpochMs(item?.expiresAt) > nowMs);
  list.push(record);
  writeStatusesStore(list);

  if (db && typeof Timestamp?.fromMillis === 'function') {
    const firestorePayload = {
      ...record,
      createdAt: Timestamp.fromMillis(nowMs),
      expiresAt: Timestamp.fromMillis(expiresMs)
    };
    setDoc(doc(db, 'statuses', statusId), firestorePayload).catch(() => {});
  }

  notifyAllSubscribers();
  return record;
}

/**
 * Mark a status as viewed by `viewerProfile`. Owner views are ignored so view count stays honest.
 */
export function markStatusViewed(statusId, viewerProfile) {
  const viewerUid = String(viewerProfile?.id || viewerProfile?.uid || '');
  if (!statusId || !viewerUid) return null;

  const list = readStatusesStore();
  const idx = list.findIndex((s) => s.id === statusId);
  if (idx === -1) return null;

  const current = normaliseStatusDoc(list[idx], statusId);
  if (!current || String(current.uid) === viewerUid) return current;
  if (current.viewerIds.includes(viewerUid)) return current;

  const viewerEntry = {
    uid: viewerUid,
    displayName: sanitizeText(viewerProfile.displayName || viewerProfile.username || 'Student', 50),
    handle: sanitizeText(viewerProfile.handle || 'student', 30),
    avatarId: viewerProfile.avatarId || viewerProfile.avatar || 'preset-scholar',
    viewedAt: new Date().toISOString()
  };

  const updated = {
    ...current,
    viewers: [...current.viewers, viewerEntry],
    viewerIds: [...current.viewerIds, viewerUid]
  };
  list[idx] = updated;
  writeStatusesStore(list);

  if (db && typeof arrayUnion === 'function') {
    updateDoc(doc(db, 'statuses', statusId), {
      viewers: arrayUnion(viewerEntry),
      viewerIds: arrayUnion(viewerUid),
      updatedAt: new Date().toISOString()
    }).catch(() => {});
  }

  notifyAllSubscribers();
  return updated;
}

/**
 * Delete a status owned by `actorUid`.
 */
export async function deleteStatus(statusId, actorUid) {
  if (!statusId || !actorUid) return false;
  const list = readStatusesStore();
  const target = list.find((s) => s.id === statusId);
  if (target && String(target.uid) !== String(actorUid)) {
    throw new Error('You can only delete your own status.');
  }

  const next = list.filter((s) => s.id !== statusId);
  writeStatusesStore(next);

  if (db) {
    deleteDoc(doc(db, 'statuses', statusId)).catch(() => {});
  }

  notifyAllSubscribers();
  return true;
}

/**
 * Real-time subscription to unexpired statuses (`expiresAt > Timestamp.now()`).
 */
export function subscribeToActiveStatuses(viewerUid, callback) {
  if (typeof callback !== 'function') return () => {};

  const deliver = () => {
    callback(getActiveStatusesForViewer(viewerUid));
  };

  const entry = { viewerUid, deliver };
  statusSubscribers.add(entry);

  let unsubFirestore = null;
  if (db && typeof Timestamp?.now === 'function') {
    try {
      const q = query(
        collection(db, 'statuses'),
        where('expiresAt', '>', Timestamp.now()),
        orderBy('expiresAt', 'asc')
      );
      unsubFirestore = onSnapshot(
        q,
        (snapshot) => {
          const nowMs = Date.now();
          const localMap = new Map(
            readStatusesStore()
              .map((item) => normaliseStatusDoc(item, item?.id))
              .filter((s) => s && s.expiresAtMs > nowMs)
              .map((s) => [s.id, s])
          );

          snapshot.docChanges().forEach((change) => {
            if (change.type === 'removed') {
              localMap.delete(change.doc.id);
              return;
            }
            const parsed = normaliseStatusDoc(change.doc.data(), change.doc.id);
            if (parsed && parsed.expiresAtMs > nowMs) {
              localMap.set(parsed.id, parsed);
            }
          });

          writeStatusesStore(Array.from(localMap.values()));
          notifyAllSubscribers();
        },
        () => {}
      );
    } catch {
      // fallback to local cache when offline
    }
  }

  deliver();

  return () => {
    statusSubscribers.delete(entry);
    if (typeof unsubFirestore === 'function') unsubFirestore();
  };
}

/**
 * Free iTunes Search API song picker (real 30s audio previews, zero API key required).
 */
export async function searchITunesSongs(term, fetchImpl = typeof fetch === 'function' ? fetch : null) {
  const cleanTerm = sanitizeText(String(term || ''), 80);
  if (!cleanTerm || !fetchImpl) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTerm)}&media=music&entity=song&limit=10`;
  const res = await fetchImpl(url);
  if (!res.ok) {
    throw new Error('Unable to search songs right now. Please try again.');
  }
  const data = await res.json();
  const items = Array.isArray(data?.results) ? data.results : [];
  return items
    .filter((item) => item && item.previewUrl && item.trackName)
    .map((item) => ({
      id: String(item.trackId || `${item.trackName}_${item.artistName}`),
      title: sanitizeText(item.trackName || '', 100),
      artist: sanitizeText(item.artistName || 'Unknown Artist', 80),
      album: sanitizeText(item.collectionName || '', 80),
      coverUrl: String(item.artworkUrl100 || item.artworkUrl60 || '').replace('http://', 'https://'),
      previewUrl: String(item.previewUrl || '').replace('http://', 'https://'),
      durationMs: Number(item.trackTimeMillis || 30000)
    }));
}
