import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import {
  X,
  Camera,
  Check,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Loader2,
  Upload,
  RotateCcw,
  AtSign,
  ShieldCheck,
  Image as ImageIcon,
  Palette,
  MessageCircle
} from 'lucide-react';
import UserAvatar from './UserAvatar';
import { AnimatedModal } from './AnimatedOverlay';
import {
  PRESET_AVATARS,
  SUPPORTED_CURRENCIES,
  validateAvatarFile,
  fileToDataUrl,
  saveFullUserProfile
} from '../services/profileService';
import { uploadProfileBannerImage } from '../services/statusService';
import {
  BANNER_PRESETS,
  PROFILE_ACCENT_COLORS,
  MAX_MOOD_NOTE_LENGTH,
  resolveBannerPreset,
  resolveAccentTheme
} from '../utils/profileCustomization';
import { normalizeHandle, validateUsernameFormat } from '../utils/safetyUtils';
import { PROFILE_ACHIEVEMENTS } from '../config/appConstants';

export default function ProfileModal({ isOpen, onClose }) {
  const { user } = useAuth();
  const isSavingRef = useRef(false);

  const handleGuardedClose = () => {
    if (!isSavingRef.current) {
      onClose();
    }
  };

  return (
    <AnimatedModal
      isOpen={isOpen}
      onClose={handleGuardedClose}
      contentClassName="modal-content profile-modal-container"
      ariaLabelledBy="profile-modal-title"
      mobileVariant="sheet"
    >
      <ProfileModalContent
        key={user?.id || 'profile-modal'}
        user={user}
        onClose={onClose}
        isSavingRef={isSavingRef}
      />
    </AnimatedModal>
  );
}

