import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Volume2,
  VolumeX,
  Eye,
  Send,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Lock,
  Globe,
  Pause
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocialWallet } from '../../context/SocialWalletContext';
import { useToast } from '../../context/ToastContext';
import UserAvatar from '../UserAvatar';
import { getAvatarSvg } from '../Avatars';
import { lockBodyScroll } from '../../hooks/useAnimatedPresence';
import {
  STATUS_QUICK_REACTIONS,
  resolveStatusFilterCss,
  resolveStatusFontStyle
} from '../../utils/profileCustomization';

function formatRelativeAgo(iso) {
  if (!iso) return 'Just now';
  try {
    const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  } catch {
    return 'Just now';
  }
}

function renderViewerAvatar(avatarId, name, size = 36) {
  const id = avatarId || 'preset-scholar';
  const isCustomOrPreset =
    typeof id === 'string' &&
    (id.startsWith('preset-') || id.startsWith('data:') || id.startsWith('http'));

  if (isCustomOrPreset) {
    return <UserAvatar avatar={id} name={name || 'Student'} size={size} showBorder={false} />;
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        background: '#18181B',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
    >
      {getAvatarSvg(id)}
    </div>
  );
}

export default function StatusViewerModal() {
  const { activeStatusViewerUid, closeStatusViewer } = useSocialWallet() || {};
  if (!activeStatusViewerUid) return null;
  return (
    <StatusViewerInner
      key={activeStatusViewerUid}
      ownerUid={activeStatusViewerUid}
      onClose={closeStatusViewer}
    />
  );
}

