import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  UserPlus,
  UserMinus,
  Search,
  Clock,
  Check,
  X,
  MapPin,
  GraduationCap,
  Send,
  Split,
  Ban,
  ChevronRight,
  MessageSquare,
  MoreHorizontal,
  ArrowUpDown,
  Inbox,
  Compass,
  Layers,
  Plus
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { DEMO_WALLET } from '../config/appConstants';
import { useToast } from '../context/ToastContext';
import UserAvatar from '../components/UserAvatar';
import { getAvatarSvg } from '../components/Avatars';
import ConfirmModal from '../components/ConfirmModal';
import Phase4GroupsChallengesCommunitiesPanel from '../components/connect/Phase4GroupsChallengesCommunitiesPanel';
import { getUserPresenceForViewer } from '../services/messengerService';
import '../styles/connect.css';

const PAGE_SIZE = 12;

const CAMPUS_QUICK_FILTERS = [
  { label: 'All', value: '' },
  { label: 'UTP', value: 'PETRONAS' },
  { label: 'UM', value: 'Universiti Malaya' },
  { label: 'UTM', value: 'Universiti Teknologi Malaysia' },
  { label: 'USM', value: 'Universiti Sains Malaysia' },
  { label: 'UKM', value: 'Universiti Kebangsaan Malaysia' },
  { label: 'UiTM', value: 'UiTM' },
  { label: 'Private', value: 'University' }
];

