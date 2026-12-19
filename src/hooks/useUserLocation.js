import { useState, useEffect, useRef, useCallback } from 'react';

export const LOCATION_DENIED_MESSAGE = 'Turn on location to see where you are.';

export const WATCH_OPTIONS = {
  enableHighAccuracy: true,
  maximumAge: 10000,
  timeout: 15000
};

const FALLBACK_WATCH_OPTIONS = {
  enableHighAccuracy: false,
  maximumAge: 30000,
  timeout: 15000
};

/**
 * Geolocation is only available on HTTPS or localhost (secure contexts).
 * Returns true in non-browser/SSR test contexts or valid secure origins.
 */
export function isSecureGeolocationContext(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return true;
  if (typeof win.isSecureContext === 'boolean') return win.isSecureContext;
  const loc = win.location;
  if (!loc) return true;
  const host = String(loc.hostname || '').toLowerCase();
  return (
    loc.protocol === 'https:' ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]'
  );
}

export function formatLocationErrorMessage(err) {
  if (!err) return LOCATION_DENIED_MESSAGE;
  if (err.code === 0 || err.code === 1 || err.code === 2 || err.code === 3) {
    return LOCATION_DENIED_MESSAGE;
  }
  return LOCATION_DENIED_MESSAGE;
}

/**
 * Queries navigator.permissions for 'geolocation' where supported (Chrome, Edge,
 * Firefox, Android Chrome; gracefully returns 'unsupported' on Safari if unavailable).
 */
export async function queryGeolocationPermission(
  permissions = typeof navigator !== 'undefined' ? navigator.permissions : null
) {
  if (!permissions || typeof permissions.query !== 'function') {
    return { state: 'unsupported', statusObj: null };
  }
  try {
    const statusObj = await permissions.query({ name: 'geolocation' });
    return { state: statusObj?.state || 'prompt', statusObj };
  } catch {
    return { state: 'unsupported', statusObj: null };
  }
}

function normalizePosition(pos) {
  if (!pos?.coords) return null;
  const { latitude, longitude, accuracy, heading } = pos.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return {
    latitude,
    longitude,
    accuracy: Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 25,
    heading: Number.isFinite(heading) ? heading : null,
    timestamp: pos.timestamp || Date.now()
  };
}

/**
 * Pure helper to start a high-accuracy geolocation watch and return a cleanup function.
 * Separated for direct unit testing and guaranteed clearWatch cleanup when leaving the map.
 */
export function startLocationWatch({
  geolocation,
  onPosition,
  onError,
  options = WATCH_OPTIONS,
  allowLowAccuracyFallback = true
}) {
  if (!geolocation || typeof geolocation.watchPosition !== 'function') {
    if (typeof onError === 'function') {
      onError({ code: 0, message: 'Geolocation unavailable' });
    }
    return () => {};
  }

  let active = true;
  let currentWatchId = null;
  let usedFallback = false;

  const clearActiveWatch = () => {
    if (typeof geolocation.clearWatch === 'function' && currentWatchId != null) {
      geolocation.clearWatch(currentWatchId);
      currentWatchId = null;
    }
  };

  const beginWatch = (watchOpts) => {
    clearActiveWatch();
    currentWatchId = geolocation.watchPosition(
      (pos) => {
        if (!active) return;
        const normalized = normalizePosition(pos);
        if (!normalized) return;
        if (typeof onPosition === 'function') {
          onPosition(normalized);
        }
      },
      (err) => {
        if (!active) return;
        // On desktop / indoor devices without GPS hardware, enableHighAccuracy can time out (code 3)
        // or report POSITION_UNAVAILABLE (code 2). Fall back to network/Wi-Fi accuracy once before surfacing error.
        if (
          allowLowAccuracyFallback &&
          !usedFallback &&
          watchOpts.enableHighAccuracy &&
          (err?.code === 2 || err?.code === 3)
        ) {
          usedFallback = true;
          beginWatch(FALLBACK_WATCH_OPTIONS);
          return;
        }
        if (typeof onError === 'function') {
          onError(err);
        }
      },
      watchOpts
    );
  };

  beginWatch(options);

  return () => {
    active = false;
    clearActiveWatch();
  };
}

/**
 * Watches the user's live GPS location once `enabled` is true (i.e. after the map has loaded),
 * checks HTTPS/localhost secure context and navigator.permissions.query({ name: 'geolocation' }),
 * reacts to live permission changes, and clears the geolocation watch on unmount.
 */