function StatusViewerInner({ ownerUid, onClose }) {
  const { user } = useAuth();
  const {
    activeStatuses = [],
    markStatusAsViewed,
    removeStatus,
    replyToStatus,
    setSelectedPublicProfileId
  } = useSocialWallet();
  const toast = useToast();

  const slides = useMemo(
    () => activeStatuses.filter((s) => String(s.uid) === String(ownerUid)),
    [activeStatuses, ownerUid]
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0); // 0..100
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isReplyFocused, setIsReplyFocused] = useState(false);
  const [showViewersDrawer, setShowViewersDrawer] = useState(false);
  const [reactionFlash, setReactionFlash] = useState('');

  const audioRef = useRef(null);
  const holdTimerRef = useRef(null);
  const isHoldingRef = useRef(false);

  const safeIndex = Math.min(currentIndex, Math.max(0, slides.length - 1));
  const currentSlide = slides[safeIndex] || null;
  const isOwner = Boolean(user?.id && String(ownerUid) === String(user.id));
  const effectivePaused = isPaused || isReplyFocused || showViewersDrawer;
  const slideDurationMs = currentSlide?.song?.previewUrl ? 15000 : 7000;

  // Lock body scroll & keyboard navigation
  useEffect(() => {
    const unlock = lockBodyScroll();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
      if (e.key === 'ArrowRight') {
        setCurrentIndex((idx) => (idx + 1 < slides.length ? idx + 1 : idx));
        setProgress(0);
      }
      if (e.key === 'ArrowLeft') {
        setCurrentIndex((idx) => Math.max(0, idx - 1));
        setProgress(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, slides.length]);

  // Close automatically if all slides deleted/expired
  useEffect(() => {
    if (slides.length === 0) {
      onClose?.();
    }
  }, [slides.length, onClose]);

  // Mark slide viewed when opened by non-owner
  useEffect(() => {
    if (currentSlide?.id && !isOwner && markStatusAsViewed) {
      markStatusAsViewed(currentSlide.id);
    }
  }, [currentSlide?.id, isOwner, markStatusAsViewed]);

  // Auto-play attached iTunes song preview synced to pause & mute
  useEffect(() => {
    const previewUrl = currentSlide?.song?.previewUrl;
    if (!previewUrl) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      return undefined;
    }

    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.loop = true;
    }
    const audio = audioRef.current;
    if (audio.src !== previewUrl) {
      audio.src = previewUrl;
      audio.currentTime = 0;
    }
    audio.muted = isMuted;
    audio.volume = 0.72;

    if (effectivePaused) {
      audio.pause();
    } else {
      audio.play().catch(() => {
        // Browser autoplay policy fallback — user can tap unmute/stage
      });
    }

    return () => {
      audio.pause();
    };
  }, [currentSlide?.id, currentSlide?.song?.previewUrl, effectivePaused, isMuted]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, []);

  // Smooth rAF progress timer
  useEffect(() => {
    if (!currentSlide || effectivePaused) return undefined;

    let rafId = null;
    let lastTs = performance.now();

    const tick = (now) => {
      const delta = now - lastTs;
      lastTs = now;
      setProgress((prev) => {
        const next = prev + (delta / slideDurationMs) * 100;
        if (next >= 100) {
          if (safeIndex + 1 < slides.length) {
            setCurrentIndex(safeIndex + 1);
            return 0;
          }
          onClose?.();
          return 100;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [currentSlide, effectivePaused, slideDurationMs, safeIndex, slides.length, onClose]);

  if (!currentSlide) return null;

  const goNext = () => {
    if (safeIndex + 1 < slides.length) {
      setCurrentIndex(safeIndex + 1);
      setProgress(0);
    } else {
      onClose?.();
    }
  };

  const goPrev = () => {
    if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  const handleStagePointerDown = () => {
    isHoldingRef.current = false;
    holdTimerRef.current = setTimeout(() => {
      isHoldingRef.current = true;
      setIsPaused(true);
    }, 160);
  };

  const handleStagePointerUp = (e) => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      setIsPaused(false);
      return;
    }
    // Quick tap left/right navigation
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.34) goPrev();
    else goNext();
  };

  const handleStagePointerCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    isHoldingRef.current = false;
    setIsPaused(false);
  };

  const handleQuickReact = (emoji) => {
    if (isOwner || !replyToStatus) return;
    try {
      replyToStatus({ ownerUid, status: currentSlide, emoji });
      setReactionFlash(emoji);
      setTimeout(() => setReactionFlash(''), 1100);
      toast?.showSuccess?.(`Sent ${emoji} reaction to @${currentSlide.authorHandle}`);
    } catch (err) {
      toast?.showError?.(err?.message || 'Could not send reaction.');
    }
  };

  const handleSendReply = (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || isOwner || !replyToStatus) return;
    try {
      replyToStatus({ ownerUid, status: currentSlide, text: trimmed });
      setReplyText('');
      setIsReplyFocused(false);
      toast?.showSuccess?.(`Reply sent to @${currentSlide.authorHandle}'s Messages!`);
    } catch (err) {
      toast?.showError?.(err?.message || 'Could not send reply.');
    }
  };

  const handleDeleteCurrent = async () => {
    if (!isOwner || !removeStatus) return;
    try {
      await removeStatus(currentSlide.id);
      toast?.showInfo?.('Status deleted.');
      if (slides.length <= 1) {
        onClose?.();
      } else {
        setCurrentIndex((i) => Math.max(0, Math.min(i, slides.length - 2)));
        setProgress(0);
      }
    } catch (err) {
      toast?.showError?.(err?.message || 'Could not delete status.');
    }
  };

  const fontObj = resolveStatusFontStyle(currentSlide.fontStyle);
  const filterCss = resolveStatusFilterCss(currentSlide.filter);
  const viewerList = Array.isArray(currentSlide.viewers) ? currentSlide.viewers : [];

  const viewerMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${currentSlide.authorName}'s 24-hour status`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1500,
        background: 'rgba(0, 0, 0, 0.94)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0
      }}
    >
      {/* Desktop Prev/Next Arrows Outside 9:16 Card */}
      {safeIndex > 0 && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous status"
          className="hidden md:inline-flex"
          style={{
            position: 'absolute',
            left: 24,
            width: 44,
            height: 44,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.08)',
            color: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <ChevronLeft size={22} />
        </button>
      )}
      {safeIndex + 1 < slides.length && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next status"
          className="hidden md:inline-flex"
          style={{
            position: 'absolute',
            right: 24,
            width: 44,
            height: 44,
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.08)',
            color: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <ChevronRight size={22} />
        </button>
      )}

      {/* 9:16 Status Stage (Edge-to-Edge on Mobile, Centered Card on Desktop) */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '430px',
          height: '100dvh',
          maxHeight: '860px',
          borderRadius: typeof window !== 'undefined' && window.innerWidth < 640 ? 0 : '22px',
          overflow: 'hidden',
          background: currentSlide.type === 'text' ? currentSlide.bgGradient : '#09090B',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          flexDirection: 'column',
          userSelect: 'none'
        }}
      >
        {/* Segmented Progress Bars */}
        <div
          style={{
            position: 'absolute',
            top: 'max(10px, env(safe-area-inset-top, 10px))',
            left: 12,
            right: 12,
            display: 'flex',
            gap: '5px',
            zIndex: 12
          }}
        >
          {slides.map((s, idx) => {
            const widthPct = idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
            return (
              <div
                key={s.id}
                style={{
                  flex: 1,
                  height: '3px',
                  borderRadius: '999px',
                  background: 'rgba(255, 255, 255, 0.25)',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    width: `${widthPct}%`,
                    height: '100%',
                    background: '#FFFFFF',
                    borderRadius: '999px'
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* Top Author Bar */}
        <div
          style={{
            position: 'absolute',
            top: 'calc(max(10px, env(safe-area-inset-top, 10px)) + 14px)',
            left: 12,
            right: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            zIndex: 12
          }}
        >
          <button
            type="button"
            onClick={() => {
              onClose?.();
              if (setSelectedPublicProfileId) setSelectedPublicProfileId(ownerUid);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              minWidth: 0,
              textAlign: 'left'
            }}
          >
            {renderViewerAvatar(currentSlide.authorAvatar, currentSlide.authorName, 36)}
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '0.86rem', color: '#FFFFFF', textShadow: '0 1px 6px rgba(0,0,0,0.7)' }}>
                  {currentSlide.authorName}
                </span>
                <span style={{ fontSize: '0.74rem', color: 'rgba(255,255,255,0.72)' }}>
                  {formatRelativeAgo(currentSlide.createdAt)}
                </span>
              </div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.68rem', color: 'rgba(255,255,255,0.7)' }}>
                {currentSlide.privacy === 'friends' ? <Lock size={10} /> : <Globe size={10} />}
                <span>{currentSlide.privacy === 'friends' ? 'Friends Only' : 'Everyone'}</span>
              </div>
            </div>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {effectivePaused && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '3px 8px',
                  borderRadius: '999px',
                  background: 'rgba(0,0,0,0.55)',
                  color: '#FAFAFA',
                  fontSize: '0.68rem',
                  fontWeight: 700
                }}
              >
                <Pause size={10} /> Paused
              </span>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={handleDeleteCurrent}
                aria-label="Delete status"
                title="Delete status"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(0, 0, 0, 0.5)',
                  color: '#FCA5A5',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close status viewer"
              style={{
                width: 34,
                height: 34,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(0, 0, 0, 0.5)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Floating Music Pill with Mute / Unmute */}
        {currentSlide.song && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(max(10px, env(safe-area-inset-top, 10px)) + 64px)',
              left: 12,
              right: 12,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              padding: '7px 10px 7px 8px',
              borderRadius: '999px',
              background: 'rgba(9, 9, 11, 0.72)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(167, 139, 250, 0.35)',
              zIndex: 12
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
              {currentSlide.song.coverUrl && (
                <img
                  src={currentSlide.song.coverUrl}
                  alt={currentSlide.song.title}
                  style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#FAFAFA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  ♪ {currentSlide.song.title}
                </div>
                <div style={{ fontSize: '0.66rem', color: '#C4B5FD', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentSlide.song.artist}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute song' : 'Mute song'}
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255, 255, 255, 0.1)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0
              }}
            >
              {isMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
          </div>
        )}

        {/* Interactive Stage Area (Tap Left/Right to Navigate, Press-and-Hold to Pause) */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerCancel}
          style={{
            flex: 1,
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            overflow: 'hidden'
          }}
        >
          {currentSlide.type === 'image' && currentSlide.mediaUrl ? (
            <img
              src={currentSlide.mediaUrl}
              alt={currentSlide.caption || 'Status photo'}
              style={{
                width: '100%',
                height: '100%',
                objectFit: currentSlide.fitMode || 'cover',
                filter: filterCss
              }}
            />
          ) : (
            <div
              style={{
                padding: '28px',
                textAlign: 'center',
                color: '#FFFFFF',
                fontSize: '1.45rem',
                lineHeight: 1.4,
                fontFamily: fontObj.fontFamily,
                fontWeight: fontObj.fontWeight,
                letterSpacing: fontObj.letterSpacing,
                textTransform: fontObj.textTransform || 'none',
                maxWidth: '92%',
                overflowWrap: 'anywhere'
              }}
            >
              {currentSlide.textContent}
            </div>
          )}

          {/* Top & Bottom Scrim Gradients for Readability */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 68%, rgba(0,0,0,0.78) 100%)',
              pointerEvents: 'none'
            }}
          />

          {/* Stickers */}
          {(currentSlide.stickers || []).map((stk) => (
            <div
              key={stk.id}
              style={{
                position: 'absolute',
                left: `${stk.x}%`,
                top: `${stk.y}%`,
                transform: 'translate(-50%, -50%)',
                padding: '6px 13px',
                borderRadius: '999px',
                background: 'rgba(9, 9, 11, 0.72)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#FFFFFF',
                fontSize: '0.84rem',
                fontWeight: 700,
                pointerEvents: 'none'
              }}
            >
              {stk.text}
            </div>
          ))}

          {/* Text Overlay */}
          {currentSlide.textOverlay?.text && (
            <div
              style={{
                position: 'absolute',
                left: `${currentSlide.textOverlay.x}%`,
                top: `${currentSlide.textOverlay.y}%`,
                transform: 'translate(-50%, -50%)',
                padding: '7px 14px',
                borderRadius: '10px',
                background: 'rgba(9, 9, 11, 0.7)',
                color: currentSlide.textOverlay.color || '#FFFFFF',
                fontWeight: 800,
                fontSize: '1rem',
                maxWidth: '84%',
                textAlign: 'center',
                pointerEvents: 'none'
              }}
            >
              {currentSlide.textOverlay.text}
            </div>
          )}

          {/* Reaction Burst Feedback */}
          {reactionFlash && (
            <div
              style={{
                position: 'absolute',
                fontSize: '3.6rem',
                pointerEvents: 'none',
                animation: 'kkPanelEnter 240ms cubic-bezier(0.22, 1, 0.36, 1) both'
              }}
            >
              {reactionFlash}
            </div>
          )}
        </div>

        {/* Bottom Area: Caption + Owner Views Button OR Quick Reactions & Reply Input */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            padding: '12px 14px max(16px, env(safe-area-inset-bottom, 16px))',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            zIndex: 12
          }}
        >
          {currentSlide.caption && (
            <div
              style={{
                textAlign: 'center',
                fontSize: '0.88rem',
                fontWeight: 500,
                color: '#FAFAFA',
                textShadow: '0 1px 6px rgba(0,0,0,0.85)',
                padding: '0 8px'
              }}
            >
              {currentSlide.caption}
            </div>
          )}

          {isOwner ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setShowViewersDrawer(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: '1px solid rgba(255, 255, 255, 0.16)',
                  background: 'rgba(9, 9, 11, 0.78)',
                  backdropFilter: 'blur(10px)',
                  color: '#FAFAFA',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                <Eye size={15} color="#A78BFA" />
                <span>
                  {viewerList.length} {viewerList.length === 1 ? 'view' : 'views'}
                </span>
              </button>
            </div>
          ) : (
            <>
              {/* Quick Emoji Reactions */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                {STATUS_QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleQuickReact(emoji)}
                    aria-label={`React with ${emoji}`}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: '50%',
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: 'rgba(9, 9, 11, 0.65)',
                      backdropFilter: 'blur(8px)',
                      fontSize: '1.1rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Direct Message Reply Input */}
              <form
                onSubmit={handleSendReply}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '4px 6px 4px 14px',
                  borderRadius: '999px',
                  background: 'rgba(9, 9, 11, 0.74)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(255, 255, 255, 0.16)'
                }}
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onFocus={() => setIsReplyFocused(true)}
                  onBlur={() => setIsReplyFocused(false)}
                  placeholder="Reply to status..."
                  maxLength={300}
                  aria-label="Reply to status"
                  style={{
                    flex: 1,
                    border: 'none',
                    background: 'transparent',
                    color: '#FAFAFA',
                    fontSize: '0.86rem',
                    outline: 'none',
                    minWidth: 0,
                    padding: '6px 0'
                  }}
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  aria-label="Send status reply"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    border: 'none',
                    background: replyText.trim() ? '#7C3AED' : 'rgba(255,255,255,0.08)',
                    color: replyText.trim() ? '#FFFFFF' : '#71717A',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: replyText.trim() ? 'pointer' : 'not-allowed',
                    flexShrink: 0
                  }}
                >
                  <Send size={15} />
                </button>
              </form>
            </>
          )}
        </div>

        {/* Owner-Only Viewer List Drawer */}
        {isOwner && showViewersDrawer && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.6)',
              zIndex: 25,
              display: 'flex',
              alignItems: 'flex-end'
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowViewersDrawer(false);
            }}
          >
            <div
              style={{
                width: '100%',
                maxHeight: '62%',
                borderRadius: '20px 20px 0 0',
                background: '#09090B',
                borderTop: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.9rem', color: '#FAFAFA' }}>
                  <Eye size={16} color="#A78BFA" />
                  <span>Viewed by ({viewerList.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowViewersDrawer(false)}
                  aria-label="Close viewers list"
                  style={{ width: 30, height: 30, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.08)', color: '#FAFAFA', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={15} />
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '10px 14px 20px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {viewerList.length === 0 ? (
                  <div style={{ padding: '24px 12px', textAlign: 'center', color: '#71717A', fontSize: '0.82rem' }}>
                    No views yet. Friends who view your status will show up here.
                  </div>
                ) : (
                  viewerList.map((v) => (
                    <div
                      key={v.uid}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        padding: '8px 10px',
                        borderRadius: '12px',
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        {renderViewerAvatar(v.avatarId, v.displayName, 36)}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#FAFAFA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {v.displayName}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#A1A1AA' }}>@{v.handle}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.72rem', color: '#71717A', flexShrink: 0 }}>
                        {formatRelativeAgo(v.viewedAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(viewerMarkup, document.body);
  }
  return viewerMarkup;
}
