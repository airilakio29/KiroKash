import { useState, useEffect, useRef, useCallback } from 'react';

const WATCH_OPTIONS = {
  enableHighAccuracy: true,
  maximumAge: 10000,
  timeout: 15000
};

export function formatLocationErrorMessage(err) {
  if (!err) return 'Location is unavailable right now. Showing the campus map.';
  if (err.code === 1) {
    return 'Location permission is off. Map stays centered on campus.';
  }
  if (err.code === 2) {
    return 'Could not detect your GPS position. Showing the campus map.';
  }
  if (err.code === 3) {
    return 'GPS took too long to respond. Showing the campus map.';
  }
  return 'Location is unavailable right now. Showing the campus map.';
}

/**
 * Pure helper to start a high-accuracy geolocation watch and return a cleanup function.
 * Separated for direct unit testing and guaranteed cleanup when leaving the map.
 */
export function startLocationWatch({ geolocation, onPosition, onError, options = WATCH_OPTIONS }) {
  if (!geolocation || typeof geolocation.watchPosition !== 'function') {
    if (typeof onError === 'function') {
      onError({ code: 0, message: 'Geolocation unavailable' });
    }
    return () => {};
  }

  let active = true;
  const watchId = geolocation.watchPosition(
    (pos) => {
      if (!active || !pos?.coords) return;
      const { latitude, longitude, accuracy, heading } = pos.coords;
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
      if (typeof onPosition === 'function') {
        onPosition({
          latitude,
          longitude,
          accuracy: Number.isFinite(accuracy) && accuracy > 0 ? accuracy : 25,
          heading: Number.isFinite(heading) ? heading : null,
          timestamp: pos.timestamp || Date.now()
        });
      }
    },
    (err) => {
      if (!active) return;
      if (typeof onError === 'function') {
        onError(err);
      }
    },
    options
  );

  return () => {
    active = false;
    if (typeof geolocation.clearWatch === 'function' && watchId != null) {
      geolocation.clearWatch(watchId);
    }
  };
}

/**
 * Watches the user's live GPS location while `enabled` is true, and clears
 * the geolocation watch immediately on unmount or when `enabled` becomes false.
 */
export default function useUserLocation({ enabled = true } = {}) {
  const [position, setPosition] = useState(null);
  const [status, setStatus] = useState('idle'); // 'idle' | 'watching' | 'active' | 'denied' | 'unavailable' | 'error'
  const [errorMessage, setErrorMessage] = useState(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const watchCleanupRef = useRef(null);

  const handlePosition = useCallback((coords) => {
    setPosition(coords);
    setStatus('active');
    setErrorMessage(null);
    setIsRequesting(false);
  }, []);

  const handleError = useCallback((err) => {
    setIsRequesting(false);
    if (err?.code === 0) {
      setStatus('unavailable');
    } else if (err?.code === 1) {
      setStatus('denied');
    } else {
      setStatus('error');
    }
    setErrorMessage(formatLocationErrorMessage(err));
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
    if (!geo || typeof geo.watchPosition !== 'function') {
      setStatus('unavailable');
      setErrorMessage('Location is unavailable on this browser. Showing the campus map.');
      return undefined;
    }

    setStatus('watching');
    const cleanup = startLocationWatch({
      geolocation: geo,
      onPosition: handlePosition,
      onError: handleError,
      options: WATCH_OPTIONS
    });
    watchCleanupRef.current = cleanup;

    return () => {
      cleanup();
      if (watchCleanupRef.current === cleanup) {
        watchCleanupRef.current = null;
      }
    };
  }, [enabled, handlePosition, handleError]);

  const locateNow = useCallback(() => {
    return new Promise((resolve) => {
      const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null;
      if (!geo || typeof geo.getCurrentPosition !== 'function') {
        setStatus('unavailable');
        setErrorMessage('Location is unavailable on this browser. Showing the campus map.');
        resolve(null);
        return;
      }

      setIsRequesting(true);
      geo.getCurrentPosition(
        (pos) => {
          const coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Number.isFinite(pos.coords.accuracy) && pos.coords.accuracy > 0 ? pos.coords.accuracy : 25,
            heading: Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
            timestamp: pos.timestamp || Date.now()
          };
          handlePosition(coords);
          resolve(coords);
        },
        (err) => {
          handleError(err);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    });
  }, [handlePosition, handleError]);

  return {
    position,
    status,
    errorMessage,
    isRequesting,
    locateNow
  };
}