export default function useUserLocation({ enabled = true } = {}) {
  const [position, setPosition] = useState(null);
  const [permissionState, setPermissionState] = useState('prompt'); // 'granted' | 'prompt' | 'denied' | 'unsupported'
  const [status, setStatus] = useState('idle'); // 'idle' | 'watching' | 'active' | 'denied' | 'unavailable' | 'error'
  const [errorMessage, setErrorMessage] = useState(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const watchCleanupRef = useRef(null);

  const stopActiveWatch = useCallback(() => {
    if (watchCleanupRef.current) {
      watchCleanupRef.current();
      watchCleanupRef.current = null;
    }
  }, []);

  const handlePosition = useCallback((coords) => {
    setPosition(coords);
    setPermissionState('granted');
    setStatus('active');
    setErrorMessage(null);
    setIsRequesting(false);
  }, []);

  const handleError = useCallback((err) => {
    setIsRequesting(false);
    if (err?.code === 0) {
      setStatus('unavailable');
      setPosition(null);
    } else if (err?.code === 1) {
      setPermissionState('denied');
      setStatus('denied');
      setPosition(null);
    } else {
      setStatus('error');
    }
    setErrorMessage(formatLocationErrorMessage(err));
  }, []);

  const startWatchNow = useCallback(() => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
    if (!geo || typeof geo.watchPosition !== 'function') {
      setStatus('unavailable');
      setPosition(null);
      setErrorMessage(LOCATION_DENIED_MESSAGE);
      return;
    }

    stopActiveWatch();
    setStatus('watching');
    const cleanup = startLocationWatch({
      geolocation: geo,
      onPosition: handlePosition,
      onError: handleError,
      options: WATCH_OPTIONS
    });
    watchCleanupRef.current = cleanup;
  }, [stopActiveWatch, handlePosition, handleError]);

  useEffect(() => {
    if (!enabled) {
      stopActiveWatch();
      return undefined;
    }

    let cancelled = false;
    let permissionStatusObj = null;

    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
    if (!isSecureGeolocationContext() || !geo || typeof geo.watchPosition !== 'function') {
      setStatus('unavailable');
      setPosition(null);
      setErrorMessage(LOCATION_DENIED_MESSAGE);
      return undefined;
    }

    const onPermissionChange = () => {
      if (cancelled || !permissionStatusObj) return;
      const nextState = permissionStatusObj.state;
      setPermissionState(nextState);
      if (nextState === 'denied') {
        stopActiveWatch();
        setPosition(null);
        setStatus('denied');
        setErrorMessage(LOCATION_DENIED_MESSAGE);
      } else if (nextState === 'granted' || nextState === 'prompt') {
        setErrorMessage(null);
        startWatchNow();
      }
    };

    queryGeolocationPermission().then(({ state, statusObj }) => {
      if (cancelled) return;
      setPermissionState(state);
      permissionStatusObj = statusObj;
      if (statusObj && typeof statusObj.addEventListener === 'function') {
        statusObj.addEventListener('change', onPermissionChange);
      } else if (statusObj) {
        statusObj.onchange = onPermissionChange;
      }

      if (state === 'denied') {
        stopActiveWatch();
        setPosition(null);
        setStatus('denied');
        setErrorMessage(LOCATION_DENIED_MESSAGE);
        return;
      }

      // 'granted', 'prompt', or 'unsupported' (e.g. older iOS Safari): start watchPosition
      startWatchNow();
    });

    return () => {
      cancelled = true;
      stopActiveWatch();
      if (permissionStatusObj) {
        if (typeof permissionStatusObj.removeEventListener === 'function') {
          permissionStatusObj.removeEventListener('change', onPermissionChange);
        } else if (permissionStatusObj.onchange === onPermissionChange) {
          permissionStatusObj.onchange = null;
        }
      }
    };
  }, [enabled, startWatchNow, stopActiveWatch]);

  const locateNow = useCallback(() => {
    return new Promise((resolve) => {
      const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
      if (!isSecureGeolocationContext() || !geo || typeof geo.getCurrentPosition !== 'function') {
        setStatus('unavailable');
        setPosition(null);
        setErrorMessage(LOCATION_DENIED_MESSAGE);
        resolve(null);
        return;
      }

      setIsRequesting(true);

      const attempt = (opts, isRetry = false) => {
        geo.getCurrentPosition(
          (pos) => {
            const coords = normalizePosition(pos);
            if (!coords) {
              handleError({ code: 2, message: 'Invalid coordinates' });
              resolve(null);
              return;
            }
            handlePosition(coords);
            // Ensure continuous watch is running once user grants location
            if (!watchCleanupRef.current) {
              startWatchNow();
            }
            resolve(coords);
          },
          (err) => {
            if (!isRetry && opts.enableHighAccuracy && (err?.code === 2 || err?.code === 3)) {
              attempt(FALLBACK_WATCH_OPTIONS, true);
              return;
            }
            handleError(err);
            resolve(null);
          },
          opts
        );
      };

      attempt(WATCH_OPTIONS, false);
    });
  }, [handlePosition, handleError, startWatchNow]);

  return {
    position,
    permissionState,
    status,
    errorMessage,
    isRequesting,
    locateNow
  };
}
