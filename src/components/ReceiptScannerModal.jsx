import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Zap,
  ZapOff,
  Image as ImageIcon,
  RotateCcw,
  Check,
  CameraOff,
  Upload,
  Loader2
} from 'lucide-react';
import { useAnimatedPresence, lockBodyScroll } from '../hooks/useAnimatedPresence';

/**
 * Native-feeling full-screen Onyx Monochrome live receipt camera scanner.
 * - Uses Web getUserMedia API with rear camera default (facingMode: { ideal: 'environment' })
 * - Violet (#7C3AED) corner-bracket alignment guide for long receipts
 * - Optional Flash/Torch toggle (only shown when supported by the active video track)
 * - Tactile shutter captures compressed JPEG (quality 0.85) onto an offscreen canvas
 * - Preview step with Retake & Use Receipt converting to a standard File object
 * - Guaranteed MediaStream track cleanup on close, hide, or unmount
 * - Graceful Upload-from-Device fallback when camera is denied or unavailable
 */
export default function ReceiptScannerModal({ isOpen, onClose, onCapture }) {
  const { shouldRender, state } = useAnimatedPresence(isOpen, 220);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const galleryInputRef = useRef(null);

  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'starting' | 'live' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);

  // Captured image state for Preview step
  const [capturedFile, setCapturedFile] = useState(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState('');

  const stopCameraStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // ignore
      }
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const clearCaptured = useCallback(() => {
    setCapturedFile(null);
    setCapturedPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(prev);
        } catch {
          // ignore
        }
      }
      return '';
    });
  }, []);

  const startCamera = useCallback(async () => {
    stopCameraStream();
    setCameraStatus('starting');
    setErrorMessage('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('error');
      setErrorMessage('Camera access is not supported in this browser. Upload a receipt photo from your device instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps = videoTrack.getCapabilities();
          setTorchSupported(Boolean(caps && caps.torch));
        } catch {
          setTorchSupported(false);
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay attribute handles playback once ready
        }
      }

      setCameraStatus('live');
    } catch (err) {
      stopCameraStream();
      setCameraStatus('error');
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage('Camera permission was denied. Allow camera access in your browser settings or upload a receipt photo below.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMessage('No camera detected on this device. Upload a receipt image from your device instead.');
      } else {
        setErrorMessage('Unable to start the camera right now. You can upload a receipt photo from your device instead.');
      }
    }
  }, [stopCameraStream]);

  // Lock body scroll & start/stop camera cleanly with modal lifecycle
  useEffect(() => {
    if (!isOpen) {
      stopCameraStream();
      clearCaptured();
      setCameraStatus('idle');
      return undefined;
    }

    const releaseScrollLock = lockBodyScroll();
    startCamera();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCameraStream();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopCameraStream();
      releaseScrollLock();
    };
  }, [isOpen, startCamera, stopCameraStream, clearCaptured, onClose]);

  const handleToggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  const handleSnapShutter = async () => {
    const video = videoRef.current;
    if (!video || isCapturing || video.readyState < 2) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    if (!width || !height) return;

    setIsCapturing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, width, height);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.85)
      );

      if (!blob) {
        throw new Error('Could not capture frame');
      }

      const file = new File([blob], `receipt-${Date.now()}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now()
      });

      const objectUrl = URL.createObjectURL(blob);
      // Pause & release hardware camera immediately while reviewing capture
      stopCameraStream();
      setCapturedFile(file);
      setCapturedPreviewUrl(objectUrl);
    } catch {
      setErrorMessage('Could not capture photo. Try again or upload from your device.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleGalleryPick = (e) => {
    const file = e.target.files?.[0];
    if (galleryInputRef.current) {
      galleryInputRef.current.value = '';
    }
    if (!file || !file.type?.startsWith('image/')) return;

    stopCameraStream();
    clearCaptured();
    const objectUrl = URL.createObjectURL(file);
    setCapturedFile(file);
    setCapturedPreviewUrl(objectUrl);
  };

  const handleRetake = () => {
    clearCaptured();
    startCamera();
  };

  const handleUseReceipt = () => {
    if (!capturedFile) return;
    const fileToDeliver = capturedFile;
    const previewToDeliver = capturedPreviewUrl;
    // Hand off preview URL without revoking (consumer can display or copy it)
    setCapturedFile(null);
    setCapturedPreviewUrl('');
    stopCameraStream();
    if (typeof onCapture === 'function') {
      onCapture(fileToDeliver, previewToDeliver);
    }
    onClose();
  };

  const handleClose = () => {
    stopCameraStream();
    clearCaptured();
    onClose();
  };

  if (!shouldRender) return null;

  const isPreviewMode = Boolean(capturedFile && capturedPreviewUrl);

  const modalMarkup = (
    <div
      className="receipt-scanner-overlay"
      data-state={state}
      role="dialog"
      aria-modal="true"
      aria-label="Scan Receipt Camera"
    >
      {/* Hidden Gallery / Fallback File Picker */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleGalleryPick}
        style={{ display: 'none' }}
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Top Bar */}
      <div className="receipt-scanner-topbar">
        <button
          type="button"
          onClick={handleClose}
          className="receipt-scanner-icon-btn"
          aria-label="Close receipt scanner"
          title="Close"
        >
          <X size={20} />
        </button>

        <span className="receipt-scanner-title">
          {isPreviewMode ? 'Review Receipt' : 'Scan Receipt'}
        </span>

        <div style={{ width: 42, display: 'flex', justifyContent: 'flex-end' }}>
          {!isPreviewMode && torchSupported && cameraStatus === 'live' && (
            <button
              type="button"
              onClick={handleToggleTorch}
              className={`receipt-scanner-icon-btn ${torchOn ? 'is-active' : ''}`}
              aria-label={torchOn ? 'Turn off flash' : 'Turn on flash'}
              title={torchOn ? 'Flash On' : 'Flash Off'}
            >
              {torchOn ? <Zap size={18} /> : <ZapOff size={18} />}
            </button>
          )}
        </div>
      </div>

      {/* Main Stage: Live Viewfinder OR Captured Preview OR Graceful Fallback */}
      <div className="receipt-scanner-stage">
        {isPreviewMode ? (
          <div className="receipt-scanner-preview-wrap">
            <img
              src={capturedPreviewUrl}
              alt="Captured receipt preview"
              className="receipt-scanner-preview-img"
            />
          </div>
        ) : cameraStatus === 'error' ? (
          <div className="receipt-scanner-fallback">
            <div className="receipt-scanner-fallback-icon">
              <CameraOff size={28} />
            </div>
            <h3>Camera Unavailable</h3>
            <p>{errorMessage}</p>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="receipt-scanner-primary-btn"
            >
              <Upload size={17} />
              <span>Upload from Device</span>
            </button>
            <button
              type="button"
              onClick={startCamera}
              className="receipt-scanner-ghost-btn"
            >
              <RotateCcw size={15} />
              <span>Try Camera Again</span>
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              autoPlay
              muted
              className="receipt-scanner-video"
            />

            {cameraStatus === 'starting' && (
              <div className="receipt-scanner-loading">
                <Loader2 size={28} className="spin-icon" />
                <span>Starting rear camera...</span>
              </div>
            )}

            {/* Subtle dark edge vignette + centered violet corner-bracket alignment guide */}
            <div className="receipt-scanner-guide-layer" aria-hidden="true">
              <div className="receipt-scanner-frame">
                <span className="rs-corner rs-corner--tl" />
                <span className="rs-corner rs-corner--tr" />
                <span className="rs-corner rs-corner--bl" />
                <span className="rs-corner rs-corner--br" />
              </div>
              <div className="receipt-scanner-hint">Align receipt within frame</div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="receipt-scanner-bottombar">
        {isPreviewMode ? (
          <div className="receipt-scanner-review-actions">
            <button
              type="button"
              onClick={handleRetake}
              className="receipt-scanner-secondary-btn"
            >
              <RotateCcw size={17} />
              <span>Retake</span>
            </button>
            <button
              type="button"
              onClick={handleUseReceipt}
              className="receipt-scanner-primary-btn"
            >
              <Check size={18} />
              <span>Use Receipt</span>
            </button>
          </div>
        ) : (
          <div className="receipt-scanner-capture-controls">
            {/* Left: Gallery Picker */}
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="receipt-scanner-gallery-btn"
              aria-label="Choose receipt from gallery"
              title="Gallery"
            >
              <ImageIcon size={20} />
              <span>Gallery</span>
            </button>

            {/* Center: Tactile Shutter Button */}
            <button
              type="button"
              onClick={handleSnapShutter}
              disabled={cameraStatus !== 'live' || isCapturing}
              className="receipt-scanner-shutter-btn"
              aria-label="Capture receipt photo"
              title="Capture receipt"
            >
              <span className="receipt-scanner-shutter-inner" />
            </button>

            {/* Right balance spacer */}
            <div style={{ width: 68 }} aria-hidden="true" />
          </div>
        )}
      </div>

      <style>{`
        @keyframes rsOverlayIn {
          from { opacity: 0; transform: translate3d(0, 12px, 0); }
          to { opacity: 1; transform: translate3d(0, 0, 0); }
        }

        .receipt-scanner-overlay {
          position: fixed;
          inset: 0;
          z-index: 10000;
          background: #09090B;
          color: #FAFAFA;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          user-select: none;
          opacity: 0;
          transition: opacity 200ms ease-out, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform, opacity;
        }

        .receipt-scanner-overlay[data-state="open"] {
          opacity: 1;
          animation: rsOverlayIn 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .receipt-scanner-overlay[data-state="closed"] {
          animation: none;
          opacity: 0;
          transform: translate3d(0, 16px, 0);
          pointer-events: none;
        }

        .receipt-scanner-topbar {
          position: relative;
          z-index: 5;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: max(14px, calc(env(safe-area-inset-top, 0px) + 10px)) 16px 12px;
          background: linear-gradient(180deg, rgba(9, 9, 11, 0.92) 0%, rgba(9, 9, 11, 0.45) 100%);
        }

        .receipt-scanner-title {
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 0.96rem;
          font-weight: 700;
          letter-spacing: -0.01em;
          color: #FAFAFA;
        }

        .receipt-scanner-icon-btn {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(24, 24, 27, 0.78);
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          color: #FAFAFA;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease;
        }

        .receipt-scanner-icon-btn.is-active {
          background: rgba(124, 58, 237, 0.32);
          border-color: rgba(167, 139, 250, 0.65);
          color: #DDD6FE;
        }

        .receipt-scanner-icon-btn:active {
          transform: scale(0.93);
        }

        .receipt-scanner-stage {
          position: relative;
          flex: 1;
          min-height: 0;
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          background: #050507;
        }

        .receipt-scanner-video {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .receipt-scanner-loading {
          position: absolute;
          inset: 0;
          z-index: 3;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.75rem;
          background: rgba(9, 9, 11, 0.85);
          color: #A1A1AA;
          font-size: 0.88rem;
          font-weight: 500;
        }

        .receipt-scanner-guide-layer {
          position: absolute;
          inset: 0;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1rem;
          padding: 1.5rem;
          pointer-events: none;
          background: radial-gradient(ellipse 75% 70% at 50% 48%, transparent 48%, rgba(9, 9, 11, 0.64) 100%);
        }

        .receipt-scanner-frame {
          position: relative;
          width: min(82vw, 340px);
          height: min(58vh, 490px);
          border-radius: 22px;
          box-shadow: 0 0 0 9999px rgba(9, 9, 11, 0.44);
          border: 1px solid rgba(167, 139, 250, 0.22);
        }

        .rs-corner {
          position: absolute;
          width: 30px;
          height: 30px;
          border-color: #7C3AED;
          border-style: solid;
          filter: drop-shadow(0 0 8px rgba(124, 58, 237, 0.8));
        }

        .rs-corner--tl {
          top: -2px;
          left: -2px;
          border-width: 4px 0 0 4px;
          border-top-left-radius: 20px;
        }

        .rs-corner--tr {
          top: -2px;
          right: -2px;
          border-width: 4px 4px 0 0;
          border-top-right-radius: 20px;
        }

        .rs-corner--bl {
          bottom: -2px;
          left: -2px;
          border-width: 0 0 4px 4px;
          border-bottom-left-radius: 20px;
        }

        .rs-corner--br {
          bottom: -2px;
          right: -2px;
          border-width: 0 4px 4px 0;
          border-bottom-right-radius: 20px;
        }

        .receipt-scanner-hint {
          position: relative;
          z-index: 3;
          padding: 0.4rem 0.9rem;
          border-radius: 999px;
          background: rgba(9, 9, 11, 0.72);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #D4D4D8;
          font-size: 0.78rem;
          font-weight: 500;
          letter-spacing: 0.01em;
        }

        .receipt-scanner-preview-wrap {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
          background: #09090B;
        }

        .receipt-scanner-preview-img {
          max-width: 100%;
          max-height: 100%;
          border-radius: 16px;
          object-fit: contain;
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
        }

        .receipt-scanner-fallback {
          max-width: 360px;
          padding: 2rem 1.5rem;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.85rem;
        }

        .receipt-scanner-fallback-icon {
          width: 60px;
          height: 60px;
          border-radius: 18px;
          background: rgba(124, 58, 237, 0.16);
          border: 1px solid rgba(139, 92, 246, 0.32);
          color: #C4B5FD;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .receipt-scanner-fallback h3 {
          margin: 0;
          font-family: 'Plus Jakarta Sans', var(--font-sans);
          font-size: 1.15rem;
          font-weight: 700;
          color: #FAFAFA;
        }

        .receipt-scanner-fallback p {
          margin: 0 0 0.4rem;
          font-size: 0.86rem;
          line-height: 1.5;
          color: #A1A1AA;
        }

        .receipt-scanner-bottombar {
          position: relative;
          z-index: 5;
          padding: 16px 20px max(22px, calc(env(safe-area-inset-bottom, 0px) + 16px));
          background: linear-gradient(0deg, rgba(9, 9, 11, 0.96) 0%, rgba(9, 9, 11, 0.72) 100%);
          border-top: 1px solid rgba(255, 255, 255, 0.06);
        }

        .receipt-scanner-capture-controls {
          max-width: 420px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .receipt-scanner-gallery-btn {
          width: 68px;
          min-height: 52px;
          border-radius: 14px;
          border: 1px solid rgba(255, 255, 255, 0.12);
          background: rgba(255, 255, 255, 0.06);
          color: #E4E4E7;
          display: inline-flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          font-size: 0.7rem;
          font-weight: 600;
          cursor: pointer;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), background-color 150ms ease;
        }

        .receipt-scanner-gallery-btn:active {
          transform: scale(0.95);
        }

        .receipt-scanner-shutter-btn {
          width: 74px;
          height: 74px;
          border-radius: 50%;
          border: 3.5px solid #A78BFA;
          background: rgba(124, 58, 237, 0.18);
          box-shadow: 0 0 24px rgba(124, 58, 237, 0.45);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          padding: 0;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease;
        }

        .receipt-scanner-shutter-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .receipt-scanner-shutter-btn:not(:disabled):active {
          transform: scale(0.92);
        }

        .receipt-scanner-shutter-inner {
          width: 58px;
          height: 58px;
          border-radius: 50%;
          background: #FFFFFF;
          display: block;
          box-shadow: inset 0 -2px 6px rgba(124, 58, 237, 0.18);
        }

        .receipt-scanner-review-actions {
          max-width: 440px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          gap: 0.75rem;
        }

        .receipt-scanner-primary-btn,
        .receipt-scanner-secondary-btn,
        .receipt-scanner-ghost-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          min-height: 48px;
          padding: 0 1.25rem;
          border-radius: 999px;
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1), opacity 150ms ease;
        }

        .receipt-scanner-primary-btn {
          flex: 1;
          border: none;
          background: linear-gradient(135deg, #7C3AED 0%, #6D28D9 100%);
          color: #FFFFFF;
          box-shadow: 0 8px 24px rgba(124, 58, 237, 0.4);
        }

        .receipt-scanner-secondary-btn {
          flex: 1;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.06);
          color: #F4F4F5;
        }

        .receipt-scanner-ghost-btn {
          border: 1px solid rgba(255, 255, 255, 0.1);
          background: transparent;
          color: #A1A1AA;
          min-height: 40px;
          font-size: 0.82rem;
        }

        .receipt-scanner-primary-btn:active,
        .receipt-scanner-secondary-btn:active {
          transform: scale(0.97);
        }
      `}</style>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalMarkup, document.body);
  }
  return modalMarkup;
}
