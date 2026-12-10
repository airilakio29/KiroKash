import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Camera,
  Image as ImageIcon,
  Type,
  Music,
  Smile,
  Maximize2,
  Minimize2,
  Lock,
  Globe,
  Search,
  Play,
  Pause,
  Send,
  Loader2,
  Sparkles,
  Check
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocialWallet } from '../../context/SocialWalletContext';
import { useToast } from '../../context/ToastContext';
import { lockBodyScroll } from '../../hooks/useAnimatedPresence';
import { uploadStatusPhoto, searchITunesSongs } from '../../services/statusService';
import {
  STATUS_FILTERS,
  STATUS_BG_GRADIENTS,
  STATUS_FONT_STYLES,
  STATUS_STICKERS,
  resolveStatusFilterCss,
  resolveStatusFontStyle
} from '../../utils/profileCustomization';

export default function StatusComposerModal() {
  const { isStatusComposerOpen, closeStatusComposer } = useSocialWallet() || {};
  if (!isStatusComposerOpen) return null;
  return <StatusComposerInner onClose={closeStatusComposer} />;
}

function StatusComposerInner({ onClose }) {
  const { user } = useAuth();
  const { postStatus } = useSocialWallet();
  const toast = useToast();

  const [mode, setMode] = useState('photo'); // 'photo' | 'text'
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [fitMode, setFitMode] = useState('cover'); // 'cover' | 'contain'
  const [selectedFilter, setSelectedFilter] = useState('original');

  // Text status controls
  const [textContent, setTextContent] = useState('');
  const [bgGradient, setBgGradient] = useState(STATUS_BG_GRADIENTS[0].css);
  const [fontStyle, setFontStyle] = useState('sans');

  // Overlays, stickers, caption & privacy
  const [caption, setCaption] = useState('');
  const [overlayText, setOverlayText] = useState('');
  const [overlayPos, setOverlayPos] = useState({ x: 50, y: 48 });
  const [showOverlayEditor, setShowOverlayEditor] = useState(false);
  const [showStickerTray, setShowStickerTray] = useState(false);
  const [stickers, setStickers] = useState([]);
  const [privacy, setPrivacy] = useState('friends'); // 'friends' | 'everyone'

  // Music picker drawer (iTunes Search API)
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);
  const [musicQuery, setMusicQuery] = useState('');
  const [musicResults, setMusicResults] = useState([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [selectedSong, setSelectedSong] = useState(null);
  const [previewPlayingId, setPreviewPlayingId] = useState(null);

  const [isPosting, setIsPosting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const audioRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const unlock = lockBodyScroll();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unlock();
      window.removeEventListener('keydown', onKeyDown);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
    };
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl && photoPreviewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(photoPreviewUrl);
        } catch {
          // ignore
        }
      }
    };
  }, [photoPreviewUrl]);

  const stopAudioPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPreviewPlayingId(null);
  };

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      setErrorMsg('Please choose a valid image file.');
      return;
    }
    setErrorMsg('');
    setMode('photo');
    setPhotoFile(file);
    const nextUrl = URL.createObjectURL(file);
    setPhotoPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return nextUrl;
    });
  };

  const handleToggleSticker = (label) => {
    setStickers((prev) => {
      const exists = prev.some((s) => s.text === label);
      if (exists) return prev.filter((s) => s.text !== label);
      if (prev.length >= 4) return prev;
      return [
        ...prev,
        {
          id: `stk_${Date.now()}_${prev.length}`,
          text: label,
          x: 50,
          y: 18 + prev.length * 11
        }
      ];
    });
  };

  const handleSearchMusic = async (e) => {
    if (e) e.preventDefault();
    const q = musicQuery.trim();
    if (!q) return;
    setMusicLoading(true);
    setMusicError('');
    stopAudioPreview();
    try {
      const songs = await searchITunesSongs(q);
      setMusicResults(songs);
      if (songs.length === 0) {
        setMusicError('No songs with audio previews found. Try another track or artist.');
      }
    } catch (err) {
      setMusicError(err?.message || 'Could not reach iTunes Search API.');
    } finally {
      setMusicLoading(false);
    }
  };

  const handleToggleSongPreview = (song) => {
    if (!song?.previewUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPreviewPlayingId(null);
    }

    if (previewPlayingId === song.id) {
      stopAudioPreview();
      return;
    }

    audioRef.current.pause();
    audioRef.current.src = song.previewUrl;
    audioRef.current.volume = 0.7;
    audioRef.current.play().then(() => {
      setPreviewPlayingId(song.id);
    }).catch(() => {
      setMusicError('Tap play again to allow audio preview.');
    });
  };

  const handleOverlayPointerMove = (e) => {
    if (!draggingRef.current || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const x = Math.min(88, Math.max(12, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(84, Math.max(16, ((e.clientY - rect.top) / rect.height) * 100));
    setOverlayPos({ x: Math.round(x), y: Math.round(y) });
  };

  const handlePost = async () => {
    setErrorMsg('');
    if (mode === 'photo' && !photoFile) {
      setErrorMsg('Upload or capture a photo first, or switch to Text Status mode.');
      return;
    }
    if (mode === 'text' && !textContent.trim()) {
      setErrorMsg('Write something for your text status.');
      return;
    }

    setIsPosting(true);
    stopAudioPreview();
    try {
      let uploadedMediaUrl = null;
      if (mode === 'photo' && photoFile) {
        uploadedMediaUrl = await uploadStatusPhoto(
          user?.id || 'local_user',
          photoFile,
          selectedFilter
        );
      }

      await postStatus({
        type: mode === 'photo' ? 'image' : 'text',
        mediaUrl: uploadedMediaUrl,
        fitMode,
        textContent: mode === 'text' ? textContent.trim() : '',
        bgGradient,
        fontStyle,
        filter: selectedFilter,
        caption: caption.trim(),
        textOverlay: overlayText.trim()
          ? { text: overlayText.trim(), x: overlayPos.x, y: overlayPos.y, color: '#FFFFFF' }
          : null,
        stickers,
        song: selectedSong
          ? {
              title: selectedSong.title,
              artist: selectedSong.artist,
              coverUrl: selectedSong.coverUrl,
              previewUrl: selectedSong.previewUrl
            }
          : null,
        privacy
      });

      toast?.showSuccess?.('Status posted for 24 hours!');
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'Could not post status.');
    } finally {
      setIsPosting(false);
    }
  };

  const activeFilterCss = resolveStatusFilterCss(selectedFilter);
  const activeFont = resolveStatusFontStyle(fontStyle);

  const modalMarkup = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create 24-Hour Status"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPosting) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1450,
        background: 'rgba(0, 0, 0, 0.84)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        overflowY: 'auto'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '470px',
          maxHeight: '94dvh',
          borderRadius: '22px',
          background: '#09090B',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.75)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handlePhotoSelect}
          style={{ display: 'none' }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoSelect}
          style={{ display: 'none' }}
        />

        {/* Top Bar: Mode Switcher (Photo / Text) + Tools + Close */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 14px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            gap: '8px'
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              padding: '3px',
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.08)'
            }}
          >
            <button
              type="button"
              onClick={() => setMode('photo')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '999px',
                border: 'none',
                background: mode === 'photo' ? '#7C3AED' : 'transparent',
                color: mode === 'photo' ? '#FFFFFF' : '#A1A1AA',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Camera size={14} />
              <span>Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('text')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '999px',
                border: 'none',
                background: mode === 'text' ? '#7C3AED' : 'transparent',
                color: mode === 'text' ? '#FFFFFF' : '#A1A1AA',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Type size={14} />
              <span>Text</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              onClick={() => {
                setShowMusicDrawer(true);
                setShowStickerTray(false);
              }}
              title="Add Song (iTunes 30s Preview)"
              aria-label="Add song"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 10px',
                borderRadius: '999px',
                border: selectedSong ? '1px solid #7C3AED' : '1px solid rgba(255,255,255,0.12)',
                background: selectedSong ? 'rgba(124, 58, 237, 0.22)' : 'rgba(255,255,255,0.05)',
                color: selectedSong ? '#DDD6FE' : '#E4E4E7',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              <Music size={14} />
              <span>{selectedSong ? 'Song ✓' : 'Music'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowStickerTray((prev) => !prev)}
              title="Add stickers"
              aria-label="Toggle stickers"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: showStickerTray ? '1px solid #7C3AED' : '1px solid rgba(255,255,255,0.1)',
                background: showStickerTray ? 'rgba(124, 58, 237, 0.22)' : 'rgba(255,255,255,0.05)',
                color: '#FAFAFA',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <Smile size={16} />
            </button>

            {mode === 'photo' && (
              <button
                type="button"
                onClick={() => setShowOverlayEditor((prev) => !prev)}
                title="Add text overlay"
                aria-label="Add text overlay"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  border: showOverlayEditor || overlayText ? '1px solid #7C3AED' : '1px solid rgba(255,255,255,0.1)',
                  background: showOverlayEditor || overlayText ? 'rgba(124, 58, 237, 0.22)' : 'rgba(255,255,255,0.05)',
                  color: '#FAFAFA',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <Type size={15} />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              disabled={isPosting}
              aria-label="Close status composer"
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                border: 'none',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#E4E4E7',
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

        {/* Main Scrollable Stage */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* 9:16 Stage Preview */}
          <div
            ref={previewCanvasRef}
            onPointerMove={handleOverlayPointerMove}
            onPointerUp={() => { draggingRef.current = false; }}
            onPointerLeave={() => { draggingRef.current = false; }}
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '9 / 12',
              maxHeight: '380px',
              borderRadius: '18px',
              overflow: 'hidden',
              background: mode === 'text' ? bgGradient : '#121216',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              userSelect: 'none'
            }}
          >
            {mode === 'photo' ? (
              photoPreviewUrl ? (
                <>
                  <img
                    src={photoPreviewUrl}
                    alt="Status preview"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: fitMode,
                      filter: activeFilterCss,
                      transition: 'filter 180ms ease'
                    }}
                  />
                  {/* Aspect Fit/Cover & Swap Photo Floating Controls */}
                  <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: '6px', zIndex: 4 }}>
                    <button
                      type="button"
                      onClick={() => setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
                      title={fitMode === 'cover' ? 'Switch to Fit' : 'Switch to Cover'}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '5px 9px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255,255,255,0.16)',
                        background: 'rgba(9, 9, 11, 0.7)',
                        color: '#FAFAFA',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {fitMode === 'cover' ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                      <span>{fitMode === 'cover' ? 'Cover' : 'Fit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        padding: '5px 9px',
                        borderRadius: '999px',
                        border: '1px solid rgba(255,255,255,0.16)',
                        background: 'rgba(9, 9, 11, 0.7)',
                        color: '#FAFAFA',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Change
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', padding: '24px', textAlign: 'center' }}>
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '18px',
                      background: 'rgba(124, 58, 237, 0.16)',
                      border: '1px solid rgba(124, 58, 237, 0.35)',
                      color: '#C4B5FD',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Camera size={26} />
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#FAFAFA' }}>
                    Share a 24-hour photo moment
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="kk-btn kk-btn-primary"
                    >
                      <Camera size={14} />
                      <span>Snap Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="kk-btn kk-btn-ghost"
                    >
                      <ImageIcon size={14} />
                      <span>Upload Photo</span>
                    </button>
                  </div>
                </div>
              )
            ) : (
              <textarea
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                maxLength={320}
                placeholder="Type a 24h status update..."
                aria-label="Text status content"
                style={{
                  width: '86%',
                  minHeight: '140px',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  resize: 'none',
                  textAlign: 'center',
                  color: '#FFFFFF',
                  fontSize: '1.35rem',
                  lineHeight: 1.38,
                  fontFamily: activeFont.fontFamily,
                  fontWeight: activeFont.fontWeight,
                  letterSpacing: activeFont.letterSpacing,
                  textTransform: activeFont.textTransform || 'none'
                }}
              />
            )}

            {/* Floating Now Playing Music Pill */}
            {selectedSong && (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  maxWidth: 'calc(100% - 125px)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 10px 6px 6px',
                  borderRadius: '999px',
                  background: 'rgba(9, 9, 11, 0.78)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(167, 139, 250, 0.42)',
                  zIndex: 5
                }}
              >
                {selectedSong.coverUrl && (
                  <img
                    src={selectedSong.coverUrl}
                    alt={selectedSong.title}
                    style={{ width: 26, height: 26, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                  />
                )}
                <div style={{ minWidth: 0, overflow: 'hidden' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#FAFAFA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    ♪ {selectedSong.title}
                  </div>
                  <div style={{ fontSize: '0.64rem', color: '#C4B5FD', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {selectedSong.artist}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopAudioPreview();
                    setSelectedSong(null);
                  }}
                  aria-label="Remove song"
                  style={{ border: 'none', background: 'transparent', color: '#A1A1AA', cursor: 'pointer', padding: 2, display: 'inline-flex' }}
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {/* Stickers Overlay */}
            {stickers.map((stk) => (
              <button
                key={stk.id}
                type="button"
                onClick={() => handleToggleSticker(stk.text)}
                title="Tap to remove sticker"
                style={{
                  position: 'absolute',
                  left: `${stk.x}%`,
                  top: `${stk.y}%`,
                  transform: 'translate(-50%, -50%)',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  background: 'rgba(9, 9, 11, 0.75)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  color: '#FAFAFA',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  zIndex: 4
                }}
              >
                {stk.text}
              </button>
            ))}

            {/* Draggable Text Overlay (Photo Mode) */}
            {mode === 'photo' && overlayText.trim() && (
              <div
                onPointerDown={() => { draggingRef.current = true; }}
                title="Drag to reposition text overlay"
                style={{
                  position: 'absolute',
                  left: `${overlayPos.x}%`,
                  top: `${overlayPos.y}%`,
                  transform: 'translate(-50%, -50%)',
                  padding: '6px 14px',
                  borderRadius: '10px',
                  background: 'rgba(9, 9, 11, 0.68)',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.95rem',
                  cursor: 'grab',
                  maxWidth: '84%',
                  textAlign: 'center',
                  zIndex: 5,
                  touchAction: 'none'
                }}
              >
                {overlayText}
              </div>
            )}
          </div>

          {/* Photo Mode: Live CSS Filter Strip */}
          {mode === 'photo' && photoPreviewUrl && (
            <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
              {STATUS_FILTERS.map((f) => {
                const isActive = selectedFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFilter(f.id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px',
                      borderRadius: '10px',
                      border: isActive ? '1.5px solid #7C3AED' : '1px solid rgba(255,255,255,0.08)',
                      background: isActive ? 'rgba(124, 58, 237, 0.16)' : 'rgba(255,255,255,0.03)',
                      cursor: 'pointer',
                      flexShrink: 0,
                      width: '66px'
                    }}
                  >
                    <img
                      src={photoPreviewUrl}
                      alt={f.label}
                      style={{
                        width: '54px',
                        height: '40px',
                        borderRadius: '6px',
                        objectFit: 'cover',
                        filter: f.css
                      }}
                    />
                    <span style={{ fontSize: '0.65rem', fontWeight: 700, color: isActive ? '#DDD6FE' : '#A1A1AA', whiteSpace: 'nowrap' }}>
                      {f.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Text Mode: Background Gradients & 4 Font Styles */}
          {mode === 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', overflowX: 'auto' }}>
                {STATUS_BG_GRADIENTS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setBgGradient(g.css)}
                    aria-label={`Background ${g.label}`}
                    title={g.label}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: g.css,
                      border: bgGradient === g.css ? '2px solid #FFFFFF' : '1.5px solid rgba(255,255,255,0.2)',
                      cursor: 'pointer',
                      flexShrink: 0
                    }}
                  />
                ))}
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {STATUS_FONT_STYLES.map((fs) => (
                  <button
                    key={fs.id}
                    type="button"
                    onClick={() => setFontStyle(fs.id)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '999px',
                      border: fontStyle === fs.id ? '1px solid #7C3AED' : '1px solid rgba(255,255,255,0.1)',
                      background: fontStyle === fs.id ? 'rgba(124, 58, 237, 0.2)' : 'rgba(255,255,255,0.03)',
                      color: fontStyle === fs.id ? '#DDD6FE' : '#A1A1AA',
                      fontSize: '0.73rem',
                      fontFamily: fs.fontFamily,
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {fs.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Optional Overlay Text Editor */}
          {mode === 'photo' && showOverlayEditor && (
            <input
              type="text"
              value={overlayText}
              onChange={(e) => setOverlayText(e.target.value)}
              maxLength={100}
              placeholder="Overlay text (drag on photo to move)..."
              className="form-control"
              style={{ padding: '8px 12px', fontSize: '0.82rem' }}
            />
          )}

          {/* Sticker Picker Tray */}
          {showStickerTray && (
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', padding: '8px', borderRadius: '12px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {STATUS_STICKERS.map((stk) => {
                const active = stickers.some((s) => s.text === stk);
                return (
                  <button
                    key={stk}
                    type="button"
                    onClick={() => handleToggleSticker(stk)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      border: active ? '1px solid #7C3AED' : '1px solid rgba(255,255,255,0.1)',
                      background: active ? 'rgba(124, 58, 237, 0.22)' : 'rgba(255,255,255,0.04)',
                      color: '#FAFAFA',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {stk}
                  </button>
                );
              })}
            </div>
          )}

          {/* Caption Input */}
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={220}
            placeholder="Add a caption (optional)..."
            aria-label="Status caption"
            className="form-control"
            style={{ padding: '9px 13px', fontSize: '0.84rem', borderRadius: '12px' }}
          />

          {errorMsg && (
            <div style={{ fontSize: '0.78rem', color: '#F87171', fontWeight: 600 }}>
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer: Privacy Toggle (Friends Only / Everyone) + Post Status CTA */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '12px 14px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            background: '#09090B'
          }}
        >
          <button
            type="button"
            onClick={() => setPrivacy((p) => (p === 'friends' ? 'everyone' : 'friends'))}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '999px',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              background: 'rgba(255, 255, 255, 0.04)',
              color: '#E4E4E7',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            {privacy === 'friends' ? <Lock size={13} color="#A78BFA" /> : <Globe size={13} color="#34D399" />}
            <span>{privacy === 'friends' ? 'Friends Only' : 'Everyone'}</span>
          </button>

          <button
            type="button"
            disabled={isPosting}
            onClick={handlePost}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 18px',
              borderRadius: '999px',
              border: 'none',
              background: '#7C3AED',
              color: '#FFFFFF',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: isPosting ? 'not-allowed' : 'pointer',
              boxShadow: '0 6px 20px rgba(124, 58, 237, 0.35)'
            }}
          >
            {isPosting ? <Loader2 size={15} className="spin-icon" /> : <Send size={14} />}
            <span>{isPosting ? 'Posting...' : 'Post Status'}</span>
          </button>
        </div>

        {/* Song Picker Drawer (iTunes Search API) */}
        {showMusicDrawer && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: '#09090B',
              zIndex: 20,
              display: 'flex',
              flexDirection: 'column'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.94rem', color: '#FAFAFA' }}>
                <Music size={17} color="#A78BFA" />
                <span>Add Music (30s Preview)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopAudioPreview();
                  setShowMusicDrawer(false);
                }}
                aria-label="Close music picker"
                style={{ width: 32, height: 32, borderRadius: '50%', border: 'none', background: 'rgba(255,255,255,0.08)', color: '#FAFAFA', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSearchMusic} style={{ padding: '12px 14px', display: 'flex', gap: '8px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#71717A' }} />
                <input
                  type="text"
                  value={musicQuery}
                  onChange={(e) => setMusicQuery(e.target.value)}
                  placeholder="Search song or artist (e.g. Siti Nurhaliza, NIKI, SZA)..."
                  className="form-control"
                  style={{ padding: '9px 12px 9px 36px', borderRadius: '999px', fontSize: '0.84rem' }}
                  autoFocus
                />
              </div>
              <button type="submit" disabled={musicLoading} className="kk-btn kk-btn-primary" style={{ borderRadius: '999px' }}>
                {musicLoading ? <Loader2 size={14} className="spin-icon" /> : 'Search'}
              </button>
            </form>

            <div style={{ flex: 1, overflowY: 'auto', padding: '0 14px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {musicError && (
                <div style={{ padding: '12px', textAlign: 'center', fontSize: '0.8rem', color: '#A1A1AA' }}>
                  {musicError}
                </div>
              )}

              {!musicLoading && musicResults.length === 0 && !musicError && (
                <div style={{ padding: '32px 16px', textAlign: 'center', color: '#71717A', fontSize: '0.82rem' }}>
                  <Sparkles size={24} color="#7C3AED" style={{ marginBottom: '8px' }} />
                  <div>Search any track via iTunes to attach a 30s song clip to your status.</div>
                </div>
              )}

              {musicResults.map((song) => {
                const isPlaying = previewPlayingId === song.id;
                const isChosen = selectedSong?.id === song.id;
                return (
                  <div
                    key={song.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 10px',
                      borderRadius: '12px',
                      background: isChosen ? 'rgba(124, 58, 237, 0.16)' : 'rgba(255,255,255,0.03)',
                      border: isChosen ? '1px solid rgba(124, 58, 237, 0.45)' : '1px solid rgba(255,255,255,0.08)'
                    }}
                  >
                    <img
                      src={song.coverUrl}
                      alt={song.title}
                      style={{ width: 42, height: 42, borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#FAFAFA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {song.title}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#A1A1AA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {song.artist}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleSongPreview(song)}
                      aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        border: '1px solid rgba(255,255,255,0.14)',
                        background: isPlaying ? '#7C3AED' : 'rgba(255,255,255,0.06)',
                        color: '#FFFFFF',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAudioPreview();
                        setSelectedSong(song);
                        setShowMusicDrawer(false);
                      }}
                      className="kk-btn kk-btn-primary"
                      style={{ padding: '6px 10px', fontSize: '0.74rem' }}
                    >
                      {isChosen ? <Check size={13} /> : 'Use'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalMarkup, document.body);
  }
  return modalMarkup;
}