function renderProfileAvatar(profile, size = 46, showOnlineDot = false, isOnline = false, statusRing = null) {
  const avatarId = profile?.avatarId || profile?.avatar || 'cat';
  const isCustomOrPreset =
    typeof avatarId === 'string' &&
    (avatarId.startsWith('preset-') || avatarId.startsWith('data:') || avatarId.startsWith('http'));

  const core = (
    <div className="kk-connect-avatar-wrap" style={{ width: `${size}px`, height: `${size}px` }}>
      {isCustomOrPreset ? (
        <UserAvatar avatar={avatarId} name={profile?.displayName || 'Student'} size={size} />
      ) : (
        <div
          style={{
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: '50%',
            overflow: 'hidden',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-secondary)',
            border: '1.5px solid var(--border-highlight)'
          }}
        >
          {getAvatarSvg(avatarId)}
        </div>
      )}
      {showOnlineDot && (
        <span
          className={`kk-connect-online-dot ${isOnline ? 'online' : 'offline'}`}
          title={isOnline ? 'Online now' : 'Offline'}
          aria-label={isOnline ? 'Online' : 'Offline'}
        />
      )}
    </div>
  );

  if (statusRing?.hasActive) {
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

function formatRelativeTime(isoString) {
  if (!isoString) return 'Recently';
  try {
    const dt = new Date(isoString);
    if (isNaN(dt.getTime())) return 'Recently';
    const diffMs = Date.now() - dt.getTime();
    const diffMins = Math.max(0, Math.floor(diffMs / 60000));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return dt.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' });
  } catch {
    return 'Recently';
  }
}

function getShortFirstName(displayName = 'Friend') {
  const clean = String(displayName || 'Friend').trim();
  const first = clean.split(/\s+/)[0] || clean;
  return first.length > 11 ? `${first.slice(0, 10)}…` : first;
}

export default function ConnectView({ onNavigateTab }) {
  const { user } = useAuth();
  const toast = useToast();
  const {
    publicProfile,
    friendsList = [],
    incomingFriendRequests = [],
    outgoingFriendRequests = [],
    blockedUserIds = [],
    socialGraphVersion = 0,
    getFriendshipStatus,
    getMutualFriends,
    searchPublicProfiles,
    sendFriendRequest,
    acceptFriendRequest,
    rejectFriendRequest,
    cancelFriendRequest,
    removeFriend,
    block,
    setSelectedPublicProfileId,
    startSendMoneyToUser,
    openChatWithFriend,
    setActiveConversationId,
    getStatusRingForUser,
    openStatusComposer,
    openStatusViewer
  } = useSocialWallet();

  // 4 core tabs: 'discover' | 'friends' | 'requests' | 'groups'
  const [activeSection, setActiveSection] = useState('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [universityFilter, setUniversityFilter] = useState('');
  const [discoverPage, setDiscoverPage] = useState(1);

  // Friends controls (online friends pinned first by default)
  const [friendsSearch, setFriendsSearch] = useState('');
  const [friendsSortBy, setFriendsSortBy] = useState('online');
  const [friendsPage, setFriendsPage] = useState(1);
  const [openMoreMenuFriendId, setOpenMoreMenuFriendId] = useState(null);

  // Requests sub-filter ('all' | 'incoming' | 'outgoing')
  const [requestsFilter, setRequestsFilter] = useState('all');

  // Feedback & confirmation modal states
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [busyTargetId, setBusyTargetId] = useState(null);
  const [confirmDialog, setConfirmDialog] = useState(null);

  useEffect(() => {
    if (!openMoreMenuFriendId) return undefined;
    const handleDocClick = () => setOpenMoreMenuFriendId(null);
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  }, [openMoreMenuFriendId]);

  const notify = (text, type = 'success') => {
    setFeedbackBanner({ text, type });
    if (toast) {
      if (type === 'error' && toast.showError) toast.showError(text);
      else if (type === 'info' && toast.showInfo) toast.showInfo(text);
      else if (toast.showSuccess) toast.showSuccess(text);
    }
    setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  };

  const navigateToMessages = () => {
    if (onNavigateTab) {
      onNavigateTab('messages');
    } else if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/messages');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // Enrich friends list with online status & mutual friend count
  const enrichedFriends = useMemo(() => {
    const viewerUni = (publicProfile?.university || user?.university || '').toLowerCase();
    return friendsList.map((f) => {
      const presence = getUserPresenceForViewer(f.id, user?.id);
      const mutuals = getMutualFriends ? getMutualFriends(f.id) : [];
      const sameCampus = Boolean(
        viewerUni && f.university && f.university.toLowerCase() === viewerUni
      );
      return {
        ...f,
        isOnline: presence.state === 'online',
        lastSeen: presence.lastSeen,
        mutuals,
        mutualFriendsCount: mutuals.length,
        sameCampus
      };
    });
  }, [
    friendsList,
    user?.id,
    user?.university,
    publicProfile?.university,
    getMutualFriends,
    socialGraphVersion
  ]);

  const onlineFriends = useMemo(
    () => enrichedFriends.filter((f) => f.isOnline),
    [enrichedFriends]
  );

  // Filtered & sorted friends list (online pinned to top by default)
  const filteredAndSortedFriends = useMemo(() => {
    const q = friendsSearch.trim().toLowerCase().replace(/^@+/, '');
    const list = enrichedFriends.filter((f) => {
      if (!q) return true;
      return (
        (f.displayName || '').toLowerCase().includes(q) ||
        (f.handle || '').toLowerCase().includes(q) ||
        (f.university || '').toLowerCase().includes(q) ||
        (f.course || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (friendsSortBy === 'online') {
        if (Number(b.isOnline) !== Number(a.isOnline)) {
          return Number(b.isOnline) - Number(a.isOnline);
        }
      } else if (friendsSortBy === 'university') {
        if (Number(b.sameCampus) !== Number(a.sameCampus)) {
          return Number(b.sameCampus) - Number(a.sameCampus);
        }
      } else if (friendsSortBy === 'mutuals') {
        if ((b.mutualFriendsCount || 0) !== (a.mutualFriendsCount || 0)) {
          return (b.mutualFriendsCount || 0) - (a.mutualFriendsCount || 0);
        }
      } else if (friendsSortBy === 'recent') {
        const tA = new Date(a.friendsSince || a.joinedAt || 0).getTime();
        const tB = new Date(b.friendsSince || b.joinedAt || 0).getTime();
        if (tB !== tA) return tB - tA;
      }
      return (a.displayName || '').localeCompare(b.displayName || '');
    });
  }, [enrichedFriends, friendsSearch, friendsSortBy]);

  const visibleFriends = useMemo(
    () => filteredAndSortedFriends.slice(0, friendsPage * PAGE_SIZE),
    [filteredAndSortedFriends, friendsPage]
  );

  // Paginated discovery search results
  const discoveryData = useMemo(() => {
    if (!searchPublicProfiles) {
      return { results: [], totalCount: 0, hasMore: false, page: 1 };
    }
    return searchPublicProfiles(searchQuery, {
      viewerId: user?.id,
      excludeUserId: user?.id,
      blockedUserIds,
      university: universityFilter,
      page: 1,
      pageSize: discoverPage * PAGE_SIZE,
      includePagination: true
    });
  }, [
    searchPublicProfiles,
    searchQuery,
    user?.id,
    blockedUserIds,
    universityFilter,
    discoverPage,
    socialGraphVersion
  ]);

  // Unified Requests list (incoming first, then outgoing)
  const unifiedRequests = useMemo(() => {
    const incoming = incomingFriendRequests.map((req) => ({
      ...req,
      direction: 'incoming',
      profile: req.senderProfile || {
        id: req.senderId,
        displayName: req.senderName || 'Student',
        handle: req.senderHandle || 'student',
        avatarId: req.senderAvatar || 'cat',
        university: req.senderUniversity || 'Malaysia Campus'
      }
    }));

    const outgoing = outgoingFriendRequests.map((req) => ({
      ...req,
      direction: 'outgoing',
      profile: req.receiverProfile || {
        id: req.receiverId,
        displayName: req.receiverName || 'Student',
        handle: req.receiverHandle || 'student',
        avatarId: req.receiverAvatar || 'cat',
        university: req.receiverUniversity || 'Malaysia Campus'
      }
    }));

    if (requestsFilter === 'incoming') return incoming;
    if (requestsFilter === 'outgoing') return outgoing;
    return [...incoming, ...outgoing];
  }, [incomingFriendRequests, outgoingFriendRequests, requestsFilter]);

  const totalRequestsCount = incomingFriendRequests.length + outgoingFriendRequests.length;

  // Friend & Relationship Actions
  const handleSendRequest = async (targetProfile) => {
    if (!targetProfile?.id) return;
    setBusyTargetId(targetProfile.id);
    try {
      await sendFriendRequest(targetProfile.id);
      notify(`Friend request sent to ${targetProfile.displayName} (@${targetProfile.handle})!`);
    } catch (err) {
      notify(err?.message || 'Failed to send friend request.', 'error');
    } finally {
      setBusyTargetId(null);
    }
  };

  const handleAcceptRequest = async (reqOrUserId, label = 'student') => {
    setBusyTargetId(reqOrUserId);
    try {
      await acceptFriendRequest(reqOrUserId);
      notify(`Friend request accepted! You and ${label} are now connected.`);
    } catch (err) {
      notify(err?.message || 'Could not accept friend request.', 'error');
    } finally {
      setBusyTargetId(null);
    }
  };

  const handleRejectRequest = async (reqOrUserId, label = 'student') => {
    setBusyTargetId(reqOrUserId);
    try {
      await rejectFriendRequest(reqOrUserId);
      notify(`Declined friend request from ${label}.`, 'info');
    } catch (err) {
      notify(err?.message || 'Could not decline friend request.', 'error');
    } finally {
      setBusyTargetId(null);
    }
  };

  const handleCancelRequest = async (reqOrUserId, label = 'student') => {
    setBusyTargetId(reqOrUserId);
    try {
      await cancelFriendRequest(reqOrUserId);
      notify(`Cancelled friend request to ${label}.`, 'info');
    } catch (err) {
      notify(err?.message || 'Could not cancel friend request.', 'error');
    } finally {
      setBusyTargetId(null);
    }
  };

  const promptRemoveFriend = (friendProfile) => {
    setOpenMoreMenuFriendId(null);
    setConfirmDialog({ type: 'remove', targetProfile: friendProfile });
  };

  const promptBlockUser = (targetProfile) => {
    setOpenMoreMenuFriendId(null);
    setConfirmDialog({ type: 'block', targetProfile });
  };

  const handleConfirmDialogAction = async () => {
    if (!confirmDialog?.targetProfile) return;
    const { type, targetProfile } = confirmDialog;
    setConfirmDialog(null);
    setBusyTargetId(targetProfile.id);
    try {
      if (type === 'remove') {
        await removeFriend(targetProfile.id);
        notify(`Removed @${targetProfile.handle} from your friends.`, 'info');
      } else if (type === 'block') {
        await block(targetProfile.id);
        notify(`Blocked @${targetProfile.handle}. They can no longer interact with you.`, 'info');
      }
    } catch (err) {
      notify(err?.message || 'Action could not be completed.', 'error');
    } finally {
      setBusyTargetId(null);
    }
  };

  // Single clean full-width primary action button for Discover cards
  const renderDiscoverAction = (person) => {
    const rel = getFriendshipStatus
      ? getFriendshipStatus(person.id)
      : { status: 'none', canSendRequest: true };
    const isBusy = Boolean(
      busyTargetId &&
        (busyTargetId === person.id || (rel.requestId && busyTargetId === rel.requestId))
    );

    if (rel.status === 'friends') {
      return (
        <button
          type="button"
          className="kk-btn kk-btn-primary kk-btn-full"
          onClick={() => openChatWithFriend && openChatWithFriend(person.id)}
        >
          <MessageSquare size={14} />
          <span>Message</span>
        </button>
      );
    }

    if (rel.status === 'outgoing_pending') {
      return (
        <div className="kk-student-actions">
          <button
            type="button"
            className="kk-btn kk-btn-sent kk-btn-full"
            style={{ flex: 1 }}
            disabled={isBusy}
            onClick={() => handleCancelRequest(rel.requestId || person.id, `@${person.handle}`)}
            title="Click to cancel outgoing friend request"
            aria-label={`Cancel friend request sent to ${person.displayName}`}
          >
            <Clock size={14} />
            <span>{isBusy ? 'Cancelling...' : 'Request Sent'}</span>
          </button>
          <button
            type="button"
            className="kk-btn kk-btn-ghost kk-btn-icon"
            onClick={() => openChatWithFriend && openChatWithFriend(person.id)}
            title={`Send message request to @${person.handle}`}
            aria-label={`Message ${person.displayName}`}
          >
            <MessageSquare size={15} />
          </button>
        </div>
      );
    }

    if (rel.status === 'incoming_pending') {
      return (
        <div className="kk-student-actions">
          <button
            type="button"
            className="kk-btn kk-btn-accept"
            style={{ flex: 1 }}
            disabled={isBusy}
            onClick={() => handleAcceptRequest(rel.requestId || person.id, `@${person.handle}`)}
          >
            <Check size={14} />
            <span>Accept</span>
          </button>
          <button
            type="button"
            className="kk-btn kk-btn-ghost"
            style={{ flex: 1 }}
            disabled={isBusy}
            onClick={() => handleRejectRequest(rel.requestId || person.id, `@${person.handle}`)}
          >
            <X size={14} />
            <span>Decline</span>
          </button>
        </div>
      );
    }

    if (rel.status === 'blocked') {
      return (
        <span className="kk-btn kk-btn-danger-ghost kk-btn-full">
          <Ban size={13} />
          <span>Blocked</span>
        </span>
      );
    }

    return (
      <div className="kk-student-actions">
        <button
          type="button"
          className="kk-btn kk-btn-primary kk-btn-full"
          style={{ flex: 1 }}
          disabled={isBusy || !rel.canSendRequest}
          onClick={() => handleSendRequest(person)}
          title={
            !rel.canSendRequest
              ? 'User restricts incoming friend requests'
              : `Add @${person.handle} as a friend`
          }
        >
          <UserPlus size={14} />
          <span>{isBusy ? 'Sending...' : rel.canSendRequest ? 'Add Friend' : 'Restricted'}</span>
        </button>
        <button
          type="button"
          className="kk-btn kk-btn-ghost kk-btn-icon"
          onClick={() => openChatWithFriend && openChatWithFriend(person.id)}
          title={`Send message request to @${person.handle}`}
          aria-label={`Message ${person.displayName}`}
        >
          <MessageSquare size={15} />
        </button>
      </div>
    );
  };

  const renderStudentDiscoverCard = (person) => {
    const presence = getUserPresenceForViewer(person.id, user?.id);
    const isOnline = presence.state === 'online';
    const rel = getFriendshipStatus ? getFriendshipStatus(person.id) : { status: 'none' };
    const statusRing = getStatusRingForUser ? getStatusRingForUser(person.id) : null;

    return (
      <article
        key={person.id}
        className={`kk-student-card kk-student-card-flat ${
          rel.status === 'incoming_pending' ? 'incoming-highlight' : ''
        }`}
      >
        <div className="kk-student-card-body">
          <div className="kk-student-card-top">
            <button
              type="button"
              onClick={() => {
                if (statusRing?.hasActive && openStatusViewer) {
                  openStatusViewer(person.id);
                } else {
                  setSelectedPublicProfileId(person.id);
                }
              }}
              className="kk-avatar-trigger"
              aria-label={
                statusRing?.hasActive
                  ? `View ${person.displayName}'s status`
                  : `Open ${person.displayName}'s profile`
              }
            >
              {renderProfileAvatar(person, 44, isOnline, isOnline, statusRing)}
            </button>

            <div className="kk-student-card-info">
              <button
                type="button"
                className="kk-student-name-btn"
                onClick={() => setSelectedPublicProfileId(person.id)}
              >
                <span className="kk-truncate">{person.displayName}</span>
              </button>
              <span className="kk-student-handle">@{person.handle}</span>
            </div>
          </div>

          {person.university && (
            <div className="kk-campus-badge" title={person.university}>
              <MapPin size={11} className="kk-campus-badge-icon" />
              <span className="kk-truncate">{person.university}</span>
            </div>
          )}

          {person.bio && <p className="kk-student-bio">{person.bio}</p>}
        </div>

        <div className="kk-student-card-footer kk-student-card-footer-flat">
          {renderDiscoverAction(person)}
        </div>
      </article>
    );
  };

  const activeSearchValue = activeSection === 'friends' ? friendsSearch : searchQuery;

  const handleHeaderSearchChange = (value) => {
    if (activeSection === 'friends') {
      setFriendsSearch(value);
      setFriendsPage(1);
    } else {
      setSearchQuery(value);
      setDiscoverPage(1);
      if (activeSection !== 'discover') {
        setActiveSection('discover');
      }
    }
  };

  return (
    <div className="kk-connect-page connect-view-container">
      {/* 1. Compact Header Row: Search Bar + 4 Core Segmented Tabs */}
      <header className="kk-connect-topbar" data-tour="connect-header" aria-label="Connect navigation and search">
        <div className="kk-connect-search-input-wrap kk-connect-topbar-search">
          <Search size={16} className="kk-connect-search-icon" />
          <input
            type="search"
            className="kk-connect-search-input"
            placeholder={
              activeSection === 'friends'
                ? 'Search your friends...'
                : 'Search students by name, @username, or campus...'
            }
            value={activeSearchValue}
            onChange={(e) => handleHeaderSearchChange(e.target.value)}
            aria-label={
              activeSection === 'friends' ? 'Search friends list' : 'Search KampusKash students'
            }
          />
          {activeSearchValue && (
            <button
              type="button"
              className="kk-connect-search-clear"
              onClick={() => handleHeaderSearchChange('')}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <nav className="kk-connect-nav-wrap kk-connect-segmented" aria-label="Connect tabs">
          <button
            type="button"
            className={`kk-connect-tab-btn ${activeSection === 'discover' ? 'active' : ''}`}
            onClick={() => setActiveSection('discover')}
          >
            <Compass size={15} />
            <span>Discover</span>
          </button>

          <button
            type="button"
            className={`kk-connect-tab-btn ${activeSection === 'friends' ? 'active' : ''}`}
            onClick={() => setActiveSection('friends')}
          >
            <Users size={15} />
            <span>Friends</span>
            <span className="kk-connect-tab-badge info">{friendsList.length}</span>
          </button>

          <button
            type="button"
            className={`kk-connect-tab-btn ${activeSection === 'requests' ? 'active' : ''}`}
            onClick={() => setActiveSection('requests')}
          >
            <Inbox size={15} />
            <span>Requests</span>
            {totalRequestsCount > 0 && (
              <span
                className={`kk-connect-tab-badge ${
                  incomingFriendRequests.length > 0 ? 'alert' : 'info'
                }`}
              >
                {totalRequestsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className={`kk-connect-tab-btn ${activeSection === 'groups' ? 'active' : ''}`}
            onClick={() => setActiveSection('groups')}
          >
            <Layers size={15} />
            <span>Groups</span>
          </button>
        </nav>

        {openStatusComposer && (
          <button
            type="button"
            className="kk-btn kk-btn-primary"
            onClick={() => openStatusComposer()}
            title="Post a 24-hour status"
            style={{ borderRadius: '12px', padding: '9px 13px' }}
          >
            <Plus size={14} />
            <span>Add Status</span>
          </button>
        )}
      </header>

      {/* Inline Feedback Toast Banner */}
      {feedbackBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`kk-connect-feedback ${feedbackBanner.type || 'success'}`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="kk-connect-feedback-close"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* =====================================================================
         TAB 1: DISCOVER (DEFAULT) — Campus Pills + Optional Online Strip + Flat Grid
         ===================================================================== */}
      {activeSection === 'discover' && (
        <div className="kk-connect-discover-flow">
          {/* Campus Filter Pills */}
          <div className="kk-connect-filter-bar">
            <div className="kk-connect-filter-chips" role="group" aria-label="Filter by campus">
              {CAMPUS_QUICK_FILTERS.map((campus) => (
                <button
                  key={campus.label}
                  type="button"
                  className={`kk-connect-chip ${universityFilter === campus.value ? 'active' : ''}`}
                  onClick={() => {
                    setUniversityFilter(campus.value);
                    setDiscoverPage(1);
                  }}
                >
                  {campus.label}
                </button>
              ))}
            </div>

            {(searchQuery || universityFilter) && (
              <button
                type="button"
                className="kk-connect-reset-link"
                onClick={() => {
                  setSearchQuery('');
                  setUniversityFilter('');
                  setDiscoverPage(1);
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Compact Instagram-Notes-Style Active Friends Strip (ONLY when >0 friends online) */}
          {onlineFriends.length > 0 && (
            <div className="kk-active-notes-strip" aria-label="Active friends">
              {onlineFriends.map((friend) => (
                <button
                  key={friend.id}
                  type="button"
                  className="kk-active-note-item"
                  onClick={() =>
                    openChatWithFriend
                      ? openChatWithFriend(friend.id)
                      : setSelectedPublicProfileId(friend.id)
                  }
                  title={`Message ${friend.displayName} (Online now)`}
                >
                  {renderProfileAvatar(friend, 48, true, true)}
                  <span className="kk-active-note-name">
                    {getShortFirstName(friend.displayName)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Campus Students Grid — Directly Above the Fold */}
          {discoveryData.results.length === 0 ? (
            <div className="kk-empty-state">
              <div className="kk-empty-icon">
                <Search size={20} />
              </div>
              <div className="kk-empty-title">
                No students match &ldquo;{searchQuery || universityFilter}&rdquo;
              </div>
              <div className="kk-empty-sub">
                Try another @username, name, or reset the campus filter.
              </div>
              <button
                type="button"
                className="kk-btn kk-btn-primary"
                onClick={() => {
                  setSearchQuery('');
                  setUniversityFilter('');
                }}
              >
                Show All Students
              </button>
            </div>
          ) : (
            <>
              <div className="kk-connect-grid">
                {discoveryData.results.map((person) => renderStudentDiscoverCard(person))}
              </div>

              {discoveryData.hasMore && (
                <div className="kk-connect-load-more">
                  <button
                    type="button"
                    className="kk-btn kk-btn-ghost"
                    onClick={() => setDiscoverPage((p) => p + 1)}
                  >
                    <span>
                      Load More ({discoveryData.results.length} of {discoveryData.totalCount})
                    </span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =====================================================================
         TAB 2: FRIENDS (Online Friends Pinned First with Green Dot)
         ===================================================================== */}
      {activeSection === 'friends' && (
        <div className="kk-connect-discover-flow">
          <div className="kk-connect-subbar">
            <span className="kk-connect-subbar-meta">
              {friendsList.length} connected
              {onlineFriends.length > 0 ? ` · ${onlineFriends.length} online` : ''}
            </span>

            <div className="kk-connect-sort-wrap">
              <ArrowUpDown size={13} className="kk-muted-icon" />
              <select
                className="kk-connect-sort-select"
                value={friendsSortBy}
                onChange={(e) => setFriendsSortBy(e.target.value)}
                aria-label="Sort friends by"
              >
                <option value="online">Online First</option>
                <option value="name">Name (A–Z)</option>
                <option value="university">Same Campus</option>
                <option value="mutuals">Most Mutuals</option>
                <option value="recent">Recently Added</option>
              </select>
            </div>
          </div>

          {filteredAndSortedFriends.length === 0 ? (
            <div className="kk-empty-state">
              <div className="kk-empty-icon">
                <Users size={20} />
              </div>
              <div className="kk-empty-title">
                {friendsList.length === 0
                  ? 'No friends connected yet'
                  : `No friends match "${friendsSearch}"`}
              </div>
              <div className="kk-empty-sub">
                {friendsList.length === 0
                  ? 'Explore the Discover tab to add classmates and split bills together.'
                  : 'Clear your search to view all connected friends.'}
              </div>
              <button
                type="button"
                className="kk-btn kk-btn-primary"
                onClick={() => {
                  if (friendsList.length === 0) setActiveSection('discover');
                  else setFriendsSearch('');
                }}
              >
                {friendsList.length === 0 ? (
                  <>
                    <UserPlus size={14} />
                    <span>Discover Students</span>
                  </>
                ) : (
                  <span>Clear Search</span>
                )}
              </button>
            </div>
          ) : (
            <>
              <div className="kk-connect-grid">
                {visibleFriends.map((friend) => {
                  const isMenuOpen = openMoreMenuFriendId === friend.id;
                  const friendStatusRing = getStatusRingForUser ? getStatusRingForUser(friend.id) : null;
                  return (
                    <article key={friend.id} className="kk-student-card kk-student-card-flat">
                      <div className="kk-student-card-body">
                        <div className="kk-student-card-top">
                          <button
                            type="button"
                            onClick={() => {
                              if (friendStatusRing?.hasActive && openStatusViewer) {
                                openStatusViewer(friend.id);
                              } else {
                                setSelectedPublicProfileId(friend.id);
                              }
                            }}
                            className="kk-avatar-trigger"
                            aria-label={
                              friendStatusRing?.hasActive
                                ? `View ${friend.displayName}'s status`
                                : `View ${friend.displayName}'s profile`
                            }
                          >
                            {renderProfileAvatar(friend, 46, true, friend.isOnline, friendStatusRing)}
                          </button>

                          <div className="kk-student-card-info">
                            <button
                              type="button"
                              className="kk-student-name-btn"
                              onClick={() => setSelectedPublicProfileId(friend.id)}
                            >
                              <span className="kk-truncate">{friend.displayName}</span>
                            </button>
                            <span className="kk-student-handle">@{friend.handle}</span>
                          </div>
                        </div>

                        <div className="kk-campus-badge" title={friend.university || 'Malaysia Campus'}>
                          <MapPin size={11} className="kk-campus-badge-icon" />
                          <span className="kk-truncate">
                            {friend.university || 'Malaysia Campus'}
                          </span>
                        </div>

                        {friend.course && (
                          <div className="kk-student-uni" style={{ marginTop: '4px' }}>
                            <GraduationCap size={12} style={{ flexShrink: 0 }} />
                            <span className="kk-truncate">{friend.course}</span>
                          </div>
                        )}

                        <div className="kk-student-tags">
                          <span className={`kk-student-tag ${friend.isOnline ? 'online' : ''}`}>
                            {friend.isOnline ? '● Online' : 'Offline'}
                          </span>
                          {friend.mutualFriendsCount > 0 && (
                            <span className="kk-student-tag mutual">
                              {friend.mutualFriendsCount} mutual
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="kk-student-card-footer kk-student-card-footer-flat">
                        <div className="kk-student-actions">
                          <button
                            type="button"
                            className="kk-btn kk-btn-primary"
                            style={{ flex: 1 }}
                            onClick={() => openChatWithFriend && openChatWithFriend(friend.id)}
                          >
                            <MessageSquare size={14} />
                            <span>Message</span>
                          </button>

                          <div
                            className="kk-more-menu-wrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="kk-btn kk-btn-ghost kk-btn-icon"
                              onClick={() =>
                                setOpenMoreMenuFriendId(isMenuOpen ? null : friend.id)
                              }
                              aria-label={`More options for ${friend.displayName}`}
                              aria-expanded={isMenuOpen}
                              title="More options"
                            >
                              <MoreHorizontal size={16} />
                            </button>

                            {isMenuOpen && (
                              <div className="kk-more-dropdown" role="menu">
                                <button
                                  type="button"
                                  className="kk-more-item"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMoreMenuFriendId(null);
                                    setSelectedPublicProfileId(friend.id);
                                  }}
                                >
                                  <Users size={14} />
                                  <span>View Profile</span>
                                </button>
                                {DEMO_WALLET && (
                                  <>
                                    <button
                                      type="button"
                                      className="kk-more-item"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMoreMenuFriendId(null);
                                        startSendMoneyToUser(friend, { mode: 'send' });
                                      }}
                                    >
                                      <Send size={14} color="var(--accent-primary)" />
                                      <span>Send Demo RM</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="kk-more-item"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMoreMenuFriendId(null);
                                        startSendMoneyToUser(friend, { mode: 'split' });
                                      }}
                                    >
                                      <Split size={14} color="var(--accent-secondary)" />
                                      <span>Split a Bill</span>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  className="kk-more-item danger"
                                  role="menuitem"
                                  onClick={() => promptRemoveFriend(friend)}
                                >
                                  <UserMinus size={14} />
                                  <span>Remove Friend</span>
                                </button>
                                <button
                                  type="button"
                                  className="kk-more-item danger"
                                  role="menuitem"
                                  onClick={() => promptBlockUser(friend)}
                                >
                                  <Ban size={14} />
                                  <span>Block @{friend.handle}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {visibleFriends.length < filteredAndSortedFriends.length && (
                <div className="kk-connect-load-more">
                  <button
                    type="button"
                    className="kk-btn kk-btn-ghost"
                    onClick={() => setFriendsPage((p) => p + 1)}
                  >
                    <span>
                      Load More Friends ({visibleFriends.length} of{' '}
                      {filteredAndSortedFriends.length})
                    </span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* =====================================================================
         TAB 3: REQUESTS — Unified Incoming & Outgoing List
         ===================================================================== */}
      {activeSection === 'requests' && (
        <div className="kk-connect-discover-flow">
          <div className="kk-connect-subbar">
            <div className="kk-connect-filter-chips">
              <button
                type="button"
                className={`kk-connect-chip ${requestsFilter === 'all' ? 'active' : ''}`}
                onClick={() => setRequestsFilter('all')}
              >
                All ({totalRequestsCount})
              </button>
              <button
                type="button"
                className={`kk-connect-chip ${requestsFilter === 'incoming' ? 'active' : ''}`}
                onClick={() => setRequestsFilter('incoming')}
              >
                Incoming ({incomingFriendRequests.length})
              </button>
              <button
                type="button"
                className={`kk-connect-chip ${requestsFilter === 'outgoing' ? 'active' : ''}`}
                onClick={() => setRequestsFilter('outgoing')}
              >
                Sent ({outgoingFriendRequests.length})
              </button>
            </div>
          </div>

          {unifiedRequests.length === 0 ? (
            <div className="kk-empty-state">
              <div className="kk-empty-icon">
                <Inbox size={20} />
              </div>
              <div className="kk-empty-title">
                {requestsFilter === 'incoming'
                  ? 'No incoming requests'
                  : requestsFilter === 'outgoing'
                    ? 'No sent requests'
                    : 'No pending requests'}
              </div>
              <div className="kk-empty-sub">
                You&apos;re all caught up. Find classmates in Discover to send a friend request.
              </div>
              <button
                type="button"
                className="kk-btn kk-btn-primary"
                onClick={() => setActiveSection('discover')}
              >
                <UserPlus size={14} />
                <span>Discover Students</span>
              </button>
            </div>
          ) : (
            <div className="kk-requests-list">
              {unifiedRequests.map((req) => {
                const person = req.profile;
                const isIncoming = req.direction === 'incoming';
                const mutuals =
                  isIncoming && getMutualFriends ? getMutualFriends(person.id) : [];
                const isBusy = Boolean(
                  busyTargetId && (busyTargetId === req.id || busyTargetId === person.id)
                );

                return (
                  <article
                    key={`${req.direction}-${req.id}`}
                    className={`kk-request-row ${isIncoming ? 'incoming-highlight' : ''}`}
                  >
                    <div className="kk-request-row-main">
                      <button
                        type="button"
                        onClick={() => setSelectedPublicProfileId(person.id)}
                        className="kk-avatar-trigger"
                        aria-label={`View ${person.displayName}'s profile`}
                      >
                        {renderProfileAvatar(person, 44)}
                      </button>

                      <div className="kk-student-card-info">
                        <div className="kk-request-row-title">
                          <button
                            type="button"
                            className="kk-student-name-btn"
                            onClick={() => setSelectedPublicProfileId(person.id)}
                          >
                            <span className="kk-truncate">{person.displayName}</span>
                          </button>
                          <span className={`kk-request-dir-pill ${req.direction}`}>
                            {isIncoming ? 'Incoming' : 'Sent'}
                          </span>
                        </div>

                        <div className="kk-request-row-meta">
                          <span className="kk-student-handle" style={{ display: 'inline' }}>
                            @{person.handle}
                          </span>
                          {person.university && (
                            <span className="kk-truncate">· {person.university}</span>
                          )}
                          <span>· {formatRelativeTime(req.createdAt)}</span>
                          {mutuals.length > 0 && (
                            <span>
                              · {mutuals.length} mutual{mutuals.length === 1 ? '' : 's'}
                            </span>
                          )}
                        </div>

                        {req.note && (
                          <p className="kk-student-bio" style={{ fontStyle: 'italic' }}>
                            &ldquo;{req.note}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="kk-request-row-actions">
                      {isIncoming ? (
                        <>
                          <button
                            type="button"
                            className="kk-btn kk-btn-accept"
                            disabled={isBusy}
                            onClick={() => handleAcceptRequest(req.id, `@${person.handle}`)}
                          >
                            <Check size={14} />
                            <span>Accept</span>
                          </button>
                          <button
                            type="button"
                            className="kk-btn kk-btn-ghost"
                            disabled={isBusy}
                            onClick={() => handleRejectRequest(req.id, `@${person.handle}`)}
                          >
                            <X size={14} />
                            <span>Decline</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="kk-btn kk-btn-sent"
                          disabled={isBusy}
                          onClick={() => handleCancelRequest(req.id, `@${person.handle}`)}
                          title="Cancel outgoing request"
                        >
                          <X size={13} />
                          <span>{isBusy ? 'Cancelling...' : 'Cancel Request'}</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
         TAB 4: GROUPS (Split-Bill & Campus Groups)
         ===================================================================== */}
      {activeSection === 'groups' && (
        <Phase4GroupsChallengesCommunitiesPanel
          activeTab="groups"
          onOpenConversationInMessenger={(conversationId) => {
            if (setActiveConversationId) setActiveConversationId(conversationId);
            navigateToMessages();
          }}
        />
      )}

      {/* Destructive Action Confirmation Modal (Remove Friend / Block User) */}
      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title={
          confirmDialog?.type === 'block'
            ? `Block @${confirmDialog?.targetProfile?.handle || 'user'}?`
            : `Remove @${confirmDialog?.targetProfile?.handle || 'friend'}?`
        }
        message={
          confirmDialog?.type === 'block'
            ? `Blocking ${confirmDialog?.targetProfile?.displayName || 'this user'} will remove any existing friendship, cancel pending requests, and prevent them from messaging or finding you.`
            : `Are you sure you want to remove ${confirmDialog?.targetProfile?.displayName || 'this student'} (@${confirmDialog?.targetProfile?.handle || 'student'}) from your KampusKash friends list?`
        }
        confirmText={confirmDialog?.type === 'block' ? 'Block User' : 'Remove Friend'}
        cancelText="Cancel"
        isDestructive
        onConfirm={handleConfirmDialogAction}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}