function ProfileModalContent({ user, onClose, isSavingRef }) {
  const { updateUserProfile } = useAuth();
  const { publicProfile, updateSocialProfile, isHandleAvailable } = useSocialWallet();
  const fileInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  // Form State initialized directly from user / publicProfile prop
  const [username, setUsername] = useState(() => publicProfile?.displayName || user?.username || '');
  const [handle, setHandle] = useState(() => publicProfile?.handle || user?.handle || normalizeHandle(user?.username || 'student', 'student', user?.id));
  const [bio, setBio] = useState(() => publicProfile?.bio || user?.bio || '');
  const [university, setUniversity] = useState(() => publicProfile?.university || user?.university || '');
  const [course, setCourse] = useState(() => publicProfile?.course || user?.course || '');
  const [bannerUrl, setBannerUrl] = useState(() => publicProfile?.bannerUrl || user?.bannerUrl || '');
  const [bannerPreset, setBannerPreset] = useState(() => publicProfile?.bannerPreset || user?.bannerPreset || 'onyx-mesh');
  const [accentColor, setAccentColor] = useState(() => publicProfile?.accentColor || user?.accentColor || '#7C3AED');
  const [moodNote, setMoodNote] = useState(() => publicProfile?.moodNote || user?.moodNote || '');
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [selectedAchievements, setSelectedAchievements] = useState(() =>
    Array.isArray(publicProfile?.achievements) ? publicProfile.achievements : ['early_adopter']
  );
  const [profileVisibility, setProfileVisibility] = useState(
    () => publicProfile?.privacySettings?.profileVisibility || 'public'
  );
  const [allowFriendRequests, setAllowFriendRequests] = useState(
    () => publicProfile?.privacySettings?.allowFriendRequests !== false
  );
  const [allowDiscovery, setAllowDiscovery] = useState(
    () => publicProfile?.privacySettings?.allowDiscovery !== false
  );
  const [monthlyBudget, setMonthlyBudget] = useState(() => user?.monthlyBudget ? String(user.monthlyBudget) : '');
  const [currency, setCurrency] = useState(() => user?.currency || 'RM');
  const [selectedAvatar, setSelectedAvatar] = useState(() => user?.avatar || publicProfile?.avatarId || 'preset-scholar');

  // UI state
  const [avatarTab, setAvatarTab] = useState('presets'); // 'presets' | 'upload'
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const toggleAchievement = (badgeId) => {
    setSelectedAchievements((prev) =>
      prev.includes(badgeId) ? prev.filter((id) => id !== badgeId) : [...prev, badgeId].slice(0, 5)
    );
  };

  useEffect(() => {
    if (isSavingRef) {
      isSavingRef.current = isSaving;
    }
  }, [isSaving, isSavingRef]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg('');
    const validation = validateAvatarFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error);
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      setSelectedAvatar(dataUrl);
      setSuccessMsg('Photo loaded for preview! Click "Save Changes" to apply.');
    } catch {
      setErrorMsg('Failed to process image file. Please try another image.');
    }
  };

  const handleSelectPreset = (presetId) => {
    setSelectedAvatar(presetId);
    setErrorMsg('');
  };

  const handleResetAvatar = () => {
    setSelectedAvatar('preset-scholar');
    setErrorMsg('');
  };

  const handleBannerUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setIsUploadingBanner(true);
    try {
      const uploadedUrl = await uploadProfileBannerImage(user?.id || 'local_user', file);
      setBannerUrl(uploadedUrl);
      setSuccessMsg('Cover banner uploaded! Click "Save Changes" to apply.');
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to upload cover banner.');
    } finally {
      setIsUploadingBanner(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim()) {
      setErrorMsg('Please enter your full or display name.');
      return;
    }

    const handleCheck = validateUsernameFormat(handle || username, user?.id);
    if (!handleCheck.valid) {
      setErrorMsg(handleCheck.error);
      return;
    }
    const cleanHandle = handleCheck.normalized;
    if (isHandleAvailable && !isHandleAvailable(cleanHandle)) {
      setErrorMsg(`@${cleanHandle} is already taken. Please choose another username.`);
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    const privacySettings = {
      profileVisibility,
      allowFriendRequests,
      allowDiscovery
    };

    const cleanMoodNote = moodNote.trim().slice(0, MAX_MOOD_NOTE_LENGTH);

    const profileData = {
      username: username.trim(),
      displayName: username.trim(),
      handle: cleanHandle,
      bio: bio.trim(),
      university: university.trim(),
      course: course.trim(),
      bannerUrl: bannerUrl || null,
      bannerPreset: bannerPreset || 'onyx-mesh',
      accentColor: accentColor || '#7C3AED',
      moodNote: cleanMoodNote,
      achievements: selectedAchievements,
      privacySettings,
      monthlyBudget: monthlyBudget ? Math.max(0, Number(monthlyBudget)) : 0,
      currency,
      avatar: selectedAvatar
    };

    try {
      // 1. Update public social profile (validates unique @handle and strips financial data)
      if (updateSocialProfile) {
        await updateSocialProfile({
          displayName: username.trim(),
          handle: cleanHandle,
          bio: bio.trim(),
          university: university.trim(),
          course: course.trim(),
          bannerUrl: bannerUrl || null,
          bannerPreset: bannerPreset || 'onyx-mesh',
          accentColor: accentColor || '#7C3AED',
          moodNote: cleanMoodNote,
          achievements: selectedAchievements,
          privacySettings,
          avatarId: selectedAvatar
        });
      }

      // 2. Optimistic update to global React context so header & dashboard reflect immediately
      if (updateUserProfile) {
        updateUserProfile(profileData);
      }

      // 3. Persist to Firestore & sync with Firebase Auth
      await saveFullUserProfile(user?.id, profileData);

      setSuccessMsg('Profile & public @username updated! ✨');
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'color-mix(in srgb, var(--primary) 20%, transparent)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Sparkles size={20} />
            </div>
            <div>
              <h3 id="profile-modal-title" style={{ fontFamily: 'Plus Jakarta Sans', fontSize: '1.2rem', fontWeight: 800 }}>
                Student Social Profile &amp; Customization
              </h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Customize your display name, unique @username, avatar, bio, and campus details
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn btn-secondary btn-icon"
            disabled={isSaving}
            aria-label="Close profile modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Feedback Messages */}
        {errorMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--expense-bg)',
            color: 'var(--expense)',
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: '1rem'
          }}>
            <AlertTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--income-bg)',
            color: 'var(--income)',
            fontSize: '0.82rem',
            fontWeight: 600,
            marginBottom: '1rem'
          }}>
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Live Profile Card Preview with Full-Bleed Banner, Overlapping Avatar & Mood Note */}
          {(() => {
            const activePreset = resolveBannerPreset(bannerPreset);
            const accent = resolveAccentTheme(accentColor);
            return (
              <div
                data-tour="profile-avatar-preview"
                style={{
                  borderRadius: '18px',
                  overflow: 'hidden',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  background: '#09090B',
                  marginBottom: '1.35rem'
                }}
              >
                {/* Cover Banner Preview */}
                <div
                  style={{
                    position: 'relative',
                    height: '112px',
                    width: '100%',
                    background: bannerUrl ? `url(${bannerUrl}) center/cover no-repeat` : activePreset.background,
                    backgroundSize: bannerUrl ? 'cover' : (activePreset.backgroundSize || 'cover')
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'linear-gradient(180deg, rgba(9,9,11,0.08) 0%, rgba(9,9,11,0.92) 100%)'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => bannerInputRef.current?.click()}
                    disabled={isUploadingBanner}
                    style={{
                      position: 'absolute',
                      top: 10,
                      right: 10,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '5px 10px',
                      borderRadius: '999px',
                      border: '1px solid rgba(255, 255, 255, 0.16)',
                      background: 'rgba(9, 9, 11, 0.72)',
                      backdropFilter: 'blur(8px)',
                      color: '#FAFAFA',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {isUploadingBanner ? <Loader2 size={13} className="spin-icon" /> : <ImageIcon size={13} />}
                    <span>{isUploadingBanner ? 'Uploading...' : 'Change Banner'}</span>
                  </button>
                </div>

                {/* Overlapping Avatar + Floating Mood Bubble */}
                <div style={{ padding: '0 1rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                  <div style={{ position: 'relative', marginTop: '-42px', marginBottom: '0.55rem' }}>
                    {moodNote.trim() && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 'calc(100% + 6px)',
                          left: 0,
                          maxWidth: '210px',
                          padding: '4px 10px',
                          borderRadius: '14px 14px 14px 4px',
                          background: 'rgba(24, 24, 27, 0.94)',
                          border: `1px solid ${accent.border}`,
                          color: '#FAFAFA',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.45)'
                        }}
                      >
                        {moodNote.trim()}
                      </div>
                    )}
                    <div
                      style={{
                        borderRadius: '50%',
                        padding: '3px',
                        background: accent.hex,
                        border: '4px solid #09090B',
                        display: 'inline-flex'
                      }}
                    >
                      <UserAvatar
                        avatar={selectedAvatar}
                        name={username || user?.username || 'Student'}
                        size={74}
                        showBorder={false}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarTab('upload');
                        fileInputRef.current?.click();
                      }}
                      className="btn-icon"
                      title="Upload Photo"
                      aria-label="Upload custom photo"
                      style={{
                        position: 'absolute',
                        bottom: 2,
                        right: 0,
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: accent.hex,
                        color: '#FFFFFF',
                        border: '2px solid #09090B',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Camera size={13} />
                    </button>
                  </div>

                  <div style={{ fontWeight: 800, fontSize: '1.08rem', color: '#FAFAFA', fontFamily: 'Plus Jakarta Sans' }}>
                    {username || 'Student Name'}
                  </div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: accent.text, marginTop: '0.1rem' }}>
                    @{normalizeHandle(handle || username || 'student')}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#A1A1AA', marginTop: '0.18rem' }}>
                    {bio ? `"${bio}"` : (university || 'Campus Student')}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Cover Banner Presets & Upload */}
          <div style={{ marginBottom: '1.35rem' }}>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleBannerUpload}
              style={{ display: 'none' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem' }}>
              <label className="form-label" style={{ marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <ImageIcon size={14} color="var(--primary)" />
                <span>Cover Banner</span>
              </label>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                {bannerUrl && (
                  <button
                    type="button"
                    onClick={() => setBannerUrl('')}
                    className="btn btn-secondary btn-sm"
                    style={{ minHeight: '28px', padding: '0.2rem 0.55rem', fontSize: '0.72rem' }}
                  >
                    Use Preset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={isUploadingBanner}
                  className="btn btn-secondary btn-sm"
                  style={{ minHeight: '28px', padding: '0.2rem 0.6rem', fontSize: '0.72rem' }}
                >
                  <Upload size={12} />
                  <span>Upload</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.5rem' }}>
              {BANNER_PRESETS.map((preset) => {
                const isSelected = !bannerUrl && bannerPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setBannerUrl('');
                      setBannerPreset(preset.id);
                    }}
                    style={{
                      position: 'relative',
                      height: '46px',
                      borderRadius: '10px',
                      border: isSelected ? '2px solid #7C3AED' : '1px solid rgba(255, 255, 255, 0.12)',
                      background: preset.background,
                      backgroundSize: preset.backgroundSize || 'cover',
                      cursor: 'pointer',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'flex-end',
                      padding: '4px 7px'
                    }}
                    title={preset.label}
                  >
                    <span
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        color: '#FAFAFA',
                        textShadow: '0 1px 4px rgba(0,0,0,0.85)'
                      }}
                    >
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Accent Color & Short Mood / Note Bubble */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '0.9rem', marginBottom: '1.35rem' }}>
            <div>
              <label className="form-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Palette size={14} color="var(--primary)" />
                <span>Profile Accent Color</span>
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                {PROFILE_ACCENT_COLORS.map((swatch) => {
                  const isActive = accentColor?.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => setAccentColor(swatch.hex)}
                      aria-label={`Select ${swatch.label} accent color`}
                      title={swatch.label}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 10px',
                        borderRadius: '999px',
                        border: isActive ? `1.5px solid ${swatch.hex}` : '1px solid rgba(255, 255, 255, 0.1)',
                        background: isActive ? swatch.soft : 'rgba(255, 255, 255, 0.03)',
                        color: isActive ? swatch.text : 'var(--text-secondary)',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      <span
                        style={{
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: swatch.hex,
                          flexShrink: 0
                        }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label className="form-label" htmlFor="profile-mood-note" style={{ marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <MessageCircle size={14} color="var(--primary)" />
                  <span>Mood / Note Bubble (Optional)</span>
                </label>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  {moodNote.length}/{MAX_MOOD_NOTE_LENGTH}
                </span>
              </div>
              <input
                id="profile-mood-note"
                type="text"
                className="form-control"
                maxLength={MAX_MOOD_NOTE_LENGTH}
                placeholder="e.g. Grinding FYP ☕, Looking for mamak buddies..."
                value={moodNote}
                onChange={(e) => setMoodNote(e.target.value)}
              />
            </div>
          </div>

          {/* Avatar Selector Switcher */}
          <div data-tour="profile-avatar-presets" style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
              <label className="form-label" style={{ marginBottom: 0 }}>
                Choose Your Avatar
              </label>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => setAvatarTab('presets')}
                  className={`btn btn-sm ${avatarTab === 'presets' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ minHeight: '32px', padding: '0.25rem 0.65rem', fontSize: '0.78rem' }}
                >
                  Presets
                </button>
                <button
                  type="button"
                  onClick={() => setAvatarTab('upload')}
                  className={`btn btn-sm ${avatarTab === 'upload' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ minHeight: '32px', padding: '0.25rem 0.65rem', fontSize: '0.78rem' }}
                >
                  Upload Photo
                </button>
              </div>
            </div>

            {/* Presets Grid */}
            {avatarTab === 'presets' && (
              <div className="preset-avatars-grid">
                {PRESET_AVATARS.map((preset) => {
                  const isSelected = selectedAvatar === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className={`preset-avatar-btn ${isSelected ? 'selected' : ''}`}
                      title={preset.label}
                      aria-label={`Select ${preset.label} avatar preset`}
                    >
                      <UserAvatar avatar={preset.id} size={42} showBorder={false} />
                      <span className="preset-avatar-label">{preset.label}</span>
                      {isSelected && (
                        <span className="preset-check-badge">
                          <Check size={11} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom Photo Upload Box */}
            {avatarTab === 'upload' && (
              <div style={{
                padding: '1.25rem',
                background: 'var(--bg-card-subtle)',
                borderRadius: 'var(--radius-md)',
                border: '1px dashed var(--border-light)',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.75rem'
              }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  style={{ display: 'none' }}
                />

                <div style={{ fontSize: '0.85rem', color: 'var(--text-main)', fontWeight: 600 }}>
                  Upload a personal picture or student ID avatar
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  PNG, JPG, WebP, or GIF (Maximum file size: 2MB)
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn btn-secondary btn-sm"
                    style={{ minHeight: '40px' }}
                  >
                    <Upload size={15} /> Select Photo File
                  </button>

                  {selectedAvatar?.startsWith('data:image') && (
                    <button
                      type="button"
                      onClick={handleResetAvatar}
                      className="btn btn-secondary btn-sm"
                      style={{ minHeight: '40px' }}
                      title="Revert to preset"
                    >
                      <RotateCcw size={14} /> Revert
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Form Fields */}
          <div className="profile-form-grid-2" data-tour="profile-fields">
            <div className="form-group">
              <label className="form-label" htmlFor="profile-username">
                Full / Display Name *
              </label>
              <input
                id="profile-username"
                type="text"
                className="form-control"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. Airil Asyraff"
                required
                maxLength={50}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-handle">
                <AtSign size={13} style={{ verticalAlign: 'middle' }} /> Unique @username *
              </label>
              <input
                id="profile-handle"
                type="text"
                className="form-control"
                value={handle}
                onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                placeholder="e.g. airil_um"
                required
                maxLength={24}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="profile-bio">
              Short Bio / Campus Motto
            </label>
            <input
              id="profile-bio"
              type="text"
              className="form-control"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="e.g. CS Student | Spot Jimat hunter & coffee lover"
              maxLength={140}
            />
          </div>

          <div className="profile-form-grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="profile-university">
                University / Campus Institution
              </label>
              <input
                id="profile-university"
                type="text"
                className="form-control"
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="e.g. Universiti Malaya (UM)"
                maxLength={60}
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-course">
                Course / Programme (Optional)
              </label>
              <input
                id="profile-course"
                type="text"
                className="form-control"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                placeholder="e.g. BSc Computer Science"
                maxLength={80}
              />
            </div>
          </div>

          {/* Optional Student Achievements */}
          <div className="form-group" style={{ marginBottom: '1rem' }}>
            <label className="form-label">
              Profile Achievements &amp; Badges (Optional)
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {PROFILE_ACHIEVEMENTS.map((ach) => {
                const active = selectedAchievements.includes(ach.id);
                return (
                  <button
                    key={ach.id}
                    type="button"
                    onClick={() => toggleAchievement(ach.id)}
                    style={{
                      padding: '0.32rem 0.65rem',
                      borderRadius: '999px',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: active ? '1px solid var(--primary)' : '1px solid var(--border-light)',
                      background: active ? 'color-mix(in srgb, var(--primary) 20%, transparent)' : 'var(--bg-card-subtle)',
                      color: active ? 'var(--text-main)' : 'var(--text-muted)'
                    }}
                    title={ach.description}
                  >
                    {active ? '✓ ' : '+ '}{ach.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Connect Privacy Controls */}
          <div style={{
            padding: '0.85rem 1rem',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-light)',
            marginBottom: '1rem'
          }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem' }}>
              KampusKash Connect Privacy Settings
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.55rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label htmlFor="profile-visibility-select" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Profile Visibility
                </label>
                <select
                  id="profile-visibility-select"
                  className="form-control"
                  style={{ width: 'auto', minWidth: '140px', maxWidth: '100%', padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                  value={profileVisibility}
                  onChange={(e) => setProfileVisibility(e.target.value)}
                >
                  <option value="public">Public (All Students)</option>
                  <option value="friends">Friends Only</option>
                </select>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.78rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <span>Allow incoming friend requests</span>
                <input
                  type="checkbox"
                  checked={allowFriendRequests}
                  onChange={(e) => setAllowFriendRequests(e.target.checked)}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.78rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <span>Allow profile in public search &amp; discovery</span>
                <input
                  type="checkbox"
                  checked={allowDiscovery}
                  onChange={(e) => setAllowDiscovery(e.target.checked)}
                />
              </label>
            </div>
          </div>

          <div className="profile-form-grid-2">
            <div className="form-group">
              <label className="form-label" htmlFor="profile-budget">
                Private Monthly Budget ({currency})
              </label>
              <input
                id="profile-budget"
                type="number"
                min="0"
                step="0.01"
                className="form-control"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                placeholder="e.g. 800"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="profile-currency">
                Default Currency
              </label>
              <select
                id="profile-currency"
                className="form-control"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((cur) => (
                  <option key={cur.code} value={cur.code}>
                    {cur.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 0.85rem',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-card-subtle)',
            border: '1px solid var(--border-light)',
            fontSize: '0.76rem',
            color: 'var(--text-muted)',
            marginTop: '0.5rem'
          }}>
            <ShieldCheck size={15} color="var(--primary)" />
            <span>
              <strong>Financial Privacy:</strong> Your budget target, balances, tracker transactions, and wallet history are private and never shown on your public profile.
            </span>
          </div>

          {/* Modal Actions */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            marginTop: '1.5rem',
            paddingTop: '1rem',
            borderTop: '1px solid var(--border-light)'
          }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary"
              disabled={isSaving}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSaving}
              style={{ minWidth: '140px' }}
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="spin-animation" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Check size={16} />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </form>

      <style>{`
        .profile-modal-container {
          max-width: 540px;
          max-height: 90vh;
          overflow-y: auto;
          box-sizing: border-box;
        }

        .preset-avatars-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 0.65rem;
        }

        .preset-avatar-btn {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.35rem;
          padding: 0.65rem 0.35rem;
          background: var(--bg-card-subtle);
          border: 1.5px solid var(--border-light);
          border-radius: var(--radius-md);
          cursor: pointer;
          transition: transform 150ms var(--ease-snappy, cubic-bezier(0.22, 1, 0.36, 1)), opacity 150ms ease, border-color 150ms ease, background-color 150ms ease;
          color: var(--text-main);
          min-height: 76px;
        }

        .preset-avatar-btn:hover {
          background: color-mix(in srgb, var(--primary) 15%, transparent);
          border-color: var(--primary);
          transform: translateY(-1px);
        }

        .preset-avatar-btn.selected {
          border-color: var(--primary);
          background: color-mix(in srgb, var(--primary) 25%, transparent);
          box-shadow: 0 0 0 2px var(--primary);
        }

        .preset-avatar-label {
          font-size: 0.72rem;
          font-weight: 600;
          color: var(--text-main);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
        }

        .preset-check-badge {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: var(--primary);
          color: var(--text-on-primary, #FFFFFF);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .profile-form-grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
        }

        @media (max-width: 600px) {
          .profile-form-grid-2 {
            grid-template-columns: 1fr;
            gap: 0.75rem;
          }
        }

        .spin-animation {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        @media (max-width: 480px) {
          .profile-modal-container {
            padding: 1.25rem 1rem;
          }
          .preset-avatars-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 0.5rem;
          }
        }
      `}</style>
    </>
  );
}
