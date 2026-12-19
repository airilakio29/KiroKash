import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  auth, 
  browserPopupRedirectResolver,
  onAuthStateChanged,
  getRedirectResult,
  linkWithCredential,
  OAuthProvider,
  isFirebaseConfigured
} from '../firebaseAuth';
import { loadSavedTheme } from '../utils/themeEngine';
import {
  formatFirebaseUser,
  loginWithEmail,
  registerWithEmail,
  loginWithGoogle as authLoginWithGoogle,
  loginWithMicrosoft as authLoginWithMicrosoft,
  sendPasswordReset,
  logoutUser
} from '../services/authService';

let profileServicePromise = null;
function loadProfileService() {
  if (!profileServicePromise) {
    profileServicePromise = import('../services/profileService');
  }
  return profileServicePromise;
}

const AuthContext = createContext();

export const STORAGE_KEY_AUTH_HINT = 'kampuskash_auth_hint';
const STORAGE_KEY_USER = 'student_tracker_user';
const LEGACY_KEYS = [
  'student_tracker_auth_state'
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const authHint = localStorage.getItem(STORAGE_KEY_AUTH_HINT);
        if ((params.get('demo') === 'true' || params.get('demo') === '1' || window.location.hash === '#demo') && authHint !== 'in') {
          const demoUser = {
            id: 'demo-student',
            username: 'Demo Student',
            name: 'Demo Student',
            handle: 'demo_student',
            email: 'demo@kampuskash.com',
            university: 'Universiti Malaya (UM)',
            avatar: '🎓',
            avatarId: 'cat',
            isDemoUser: true,
            currency: 'RM',
            isFirebaseUser: false
          };
          localStorage.setItem('kampuskash_is_demo', 'true');
          localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
          localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(demoUser));
          return demoUser;
        }
      }
      const saved = localStorage.getItem(STORAGE_KEY_USER);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.isDemoUser) return parsed;
      }
    } catch {}
    return null;
  });

  const [isAuthResolved, setIsAuthResolved] = useState(() => {
    if (!isFirebaseConfigured) return true;
    try {
      const authHint = localStorage.getItem(STORAGE_KEY_AUTH_HINT);
      const redirectPending = sessionStorage.getItem('kampuskash_redirect_pending');
      // For fresh unauthenticated visitors, paint LandingPage immediately while onAuthStateChanged verifies in background
      if (authHint !== 'in' && !redirectPending) return true;
    } catch {}
    return false;
  });
  const [pendingLinkCredential, setPendingLinkCredential] = useState(null);
  const [redirectError, setRedirectError] = useState(null);
  const pendingLinkRef = useRef(null);
  const linkingInFlightRef = useRef(false);

  const updatePendingLinkCredential = useCallback((val) => {
    pendingLinkRef.current = val;
    setPendingLinkCredential(val);
  }, []);

  const linkPendingCredentialIfAny = useCallback(async (firebaseUser) => {
    const pending = pendingLinkRef.current;
    if (!pending?.credential || !firebaseUser || linkingInFlightRef.current) {
      return false;
    }
    linkingInFlightRef.current = true;
    try {
      await linkWithCredential(firebaseUser, pending.credential);
      updatePendingLinkCredential(null);
      setRedirectError(null);
      return true;
    } catch (err) {
      console.warn('Credential linking failed:', err);
      return false;
    } finally {
      linkingInFlightRef.current = false;
    }
  }, [updatePendingLinkCredential]);

  // Initialize theme on app load
  useEffect(() => {
    loadSavedTheme();
  }, []);

  // Purge any session left over from old scheme if not demo user
  useEffect(() => {
    try {
      const isDemo = localStorage.getItem('kampuskash_is_demo');
      if (!isDemo) {
        LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
      }
    } catch (e) {
      console.error('Failed to clear legacy auth state', e);
    }
  }, []);

  // Handle redirect result (Microsoft & Google redirects) and onAuthStateChanged
  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setIsAuthResolved(true);
      return;
    }

    let isMounted = true;

    async function initAuthFlow() {
      // 1. Only invoke getRedirectResult when returning from an explicit OAuth redirect
      //    so normal visits never inject Google's gapi iframe / apis.google.com scripts.
      let hasPendingRedirect = false;
      try {
        hasPendingRedirect = Boolean(sessionStorage.getItem('kampuskash_redirect_pending'));
      } catch {}

      if (hasPendingRedirect) {
        try {
          const redirectResult = await getRedirectResult(auth, browserPopupRedirectResolver);
          sessionStorage.removeItem('kampuskash_redirect_pending');
          if (redirectResult && redirectResult.user && isMounted) {
            localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
            const baseUser = formatFirebaseUser(redirectResult.user);
            setUser(baseUser);
          }
        } catch (err) {
          sessionStorage.removeItem('kampuskash_redirect_pending');
          console.warn('Firebase redirect auth error:', err);
          if (err.code === 'auth/account-exists-with-different-credential') {
            try {
              const cred = OAuthProvider.credentialFromError(err);
              const email = err.customData?.email || err.email;
              if (isMounted) {
                updatePendingLinkCredential({ credential: cred, email });
                setRedirectError({
                  code: err.code,
                  message: 'An account with this email already exists using a different sign in method. Please sign in with your original method, and we will link your Microsoft account.',
                  email
                });
              }
            } catch (_e) {}
          } else if (err.code !== 'auth/popup-closed-by-user' && isMounted) {
            setRedirectError({ code: err.code, message: err.message });
          }
        }
      }

      // 2. Listen to onAuthStateChanged
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        if (!isMounted) return;
        // If user switched to a Pitch Mode demo account, don't overwrite unless signing out
        const isPitchSwitch = localStorage.getItem('kk_pitch_switched_account') === 'true';
        if (firebaseUser && !isPitchSwitch) {
          localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
          const baseUser = formatFirebaseUser(firebaseUser);
          setUser(prev => {
            if (!prev || prev.id !== baseUser.id) return baseUser;
            return {
              ...baseUser,
              ...prev,
              id: baseUser.id,
              email: baseUser.email || prev.email,
              username: (prev.username && prev.username !== 'Student') ? prev.username : baseUser.username,
              university: (prev.university && prev.university !== 'Campus Student') ? prev.university : baseUser.university,
              avatar: prev.avatar || baseUser.avatar,
              isFirebaseUser: true,
              isDemoUser: false
            };
          });

          await linkPendingCredentialIfAny(firebaseUser);

          try {
            const { fetchUserProfile } = await loadProfileService();
            const cloudProfile = await fetchUserProfile(firebaseUser.uid);
            if (cloudProfile && isMounted) {
              // Never trust client-writable isAdmin/role fields from Firestore documents
              const { isAdmin: _ignoredAdmin, role: _ignoredRole, roles: _ignoredRoles, ...safeCloudProfile } = cloudProfile;
              setUser(prev => prev ? ({
                ...prev,
                ...safeCloudProfile,
                username: safeCloudProfile.username || prev.username,
                university: safeCloudProfile.university || prev.university,
                avatar: safeCloudProfile.avatar || prev.avatar
              }) : null);
            }
          } catch (err) {
            console.warn('Failed to load cloud profile on auth state change', err);
          }
        } else if (!firebaseUser) {
          const isDemo = localStorage.getItem('kampuskash_is_demo');
          if (!isDemo) {
            localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'out');
            setUser(null);
          }
        }
        setIsAuthResolved(true);
      });

      return unsubscribe;
    }

    const unsubPromise = initAuthFlow();

    return () => {
      isMounted = false;
      unsubPromise.then(unsub => {
        if (typeof unsub === 'function') unsub();
      });
    };
  }, [linkPendingCredentialIfAny, updatePendingLinkCredential]);

  // Cache the resolved profile
  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
      }
    } catch (e) {
      console.error('Failed to save user state', e);
    }
  }, [user]);

  const loginWithFirebase = async (email, password) => {
    const res = await loginWithEmail(email, password);
    if (res.success) {
      localStorage.removeItem('kampuskash_is_demo');
      localStorage.removeItem('kk_pitch_switched_account');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      setUser(res.user);
      if (auth.currentUser) {
        await linkPendingCredentialIfAny(auth.currentUser);
      }
      try {
        const { fetchUserProfile } = await loadProfileService();
        const cloudProfile = await fetchUserProfile(res.user.id);
        if (cloudProfile) {
          const { isAdmin: _ignoredAdmin, role: _ignoredRole, roles: _ignoredRoles, ...safeCloudProfile } = cloudProfile;
          setUser(prev => prev ? ({ ...prev, ...safeCloudProfile }) : null);
        }
      } catch (err) {
        console.warn('Failed to fetch cloud profile post-login', err);
      }
    }
    return res;
  };

  const signupWithFirebase = async (email, password, displayName, university) => {
    const res = await registerWithEmail(email, password, displayName, university);
    if (res.success) {
      localStorage.removeItem('kampuskash_is_demo');
      localStorage.removeItem('kk_pitch_switched_account');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      setUser(res.user);
      // Persist signup profile (displayName + university) immediately to Firestore so it is not lost in onAuthStateChanged race
      try {
        const { saveFullUserProfile } = await loadProfileService();
        await saveFullUserProfile(res.user.id, {
          username: res.user.username,
          university: res.user.university,
          email: res.user.email,
          currency: res.user.currency || 'RM'
        });
      } catch (profileErr) {
        console.warn('Initial signup profile persist warning:', profileErr);
      }
      if (auth.currentUser) {
        await linkPendingCredentialIfAny(auth.currentUser);
      }
    }
    return res;
  };

  const loginWithGoogle = async () => {
    const res = await authLoginWithGoogle();
    if (res.success && res.user) {
      localStorage.removeItem('kampuskash_is_demo');
      localStorage.removeItem('kk_pitch_switched_account');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      setUser(res.user);
      if (auth.currentUser) {
        await linkPendingCredentialIfAny(auth.currentUser);
      }
      try {
        const { fetchUserProfile } = await loadProfileService();
        const cloudProfile = await fetchUserProfile(res.user.id);
        if (cloudProfile) {
          const { isAdmin: _ignoredAdmin, role: _ignoredRole, roles: _ignoredRoles, ...safeCloudProfile } = cloudProfile;
          setUser(prev => prev ? ({ ...prev, ...safeCloudProfile }) : null);
        }
      } catch (err) {
        console.warn('Failed to fetch cloud profile post-Google login', err);
      }
    }
    return res;
  };

  const signInWithMicrosoft = async () => {
    const res = await authLoginWithMicrosoft();
    if (res.success && res.user) {
      localStorage.removeItem('kampuskash_is_demo');
      localStorage.removeItem('kk_pitch_switched_account');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      setUser(res.user);
      try {
        const { fetchUserProfile } = await loadProfileService();
        const cloudProfile = await fetchUserProfile(res.user.id);
        if (cloudProfile) {
          const { isAdmin: _ignoredAdmin, role: _ignoredRole, roles: _ignoredRoles, ...safeCloudProfile } = cloudProfile;
          setUser(prev => prev ? ({ ...prev, ...safeCloudProfile }) : null);
        }
      } catch (err) {
        console.warn('Failed to fetch cloud profile post-Microsoft login', err);
      }
    } else if (res.code === 'auth/account-exists-with-different-credential') {
      updatePendingLinkCredential({ credential: res.credential, email: res.email });
    }
    return res;
  };

  const loginAsDemo = useCallback(() => {
    const demoUser = {
      id: 'demo-student',
      username: 'Demo Student',
      name: 'Demo Student',
      handle: 'demo_student',
      email: 'demo@kampuskash.com',
      university: 'Universiti Malaya (UM)',
      avatar: '🎓',
      avatarId: 'cat',
      isDemoUser: true,
      currency: 'RM',
      isFirebaseUser: false
    };
    try {
      localStorage.setItem('kampuskash_is_demo', 'true');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(demoUser));
    } catch {}
    setUser(demoUser);
    return { success: true, user: demoUser };
  }, []);

  /**
   * Switches the active session between Pitch Mode demo accounts (e.g., @aiman_utp and @sarah_um)
   * so the presenter can record a live transfer between two student accounts in one recording.
   */
  const switchPitchAccount = useCallback((targetDemoUserId, providedProfile = null) => {
    const fallbackProfiles = [
      {
        id: 'demo-student-aiman',
        displayName: 'Aiman Hafiz',
        handle: 'aiman_utp',
        university: 'Universiti Teknologi PETRONAS (UTP)',
        bio: 'Software Eng student @ UTP',
        avatarId: 'preset-scholar'
      },
      {
        id: 'demo-student-sarah',
        displayName: 'Sarah Nabila',
        handle: 'sarah_um',
        university: 'Universiti Malaya (UM)',
        bio: 'Computer Science @ UM',
        avatarId: 'preset-boba'
      }
    ];
    const target =
      providedProfile ||
      fallbackProfiles.find((u) => u.id === targetDemoUserId) ||
      fallbackProfiles[0];
    if (!target) return null;

    const pitchUser = {
      id: target.id,
      username: target.displayName,
      name: target.displayName,
      displayName: target.displayName,
      handle: target.handle,
      email: `${target.handle}@kampuskash.demo`,
      university: target.university,
      bio: target.bio,
      avatar: target.avatarId || 'cat',
      avatarId: target.avatarId || 'cat',
      isDemoUser: true,
      isPitchDemo: true,
      currency: 'RM',
      isFirebaseUser: false
    };

    try {
      localStorage.setItem('kampuskash_is_demo', 'true');
      localStorage.setItem('kk_pitch_switched_account', 'true');
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'in');
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(pitchUser));
      // Ensure onboarding & tutorial are marked complete for the pitch demo account
      localStorage.setItem(`kampuskash_onboarding_completed_${pitchUser.id}`, 'true');
      localStorage.setItem(`kampuskash_onboarding_step_${pitchUser.id}`, 'completed');
      localStorage.setItem(`kampuskash_tutorial_completed_${pitchUser.id}`, 'true');
    } catch {}

    setUser(pitchUser);
    return pitchUser;
  }, []);

  const resetPasswordWithFirebase = async (email) => {
    return await sendPasswordReset(email);
  };

  const logout = async () => {
    try {
      // Always sign out Firebase Auth if a live Firebase session exists (even after Pitch Mode account switch)
      if (!user?.isDemoUser || auth?.currentUser) {
        await logoutUser();
      }
    } catch (e) {
      console.error('Firebase signout failed', e);
    }
    setUser(null);
    try {
      const PRESERVED_THEME_KEYS = new Set([
        'kampuskash_theme_mode',
        'student_tracker_theme_customization',
        'kampuskash_theme_boot'
      ]);
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || PRESERVED_THEME_KEYS.has(k)) continue;
        if (
          k.startsWith('student_tracker_') ||
          k.startsWith('kampuskash_') ||
          k.startsWith('kk_')
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(STORAGE_KEY_AUTH_HINT, 'out');
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.clear();
      }
    } catch (e) {
      console.error('Failed to clear user cache', e);
    }
    try {
      const basePath = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
      window.history.replaceState({ signedOut: true }, document.title, basePath || '/');
    } catch (e) {
      console.error('Failed to reset path on logout', e);
    }
  };

  const updateUserProfile = useCallback((newDetails) => {
    setUser(prev => {
      if (!prev) return null;
      const updated = {
        ...prev,
        ...newDetails,
        username: newDetails.username || newDetails.displayName || prev.username,
        name: newDetails.username || newDetails.displayName || prev.name || prev.username,
        handle: newDetails.handle || prev.handle,
        avatar: newDetails.avatar || newDetails.avatarId || prev.avatar
      };
      try {
        localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to save user cache', e);
      }
      return updated;
    });
  }, []);

  const saveProfile = useCallback(async (profileData) => {
    if (!user?.id) return { success: false, error: 'No user authenticated.' };
    updateUserProfile(profileData);
    if (user.isDemoUser) {
      return { success: true };
    }
    const { saveFullUserProfile } = await loadProfileService();
    return await saveFullUserProfile(user.id, profileData);
  }, [user, updateUserProfile]);

  const clearRedirectError = useCallback(() => {
    setRedirectError(null);
  }, []);

  const value = useMemo(() => ({
    user,
    isAuthenticated: Boolean(user),
    isAuthResolved,
    isFirebaseConfigured,
    loginWithFirebase,
    signupWithFirebase,
    loginWithGoogle,
    signInWithMicrosoft,
    loginWithMicrosoft: signInWithMicrosoft,
    pendingLinkCredential,
    redirectError,
    clearRedirectError,
    loginAsDemo,
    switchPitchAccount,
    resetPasswordWithFirebase,
    logout,
    updateUserProfile,
    saveProfile
  }), [
    user,
    isAuthResolved,
    pendingLinkCredential,
    redirectError,
    clearRedirectError,
    updateUserProfile,
    saveProfile,
    loginAsDemo,
    switchPitchAccount
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
