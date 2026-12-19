import '../styles/pay.css';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useSocialWallet } from '../context/SocialWalletContext';
import { useToast } from '../context/ToastContext';
import {
  DEMO_WALLET,
  PAY_SECTION_NAME,
  PAY_SECTION_SUBTITLE,
  DEMO_WALLET_BADGE_TEXT,
  WALLET_MAX_PER_TRANSFER,
  WALLET_DAILY_LIMIT,
  DEMO_TOPUP_SOURCES
} from '../config/appConstants';
import { KAMPUSKASH_ACCOUNT_ID, KAMPUSKASH_ACCOUNT_TYPE } from '../services/accountService';
import { formatRM } from '../utils/formatCurrency';
import UserAvatar from '../components/UserAvatar';
import DemoP2PWalletPanel from '../components/wallet/DemoP2PWalletPanel';
import PayPageHeader from '../components/wallet/PayPageHeader';
import ScannedUserProfileCard from '../components/social/ScannedUserProfileCard';
import { buildQrMatrix } from '../components/wallet/qrMatrixUtils';
import { PayFlowModal, PayAddMoneyModal } from '../components/wallet/PayModals';
import { PayTransferBody, PayRequestBody, PayHistoryBody } from '../components/wallet/PaySubviews';
import {
  QrCode,
  Send,
  HandCoins,
  History,
  Camera,
  Flashlight,
  Upload,
  Copy,
  Check,
  Share2,
  Download,
  PlusCircle,
  Search,
  Star,
  Clock,
  ArrowLeft,
  X,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Lock,
  ArrowUpRight,
  ArrowDownLeft,
  Sun,
  Split,
  Sparkles,
  ChevronRight,
  Filter,
  Link2
} from 'lucide-react';

export default function PayView({ subroute = null, onNavigateSubroute, onNavigateTab }) {
  const { user } = useAuth();
  const { accounts = [] } = useFinance() || {};
  const { showSuccess, showError } = useToast();
  const {
    publicProfile,
    wallet,
    dailyTransferred = 0,
    followingProfiles = [],
    recentRecipients = [],
    walletRequests = [],
    firstUseNoticeSeen,
    dismissFirstUseNotice,
    setupPin,
    performTransfer,
    performRequestMoney,
    performRespondToRequest,
    performAddMoneyFromAccount,
    performTopUp,
    searchPublicProfiles,
    ensureUserQrCode,
    encodePersonalQrCode,
    resolveScannedUserByQr,
    resolveScannedUserByQrSync,
    setSelectedPublicProfileId,
    encodeWalletQrPayload,
    parseWalletQrPayload,
    openWalletReceiptById,
    pitchModeLoaded,
    pitchDemoUsers = [],
    prefilledWalletAction,
    setPrefilledWalletAction,
    openChatWithFriend
  } = useSocialWallet() || {};

  // Current view mode: null (dashboard) | 'scan' | 'my-qr' | 'transfer' | 'request' | 'history'
  const activeSubroute = subroute;

  // Shared Pay Confirmation flow state
  // flowStep: 'none' | 'review' | 'pin' | 'success' | 'failure'
  const [flowStep, setFlowStep] = useState('none');
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [selectedSourceAccountId, setSelectedSourceAccountId] = useState(KAMPUSKASH_ACCOUNT_ID);
  const [flowError, setFlowError] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState(null);
  const [receiptCopied, setReceiptCopied] = useState(false);

  // Favourites state (pinned friends)
  const [favouritesMap, setFavouritesMap] = useState(() => {
    try {
      const raw = localStorage.getItem('kampuskash_pay_favourites');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const toggleFavourite = (recipient) => {
    if (!recipient?.id) return;
    setFavouritesMap((prev) => {
      const next = { ...prev };
      if (next[recipient.id]) {
        delete next[recipient.id];
        showSuccess(`Removed @${recipient.handle || 'user'} from favourites.`);
      } else {
        next[recipient.id] = {
          id: recipient.id,
          name: recipient.name || recipient.displayName,
          handle: recipient.handle,
          avatarId: recipient.avatarId || recipient.avatar || 'cat',
          university: recipient.university
        };
        showSuccess(`Added @${recipient.handle || 'user'} to favourites!`);
      }
      try {
        localStorage.setItem('kampuskash_pay_favourites', JSON.stringify(next));
      } catch { }
      return next;
    });
  };

  // Add Money Modal State
  const [isAddMoneyOpen, setIsAddMoneyOpen] = useState(false);
  const [addMoneyAmount, setAddMoneyAmount] = useState('20');
  const [selectedOwnAccountId, setSelectedOwnAccountId] = useState('');
  const [externalSourceId, setExternalSourceId] = useState(DEMO_TOPUP_SOURCES[0]?.id || 'fpx_maybank');
  const [addMoneyError, setAddMoneyError] = useState('');
  const [isAddingMoney, setIsAddingMoney] = useState(false);

  // Filter other non-KampusKash accounts
  const otherAccounts = useMemo(
    () =>
      (accounts || []).filter(
        (a) =>
          a.accountId !== KAMPUSKASH_ACCOUNT_ID &&
          a.accountType !== KAMPUSKASH_ACCOUNT_TYPE &&
          !a.isKampusKash
      ),
    [accounts]
  );

  const handleOpenAddMoney = () => {
    setAddMoneyError('');
    setAddMoneyAmount('20');
    if (otherAccounts.length > 0) {
      setSelectedOwnAccountId(otherAccounts[0].accountId);
    } else {
      setSelectedOwnAccountId('external_fpx');
    }
    setIsAddMoneyOpen(true);
  };

  const handleConfirmAddMoney = async (e) => {
    e.preventDefault();
    setAddMoneyError('');
    const numAmt = Number(addMoneyAmount);
    if (!Number.isFinite(numAmt) || numAmt <= 0) {
      setAddMoneyError('Please enter an amount greater than RM0.00.');
      return;
    }
    if (numAmt > WALLET_DAILY_LIMIT) {
      setAddMoneyError(`Maximum single transfer is RM${WALLET_DAILY_LIMIT.toFixed(2)}.`);
      return;
    }

    setIsAddingMoney(true);
    try {
      if (selectedOwnAccountId && selectedOwnAccountId !== 'external_fpx') {
        const sourceAcc = otherAccounts.find((a) => a.accountId === selectedOwnAccountId);
        if (!sourceAcc) {
          setAddMoneyError('Please select a valid source account.');
          setIsAddingMoney(false);
          return;
        }
        await performAddMoneyFromAccount({
          fromAccount: sourceAcc,
          amount: numAmt
        });
        showSuccess(`Added RM ${numAmt.toFixed(2)} from ${sourceAcc.accountName} into KampusKash.`);
      } else {
        await performTopUp({
          amount: numAmt,
          sourceId: externalSourceId
        });
        showSuccess(`Added RM ${numAmt.toFixed(2)} demo money into KampusKash.`);
      }
      setIsAddMoneyOpen(false);
    } catch (err) {
      setAddMoneyError(err?.message || 'Unable to add money.');
    } finally {
      setIsAddingMoney(false);
    }
  };

  // ==========================================
  // Subflow A: Scan QR state & logic
  // ==========================================
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'starting' | 'active' | 'denied' | 'unsupported'
  const [cameraError, setCameraError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [scanError, setScanError] = useState('');
  const [pasteCodeInput, setPasteCodeInput] = useState('');
  const [isPasteQrModalOpen, setIsPasteQrModalOpen] = useState(false);
  const [scannedUserResolution, setScannedUserResolution] = useState(null);
  const [isResolvingQr, setIsResolvingQr] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanIntervalRef = useRef(null);
  const qrFileInputRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setCameraStatus('idle');
  }, []);

  const handleDecodedQrCode = useCallback(
    async (rawCode) => {
      const trimmed = String(rawCode || '').trim();
      if (!trimmed) {
        setScanError('Please scan or enter a KampusKash QR code.');
        return;
      }

      // 1. Check if this is a Demo Payment QR (KKPAY:...)
      if (trimmed.startsWith('KKPAY:')) {
        if (!parseWalletQrPayload) return;
        const parsed = parseWalletQrPayload(trimmed);
        if (!parsed.valid) {
          setScanError(parsed.error || 'Invalid KampusKash payment QR code.');
          return;
        }
        if (parsed.recipient?.id === user?.id) {
          setScanError('You cannot scan your own payment QR code to pay yourself.');
          return;
        }
        stopCamera();
        setScanError('');
        setScannedUserResolution(null);
        setSelectedRecipient(parsed.recipient);
        if (parsed.amount && parsed.amount > 0) {
          setTransferAmount(String(parsed.amount));
        }
        if (parsed.note) {
          setTransferNote(parsed.note);
        }
        setFlowStep('review');
        return;
      }

      // 2. Resolve as a KampusKash Personal Identity QR code (deep link or kkid_...)
      stopCamera();
      setScanError('');
      setIsResolvingQr(true);
      try {
        const resolution = resolveScannedUserByQr
          ? await resolveScannedUserByQr(trimmed)
          : resolveScannedUserByQrSync
          ? resolveScannedUserByQrSync(trimmed)
          : null;
        if (resolution) {
          setScannedUserResolution(resolution);
        } else {
          setScanError('Invalid or unrecognised QR code.');
        }
      } catch (err) {
        setScanError(err?.message || 'Unable to resolve scanned QR code.');
      } finally {
        setIsResolvingQr(false);
      }
    },
    [parseWalletQrPayload, resolveScannedUserByQr, resolveScannedUserByQrSync, user?.id, stopCamera]
  );

  // Automatically resolve deep link `/scan-user?id=kkid_...` if present in URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search || '');
      const qrIdParam = params.get('id') || params.get('qr');
      if (qrIdParam && activeSubroute === 'scan' && !scannedUserResolution) {
        handleDecodedQrCode(qrIdParam);
      }
    } catch { }
  }, [activeSubroute, scannedUserResolution, handleDecodedQrCode]);

  const startCamera = useCallback(async () => {
    setScanError('');
    setCameraError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraStatus('unsupported');
      setCameraError('Camera access is not available on this browser. Upload a QR image or paste a code below.');
      return;
    }

    setCameraStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
      }
      setCameraStatus('active');

      // Native BarcodeDetector if available
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          scanIntervalRef.current = setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                handleDecodedQrCode(barcodes[0].rawValue);
              }
            } catch { }
          }, 400);
        } catch { }
      }
    } catch (err) {
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraStatus('denied');
        setCameraError('Camera permission was denied. Please allow camera access in browser settings, or paste a pay code.');
      } else {
        setCameraStatus('unsupported');
        setCameraError(err.message || 'Unable to open camera on this device.');
      }
    }
  }, [handleDecodedQrCode]);

  useEffect(() => {
    if (!DEMO_WALLET) return undefined;
    if (activeSubroute === 'scan' && flowStep === 'none' && !scannedUserResolution) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeSubroute, flowStep, scannedUserResolution, startCamera, stopCamera]);

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;
    try {
      const capabilities = track.getCapabilities ? track.getCapabilities() : {};
      if (!capabilities.torch) {
        showError('Flashlight is not supported on this device/camera.');
        return;
      }
      const nextTorch = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: nextTorch }]
      });
      setTorchOn(nextTorch);
    } catch {
      showError('Unable to toggle flashlight.');
    }
  };

  const handleUploadQrImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUrl = event.target?.result;
      if (typeof window !== 'undefined' && 'BarcodeDetector' in window) {
        try {
          const img = new Image();
          img.src = dataUrl;
          await img.decode();
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const barcodes = await detector.detect(img);
          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
            handleDecodedQrCode(barcodes[0].rawValue);
            return;
          }
        } catch { }
      }
      // Fallback: check if text file with code
      if (
        typeof dataUrl === 'string' &&
        (dataUrl.includes('KKPAY:') || dataUrl.includes('kkid_') || dataUrl.includes('scan-user'))
      ) {
        handleDecodedQrCode(dataUrl);
      } else {
        setScanError('Could not detect a valid KampusKash QR code in this image. Try pasting the QR link or ID below.');
      }
    };
    reader.readAsDataURL(file);
  };

  // ==========================================
  // Subflow B: My QR state & logic
  // ==========================================
  const [myQrAmount, setMyQrAmount] = useState('');
  const [brightnessBoost, setBrightnessBoost] = useState(false);
  const [myQrCopied, setMyQrCopied] = useState(false);

  const myPersonalQrId = useMemo(() => {
    if (publicProfile?.qrCodeId) return publicProfile.qrCodeId;
    if (user && ensureUserQrCode) return ensureUserQrCode(user);
    return '';
  }, [publicProfile?.qrCodeId, user, ensureUserQrCode]);

  const myPersonalQrUrl = useMemo(() => {
    if (encodePersonalQrCode && (publicProfile || user)) {
      return encodePersonalQrCode(publicProfile || user);
    }
    if (myPersonalQrId) {
      return `https://kampuskash.vercel.app/scan-user?id=${myPersonalQrId}`;
    }
    return 'https://kampuskash.vercel.app/scan-user?id=kkid_demo_student';
  }, [encodePersonalQrCode, publicProfile, user, myPersonalQrId]);

  const myQrPayload = useMemo(() => {
    if (!user) return myPersonalQrUrl;
    const num = Number(myQrAmount);
    if (Number.isFinite(num) && num > 0 && encodeWalletQrPayload) {
      return encodeWalletQrPayload(user, num);
    }
    return myPersonalQrUrl;
  }, [user, myQrAmount, encodeWalletQrPayload, myPersonalQrUrl]);

  const myQrMatrix = useMemo(() => buildQrMatrix(myQrPayload), [myQrPayload]);

  const handleCopyMyQr = () => {
    try {
      navigator.clipboard.writeText(myQrPayload);
      setMyQrCopied(true);
      showSuccess('Personal QR link copied to clipboard!');
      setTimeout(() => setMyQrCopied(false), 2000);
    } catch {
      showError('Unable to copy to clipboard.');
    }
  };

  const handleShareMyQr = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Connect with @${publicProfile?.handle || user?.handle || 'student'} on KampusKash`,
          text: `Scan my KampusKash Personal QR to view my profile and connect: ${myQrPayload}`,
          url: myPersonalQrUrl
        });
      } catch { }
    } else {
      handleCopyMyQr();
    }
  };

  const handleDownloadQrPng = () => {
    try {
      const canvas = document.createElement('canvas');
      const size = 320;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);

      const matrixSize = myQrMatrix.length;
      const cellSize = (size - 40) / matrixSize;
      const offset = 20;

      ctx.fillStyle = '#0F172A';
      for (let r = 0; r < matrixSize; r++) {
        for (let c = 0; c < matrixSize; c++) {
          if (myQrMatrix[r][c]) {
            ctx.fillRect(offset + c * cellSize, offset + r * cellSize, cellSize + 0.5, cellSize + 0.5);
          }
        }
      }

      const link = document.createElement('a');
      link.download = `KampusKash_QR_${user?.handle || 'code'}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showSuccess('Saved QR code image!');
    } catch {
      showError('Could not export QR image.');
    }
  };

  // ==========================================
  // Subflow C: Transfer state & logic
  // ==========================================
  const [transferSearch, setTransferSearch] = useState('');
  const searchResults = useMemo(() => {
    if (!searchPublicProfiles) return [];
    return searchPublicProfiles(transferSearch);
  }, [searchPublicProfiles, transferSearch]);

  const handleSelectTransferRecipient = (person) => {
    setSelectedRecipient(person);
    setFlowError('');
  };

  const handleContinueTransferReview = () => {
    setFlowError('');
    if (!selectedRecipient) {
      setFlowError('Please select a recipient.');
      return;
    }
    const num = Number(transferAmount);
    if (!Number.isFinite(num) || num <= 0) {
      setFlowError('Please enter a valid amount greater than RM0.00.');
      return;
    }
    if (num > WALLET_MAX_PER_TRANSFER) {
      setFlowError(`Maximum per transfer is RM${WALLET_MAX_PER_TRANSFER.toFixed(2)}.`);
      return;
    }
    const remainingDaily = WALLET_DAILY_LIMIT - dailyTransferred;
    if (num > remainingDaily) {
      setFlowError(`Transfer exceeds today's remaining daily limit of RM${remainingDaily.toFixed(2)}.`);
      return;
    }

    // Check source account balance
    const sourceAcc = (accounts || []).find((a) => a.accountId === selectedSourceAccountId);
    const available = selectedSourceAccountId === KAMPUSKASH_ACCOUNT_ID
      ? (wallet?.balance ?? 0)
      : (sourceAcc?.balance ?? 0);
    if (available < num) {
      setFlowError(`Insufficient balance in ${sourceAcc?.accountName || 'KampusKash'} (Available: RM${Number(available).toFixed(2)}).`);
      return;
    }

    setFlowStep('review');
  };

  // ==========================================
  // Subflow D: Request & Split state & logic
  // ==========================================
  const [requestMode, setRequestMode] = useState('request'); // 'request' | 'split'
  const [requestRecipient, setRequestRecipient] = useState(null);
  const [requestAmount, setRequestAmount] = useState('');
  const [requestSplitTotal, setRequestSplitTotal] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [isSendingRequest, setIsSendingRequest] = useState(false);

  const handleSendRequest = async (e) => {
    e.preventDefault();
    setFlowError('');
    if (!requestRecipient) {
      setFlowError('Please select a recipient.');
      return;
    }
    const amt = requestMode === 'split' ? Number(requestSplitTotal) / 2 : Number(requestAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFlowError('Please enter a valid amount greater than RM0.00.');
      return;
    }
    if (amt > WALLET_MAX_PER_TRANSFER) {
      setFlowError(`Maximum request amount is RM${WALLET_MAX_PER_TRANSFER.toFixed(2)}.`);
      return;
    }

    setIsSendingRequest(true);
    try {
      await performRequestMoney({
        payer: requestRecipient,
        amount: amt,
        originalTotalAmount: requestMode === 'split' ? Number(requestSplitTotal) : amt,
        isSplitBill: requestMode === 'split',
        note: requestNote || (requestMode === 'split' ? '50/50 Bill Split' : 'Payment request')
      });
      showSuccess(`Payment request sent to @${requestRecipient.handle}!`);
      setRequestAmount('');
      setRequestSplitTotal('');
      setRequestNote('');
      setRequestRecipient(null);
      if (onNavigateSubroute) onNavigateSubroute(null);
    } catch (err) {
      setFlowError(err?.message || 'Failed to send payment request.');
    } finally {
      setIsSendingRequest(false);
    }
  };

  // ==========================================
  // Subflow E: Pending Requests Accept / Decline
  // ==========================================
  const [acceptingReq, setAcceptingReq] = useState(null);
  const [acceptReqPin, setAcceptReqPin] = useState('');
  const [acceptReqError, setAcceptReqError] = useState('');
  const [isAcceptingReq, setIsAcceptingReq] = useState(false);

  const handleConfirmAcceptPendingRequest = async (e) => {
    e.preventDefault();
    if (!acceptingReq) return;
    setAcceptReqError('');
    setIsAcceptingReq(true);
    try {
      await performRespondToRequest({
        requestId: acceptingReq.id,
        action: 'accept',
        pin: acceptReqPin
      });
      showSuccess(`Paid RM${Number(acceptingReq.amount).toFixed(2)} to @${acceptingReq.requesterHandle}.`);
      setAcceptingReq(null);
      setAcceptReqPin('');
    } catch (err) {
      setAcceptReqError(err?.message || 'Failed to settle request. Check your PIN or balance.');
    } finally {
      setIsAcceptingReq(false);
    }
  };

  const handleDeclinePendingRequest = async (reqItem) => {
    try {
      await performRespondToRequest({
        requestId: reqItem.id,
        action: 'decline'
      });
      showSuccess(`Declined request from @${reqItem.requesterHandle}.`);
    } catch (err) {
      showError(err?.message || 'Unable to decline request.');
    }
  };

  // Handle prefilled actions (e.g. from PublicProfileModal) or deep-link URL search parameters
  useEffect(() => {
    if (prefilledWalletAction && prefilledWalletAction.recipient) {
      if (prefilledWalletAction.mode === 'request' || prefilledWalletAction.mode === 'split') {
        setRequestRecipient(prefilledWalletAction.recipient);
        if (prefilledWalletAction.mode === 'split') setRequestMode('split');
        if (prefilledWalletAction.amount) {
          if (prefilledWalletAction.mode === 'split') {
            setRequestSplitTotal(String(Number(prefilledWalletAction.amount) * 2));
          } else {
            setRequestAmount(String(prefilledWalletAction.amount));
          }
        }
        if (prefilledWalletAction.note) setRequestNote(prefilledWalletAction.note);
      } else {
        setSelectedRecipient(prefilledWalletAction.recipient);
        if (prefilledWalletAction.amount) setTransferAmount(String(prefilledWalletAction.amount));
        if (prefilledWalletAction.note) setTransferNote(prefilledWalletAction.note);
      }
      if (setPrefilledWalletAction) setPrefilledWalletAction(null);
      return;
    }

    try {
      if (typeof window !== 'undefined' && window.location.search) {
        const params = new URLSearchParams(window.location.search);
        const codeParam = params.get('code') || params.get('payload');
        if (codeParam) {
          handleDecodedQrCode(codeParam);
          return;
        }

        const toHandle = params.get('to') || params.get('user') || params.get('recipient');
        const amt = params.get('amount') || params.get('amt');
        const note = params.get('note');

        if (toHandle) {
          const cleanHandle = toHandle.replace(/^@/, '');
          const matched = (searchPublicProfiles ? searchPublicProfiles(cleanHandle) : []).find(
            (p) => p.handle?.toLowerCase() === cleanHandle.toLowerCase() || p.id === toHandle
          ) || { id: toHandle, handle: cleanHandle, displayName: cleanHandle };

          setSelectedRecipient(matched);
          if (amt) setTransferAmount(amt);
          if (note) setTransferNote(note);
        }
      }
    } catch { }
  }, [prefilledWalletAction, setPrefilledWalletAction, handleDecodedQrCode, searchPublicProfiles]);

  // ==========================================
  // Shared Confirmation Flow: Review -> PIN -> Execute
  // ==========================================
  const handleProceedToPin = () => {
    setFlowError('');
    setPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setFlowStep('pin');
  };

  const handleExecuteTransfer = async (pinToUse) => {
    setFlowError('');
    setIsProcessing(true);
    try {
      const sourceAcc = (accounts || []).find((a) => a.accountId === selectedSourceAccountId);
      const res = await performTransfer({
        receiver: selectedRecipient,
        amount: Number(transferAmount),
        note: transferNote,
        pin: pinToUse,
        sourceAccount: sourceAcc || null
      });
      setCompletedReceipt(res.receipt);
      setFlowStep('success');
      showSuccess(`Transfer of RM${Number(transferAmount).toFixed(2)} successful!`);
    } catch (err) {
      setFlowError(err?.message || 'Transfer failed.');
      setFlowStep('failure');
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    setFlowError('');
    if (!wallet?.hasPin) {
      // First-time setup
      if (newPinInput.length !== 4 || confirmPinInput.length !== 4) {
        setFlowError('PIN must be exactly 4 digits.');
        return;
      }
      if (newPinInput !== confirmPinInput) {
        setFlowError('PINs do not match. Please re-enter.');
        return;
      }
      try {
        await setupPin(newPinInput);
        await handleExecuteTransfer(newPinInput);
      } catch (err) {
        setFlowError(err?.message || 'Could not set PIN.');
      }
    } else {
      // Existing PIN
      if (pinInput.length !== 4) {
        setFlowError('Please enter your 4-digit PIN.');
        return;
      }
      await handleExecuteTransfer(pinInput);
    }
  };

  // Helper to return to dashboard
  const handleDone = () => {
    setFlowStep('none');
    setSelectedRecipient(null);
    setTransferAmount('');
    setTransferNote('');
    setFlowError('');
    setCompletedReceipt(null);
    if (onNavigateSubroute) {
      onNavigateSubroute(null);
    }
  };

  // ==========================================
  // Full Transaction History Filter
  // ==========================================
  const [historySearch, setHistorySearch] = useState('');
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all' | 'sent' | 'received' | 'topup' | 'requests'

  const allLedger = useMemo(() => {
    if (!wallet?.userId) return [];
    let items = (wallet?.history || []);
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('kk_demo_wallet_ledger_v1');
        if (raw) {
          const list = JSON.parse(raw);
          const userList = list.filter((e) => e.senderId === wallet.userId || e.receiverId === wallet.userId);
          items = userList;
        }
      } catch { }
    }
    return items;
  }, [wallet?.userId, wallet?.balance, flowStep]);

  const filteredHistory = useMemo(() => {
    return allLedger.filter((item) => {
      if (historyFilter === 'sent' && item.senderId !== wallet?.userId) return false;
      if (historyFilter === 'received' && (item.receiverId !== wallet?.userId || item.type === 'topup')) return false;
      if (historyFilter === 'topup' && item.type !== 'topup') return false;
      if (historySearch) {
        const q = historySearch.toLowerCase();
        const note = (item.note || '').toLowerCase();
        const ref = (item.referenceCode || '').toLowerCase();
        const name = (item.receiverName || item.senderName || '').toLowerCase();
        if (!note.includes(q) && !ref.includes(q) && !name.includes(q)) return false;
      }
      return true;
    });
  }, [allLedger, historyFilter, historySearch, wallet?.userId]);

  // Combined Favourites & Recent Recipients
  const combinedRecipientsList = useMemo(() => {
    const list = [];
    const seen = new Set();
    // Favourites first
    Object.values(favouritesMap).forEach((f) => {
      seen.add(f.id);
      list.push({ ...f, isFavourite: true });
    });
    // Followed users next
    (followingProfiles || []).forEach((f) => {
      if (!seen.has(f.id)) {
        seen.add(f.id);
        list.push({ ...f, isFavourite: false });
      }
    });
    // Recent recipients
    (recentRecipients || []).forEach((r) => {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        list.push({ ...r, isFavourite: false });
      }
    });
    return list;
  }, [favouritesMap, followingProfiles, recentRecipients]);

  const incomingRequests = useMemo(() => {
    return (walletRequests || []).filter((r) => r.payerId === user?.id && r.status === 'pending');
  }, [walletRequests, user?.id]);

  const outgoingRequests = useMemo(() => {
    return (walletRequests || []).filter((r) => r.requesterId === user?.id && r.status === 'pending');
  }, [walletRequests, user?.id]);

  useEffect(() => {
    if (!DEMO_WALLET && typeof onNavigateTab === 'function') {
      onNavigateTab('dashboard');
    }
  }, [onNavigateTab]);

  if (!DEMO_WALLET) return null;

  return (
    <div className={`pay-view-container view-fade-in ${brightnessBoost ? 'brightness-boost-mode' : ''}`}>
      {/* SHARED CONFIRMATION / PIN / SUCCESS / FAILURE MODAL OVERLAYS */}
      <PayFlowModal
        flowStep={flowStep}
        setFlowStep={setFlowStep}
        selectedRecipient={selectedRecipient}
        transferAmount={transferAmount}
        transferNote={transferNote}
        selectedSourceAccountId={selectedSourceAccountId}
        wallet={wallet}
        accounts={accounts}
        flowError={flowError}
        handleProceedToPin={handleProceedToPin}
        handlePinSubmit={handlePinSubmit}
        newPinInput={newPinInput}
        setNewPinInput={setNewPinInput}
        confirmPinInput={confirmPinInput}
        setConfirmPinInput={setConfirmPinInput}
        pinInput={pinInput}
        setPinInput={setPinInput}
        isProcessing={isProcessing}
        completedReceipt={completedReceipt}
        receiptCopied={receiptCopied}
        setReceiptCopied={setReceiptCopied}
        showSuccess={showSuccess}
        handleDone={handleDone}
      />

      {/* SIMULATED ADD MONEY MODAL */}
      <PayAddMoneyModal
        isOpen={isAddMoneyOpen}
        onClose={() => setIsAddMoneyOpen(false)}
        handleConfirmAddMoney={handleConfirmAddMoney}
        addMoneyAmount={addMoneyAmount}
        setAddMoneyAmount={setAddMoneyAmount}
        selectedOwnAccountId={selectedOwnAccountId}
        setSelectedOwnAccountId={setSelectedOwnAccountId}
        otherAccounts={otherAccounts}
        externalSourceId={externalSourceId}
        setExternalSourceId={setExternalSourceId}
        addMoneyError={addMoneyError}
        isAddingMoney={isAddingMoney}
      />

      {/* ============================================================== */}
      {/* SUBVIEW A: SCAN QR                                             */}
      {/* ============================================================== */}
      {activeSubroute === 'scan' && (
        <div className="pay-subview card pay-scan-locked-view">
          <PayPageHeader
            title="Scan QR Code"
            onBack={() => {
              setScannedUserResolution(null);
              setIsPasteQrModalOpen(false);
              if (onNavigateSubroute) onNavigateSubroute(null);
            }}
          />

          <p className="pay-scan-helper-text">
            Point camera at a KampusKash Personal QR or Demo Payment QR.
          </p>

          <div className="pay-scanner-container">
            {isResolvingQr && (
              <p className="pay-scanner-notice">Looking up KampusKash user profile...</p>
            )}

            {scannedUserResolution ? (
              <div style={{ width: '100%', overflowY: 'auto', WebkitOverflowScrolling: 'touch', flex: 1, minHeight: 0 }}>
                <ScannedUserProfileCard
                  resolution={scannedUserResolution}
                  onScanAnother={() => {
                    setScannedUserResolution(null);
                    setPasteCodeInput('');
                    setScanError('');
                  }}
                  onViewFullProfile={(targetUserId) => {
                    if (setSelectedPublicProfileId) {
                      setSelectedPublicProfileId(targetUserId);
                    }
                  }}
                  onMessageFriend={(targetUserId) => {
                    if (openChatWithFriend) {
                      openChatWithFriend(targetUserId);
                    }
                    if (onNavigateTab) {
                      onNavigateTab('messages');
                    }
                  }}
                />
              </div>
            ) : (
              <>
                <div className="pay-camera-viewfinder">
                  <video ref={videoRef} className="pay-camera-video" />
                  <div className="pay-scan-frame-guide">
                    <div className="pay-scan-corner top-left" />
                    <div className="pay-scan-corner top-right" />
                    <div className="pay-scan-corner bottom-left" />
                    <div className="pay-scan-corner bottom-right" />
                    <div className="pay-scan-laser-line" />
                  </div>

                  {cameraStatus === 'active' && (
                    <button
                      type="button"
                      className={`pay-torch-toggle-btn ${torchOn ? 'active' : ''}`}
                      onClick={toggleTorch}
                      title="Toggle flashlight"
                    >
                      <Flashlight size={18} />
                    </button>
                  )}

                  {(cameraStatus === 'denied' || cameraStatus === 'unsupported') && cameraError && (
                    <div className="pay-camera-overlay-fallback">
                      <Camera size={26} color="var(--primary)" />
                      <p>{cameraError}</p>
                    </div>
                  )}
                </div>

                {cameraStatus === 'starting' && (
                  <p className="pay-scanner-notice" style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Opening camera...
                  </p>
                )}

                {scanError && (
                  <div className="pay-error-banner" style={{ width: '100%', marginBottom: 0 }}>
                    {scanError}
                  </div>
                )}

                {/* Compact Side-by-Side Action Buttons: [Upload QR] & [Paste Link/ID] */}
                <div className="pay-scanner-actions-dual">
                  <input
                    type="file"
                    ref={qrFileInputRef}
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleUploadQrImage}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary pay-scan-dual-btn"
                    onClick={() => qrFileInputRef.current?.click()}
                  >
                    <Upload size={16} />
                    <span>Upload QR</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary pay-scan-dual-btn"
                    onClick={() => {
                      setScanError('');
                      setIsPasteQrModalOpen(true);
                    }}
                  >
                    <Link2 size={16} />
                    <span>Paste Link/ID</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Compact Bottom-Sheet / Modal for Manual Paste Link / ID & Demo Shortcuts */}
          {isPasteQrModalOpen && typeof document !== 'undefined' && createPortal(
            <div
              className="pay-modal-backdrop"
              style={{ zIndex: 1300 }}
              onClick={() => setIsPasteQrModalOpen(false)}
              role="dialog"
              aria-modal="true"
              aria-label="Paste QR Link or ID"
            >
              <div
                className="pay-modal-content card"
                onClick={(e) => e.stopPropagation()}
                style={{ maxWidth: '440px', width: '100%' }}
              >
                <div className="pay-modal-header">
                  <h3>Paste QR Link or ID</h3>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => setIsPasteQrModalOpen(false)}
                    aria-label="Close"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!pasteCodeInput.trim()) return;
                    setIsPasteQrModalOpen(false);
                    handleDecodedQrCode(pasteCodeInput);
                  }}
                >
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>
                    KampusKash Personal QR Link, ID, or Pay Code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. https://kampuskash.vercel.app/scan-user?id=kkid_..."
                    className="form-control"
                    style={{ marginBottom: '0.85rem' }}
                    value={pasteCodeInput}
                    onChange={(e) => setPasteCodeInput(e.target.value)}
                    autoFocus
                  />
                  <div className="pay-modal-actions" style={{ marginTop: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setIsPasteQrModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={!pasteCodeInput.trim()}>
                      Scan QR
                    </button>
                  </div>
                </form>

                <div className="pay-pitch-shortcuts-panel" style={{ marginTop: '1rem', flexWrap: 'wrap' }}>
                  <span>ðŸ” Quick Demo Scans:</span>
                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', width: '100%' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ flex: '1 1 auto' }}
                      onClick={() => {
                        const targetId = user?.id === 'demo_user_aiman' ? 'demo_user_sarah' : 'demo_user_aiman';
                        const url = encodePersonalQrCode
                          ? encodePersonalQrCode(targetId)
                          : `https://kampuskash.vercel.app/scan-user?id=kkid_${targetId}`;
                        setIsPasteQrModalOpen(false);
                        handleDecodedQrCode(url);
                      }}
                    >
                      @{user?.id === 'demo_user_aiman' ? 'sarah_um' : 'aiman_utp'} Personal QR
                    </button>
                    {pitchModeLoaded && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ flex: '1 1 auto' }}
                        onClick={() => {
                          const target = user?.id === 'demo_user_aiman' ? 'demo_user_sarah' : 'demo_user_aiman';
                          const targetHandle = user?.id === 'demo_user_aiman' ? 'sarah_um' : 'aiman_utp';
                          setIsPasteQrModalOpen(false);
                          handleDecodedQrCode(`KKPAY:${target}:${targetHandle}:15.00:Lunch%20Share`);
                        }}
                      >
                        Pay QR (RM15.00)
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* SUBVIEW B: MY QR                                               */}
      {/* ============================================================== */}
      {activeSubroute === 'my-qr' && (
        <div className="pay-subview card">
          <PayPageHeader
            title="My Personal QR"
            onBack={() => (onNavigateSubroute ? onNavigateSubroute(null) : null)}
            showBrightnessToggle
            brightnessBoost={brightnessBoost}
            onToggleBrightness={() => setBrightnessBoost((prev) => !prev)}
          />

          <p
            className="pay-myqr-supporting-text"
            style={{
              margin: '0 0 1rem',
              fontSize: '0.86rem',
              color: 'var(--text-muted)',
              lineHeight: 1.5,
              textAlign: 'center'
            }}
          >
            Let other KampusKash users scan your QR to find your profile and connect with you.
          </p>

          <div className="pay-myqr-container">
            <div className="pay-myqr-card">
              <div className="pay-myqr-card-header">
                <UserAvatar
                  avatar={publicProfile?.avatarId || user?.avatar || 'cat'}
                  name={publicProfile?.displayName || user?.username}
                  size={48}
                />
                <div className="pay-myqr-identity">
                  <h3 className="pay-myqr-name">{publicProfile?.displayName || user?.username}</h3>
                  <div className="pay-myqr-handle">@{publicProfile?.handle || user?.handle}</div>
                  <div className="pay-myqr-campus">{publicProfile?.university || user?.university || 'Campus Student'}</div>
                </div>
              </div>

              {/* Scannable SVG Canvas QR */}
              <div className="pay-qr-display-frame">
                <svg
                  viewBox={`0 0 ${myQrMatrix.length} ${myQrMatrix.length}`}
                  className="pay-qr-svg-matrix"
                  preserveAspectRatio="xMidYMid meet"
                >
                  {myQrMatrix.map((row, r) =>
                    row.map((cell, c) =>
                      cell ? (
                        <rect
                          key={`${r}-${c}`}
                          x={c}
                          y={r}
                          width="1"
                          height="1"
                          fill="#0F172A"
                        />
                      ) : null
                    )
                  )}
                </svg>
              </div>

              <p
                className="pay-myqr-identity-caption"
                style={{
                  margin: '0.65rem 0 0.35rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: '#E9D5FF',
                  textAlign: 'center',
                  lineHeight: 1.45
                }}
              >
                Your unique KampusKash identity. Share it with friends to connect.
              </p>

              {myPersonalQrId && (
                <div
                  style={{
                    fontSize: '0.72rem',
                    color: '#A78BFA',
                    fontFamily: 'monospace',
                    textAlign: 'center',
                    marginBottom: '0.35rem',
                    overflowWrap: 'anywhere'
                  }}
                >
                  ID: {myPersonalQrId}
                </div>
              )}

              {myQrAmount && Number(myQrAmount) > 0 && (
                <div className="pay-myqr-baked-amount">
                  Requesting <strong>RM {Number(myQrAmount).toFixed(2)}</strong>
                </div>
              )}

              <p className="pay-myqr-safe-notice">
                <Lock size={12} style={{ flexShrink: 0 }} />
                <span>Encodes only your opaque KampusKash QR ID. No sensitive balances or emails are shared.</span>
              </p>
            </div>

            {/* Set Specific Amount Input */}
            <div className="pay-myqr-controls-card">
              <label className="form-label" style={{ fontSize: '0.8rem' }}>
                Set an Amount (Optional)
              </label>
              <div className="input-prefix-wrapper" style={{ marginBottom: '1rem' }}>
                <span className="input-prefix">RM</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.5"
                  max="200"
                  placeholder="0.00 (leave empty for any amount)"
                  className="form-control"
                  style={{ paddingLeft: '2.8rem' }}
                  value={myQrAmount}
                  onChange={(e) => setMyQrAmount(e.target.value)}
                />
              </div>

              <div className="pay-myqr-actions-row">
                <button type="button" className="btn btn-secondary" onClick={handleDownloadQrPng}>
                  <Download size={15} /> Save Image
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleShareMyQr}>
                  <Share2 size={15} /> Share
                </button>
                <button type="button" className="btn btn-primary" onClick={handleCopyMyQr}>
                  <Copy size={15} /> {myQrCopied ? 'Copied!' : 'Copy Code'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW C: TRANSFER */}
      {activeSubroute === 'transfer' && (
        <div className="pay-subview card">
          <PayPageHeader
            title="Transfer Money"
            onBack={() => (onNavigateSubroute ? onNavigateSubroute(null) : null)}
          />
          <PayTransferBody
            selectedRecipient={selectedRecipient}
            setSelectedRecipient={setSelectedRecipient}
            transferSearch={transferSearch}
            setTransferSearch={setTransferSearch}
            combinedRecipientsList={combinedRecipientsList}
            handleSelectTransferRecipient={handleSelectTransferRecipient}
            favouritesMap={favouritesMap}
            toggleFavourite={toggleFavourite}
            searchResults={searchResults}
            transferAmount={transferAmount}
            setTransferAmount={setTransferAmount}
            transferNote={transferNote}
            setTransferNote={setTransferNote}
            selectedSourceAccountId={selectedSourceAccountId}
            setSelectedSourceAccountId={setSelectedSourceAccountId}
            wallet={wallet}
            otherAccounts={otherAccounts}
            dailyTransferred={dailyTransferred}
            flowError={flowError}
            handleContinueTransferReview={handleContinueTransferReview}
          />
        </div>
      )}

      {/* SUBVIEW D: REQUEST & 50/50 SPLIT */}
      {activeSubroute === 'request' && (
        <div className="pay-subview card">
          <PayPageHeader
            title="Request & Split Bill"
            onBack={() => (onNavigateSubroute ? onNavigateSubroute(null) : null)}
          />
          <PayRequestBody
            requestMode={requestMode}
            setRequestMode={setRequestMode}
            handleSendRequest={handleSendRequest}
            requestRecipient={requestRecipient}
            setRequestRecipient={setRequestRecipient}
            combinedRecipientsList={combinedRecipientsList}
            requestAmount={requestAmount}
            setRequestAmount={setRequestAmount}
            requestSplitTotal={requestSplitTotal}
            setRequestSplitTotal={setRequestSplitTotal}
            requestNote={requestNote}
            setRequestNote={setRequestNote}
            flowError={flowError}
            isSendingRequest={isSendingRequest}
          />
        </div>
      )}

      {/* SUBVIEW E: FULL TRANSACTION HISTORY */}
      {activeSubroute === 'history' && (
        <div className="pay-subview card">
          <PayPageHeader
            title="Transaction History"
            onBack={() => (onNavigateSubroute ? onNavigateSubroute(null) : null)}
          />
          <PayHistoryBody
            historySearch={historySearch}
            setHistorySearch={setHistorySearch}
            historyFilter={historyFilter}
            setHistoryFilter={setHistoryFilter}
            filteredHistory={filteredHistory}
            walletUserId={wallet?.userId}
            openWalletReceiptById={openWalletReceiptById}
          />
        </div>
      )}

      {/* ============================================================== */}
      {/* MAIN OVERVIEW SCREEN (WHEN NO SUBROUTE ACTIVE)                 */}
      {/* ============================================================== */}
      {!activeSubroute && (
        <div className="pay-overview-content">
          {/* Clean Balance Header Hero with single "Demo money" pill */}
          <div className="card pay-balance-hero-card">
            <div className="pay-hero-balance-row">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem', flexWrap: 'wrap' }}>
                  <span className="pay-hero-balance-label" style={{ margin: 0 }}>Balance</span>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '0.12rem 0.5rem',
                      borderRadius: '999px',
                      background: 'color-mix(in srgb, var(--primary) 18%, transparent)',
                      color: 'var(--primary)'
                    }}
                  >
                    Demo money
                  </span>
                </div>
                <div className="pay-hero-balance-amount">
                  {formatRM(wallet?.balance ?? 100)}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleOpenAddMoney}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', minHeight: '44px' }}
                >
                  <PlusCircle size={15} /> Add money
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onNavigateSubroute ? onNavigateSubroute('history') : null}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', minHeight: '44px' }}
                >
                  <History size={15} /> History
                </button>
              </div>
            </div>
          </div>

          {/* 4 Big Action Buttons with Icons & One-Word Labels */}
          <div
            className="pay-tiles-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '0.65rem',
              marginBottom: '1rem'
            }}
          >
            <button
              type="button"
              className="card pay-action-tile"
              onClick={() => onNavigateSubroute ? onNavigateSubroute('scan') : null}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                padding: '0.85rem 0.4rem',
                minHeight: '84px',
                cursor: 'pointer'
              }}
            >
              <div className="pay-tile-icon-box scan">
                <QrCode size={22} />
              </div>
              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)' }}>Scan</span>
            </button>

            <button
              type="button"
              className="card pay-action-tile"
              onClick={() => onNavigateSubroute ? onNavigateSubroute('my-qr') : null}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                padding: '0.85rem 0.4rem',
                minHeight: '84px',
                cursor: 'pointer'
              }}
            >
              <div className="pay-tile-icon-box myqr">
                <Sun size={22} />
              </div>
              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)' }}>My QR</span>
            </button>

            <button
              type="button"
              className="card pay-action-tile"
              onClick={() => onNavigateSubroute ? onNavigateSubroute('transfer') : null}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                padding: '0.85rem 0.4rem',
                minHeight: '84px',
                cursor: 'pointer'
              }}
            >
              <div className="pay-tile-icon-box transfer">
                <Send size={22} />
              </div>
              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)' }}>Transfer</span>
            </button>

            <button
              type="button"
              className="card pay-action-tile"
              onClick={() => onNavigateSubroute ? onNavigateSubroute('request') : null}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                padding: '0.85rem 0.4rem',
                minHeight: '84px',
                cursor: 'pointer'
              }}
            >
              <div className="pay-tile-icon-box request">
                <HandCoins size={22} />
              </div>
              <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)' }}>Request</span>
            </button>
          </div>

          {/* Phase 3: KampusKash Connect Demo P2P Wallet Panel (Strictly Isolated Social P2P Ledger) */}
          <DemoP2PWalletPanel
            onOpenChatWithFriend={(friendId) => {
              if (openChatWithFriend) openChatWithFriend(friendId);
              if (onNavigateTab) onNavigateTab('messages');
            }}
          />

          {/* Favourites & Quick Send Row */}
          <div className="card" style={{ marginBottom: '1.25rem' }}>
            <div className="card-title" style={{ marginBottom: '0.85rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Star size={16} color="#FBBF24" fill="#FBBF24" /> Favourites &amp; Recent Recipients
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigateSubroute ? onNavigateSubroute('transfer') : null}
              >
                Send New
              </button>
            </div>

            <div className="pay-recipients-pill-scroll">
              {combinedRecipientsList.length === 0 ? (
                <div className="pay-empty-note">
                  No recent transfers yet. Search a student above or scan a QR to get started!
                </div>
              ) : (
                combinedRecipientsList.map((p) => (
                  <div
                    key={p.id}
                    className="pay-recipient-chip"
                    onClick={() => {
                      setSelectedRecipient(p);
                      if (onNavigateSubroute) onNavigateSubroute('transfer');
                    }}
                  >
                    <UserAvatar avatar={p.avatarId || p.avatar || 'cat'} name={p.name || p.displayName} size={36} />
                    <div className="pay-chip-meta">
                      <strong>{p.name || p.displayName}</strong>
                      <small>@{p.handle}</small>
                    </div>
                    <button
                      type="button"
                      className={`pay-fav-star-btn ${favouritesMap[p.id] ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavourite(p);
                      }}
                      title={favouritesMap[p.id] ? 'Unpin favourite' : 'Star as favourite'}
                    >
                      <Star size={13} fill={favouritesMap[p.id] ? '#FBBF24' : 'none'} color="#FBBF24" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Pending Payment Requests Card */}
          {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
            <div className="card" style={{ marginBottom: '1.25rem' }}>
              <div className="card-title" style={{ marginBottom: '0.85rem' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Clock size={16} color="var(--primary)" /> Pending Requests
                </span>
                {incomingRequests.length > 0 && (
                  <span className="badge badge-expense">{incomingRequests.length} to pay</span>
                )}
              </div>

              {/* Incoming Requests to Settle */}
              {incomingRequests.map((reqItem) => (
                <div key={reqItem.id} className="pay-pending-req-row incoming">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      @{reqItem.requesterHandle} requested{' '}
                      <span style={{ color: 'var(--expense)' }}>RM {Number(reqItem.amount).toFixed(2)}</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {reqItem.note} Â· {new Date(reqItem.createdAt).toLocaleDateString('en-MY')}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleDeclinePendingRequest(reqItem)}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setAcceptingReq(reqItem);
                        setAcceptReqPin('');
                        setAcceptReqError('');
                      }}
                    >
                      Accept &amp; Pay
                    </button>
                  </div>
                </div>
              ))}

              {/* Accept Pending Request PIN Modal */}
              {acceptingReq && (
                <div className="pay-modal-backdrop" onClick={() => setAcceptingReq(null)}>
                  <div className="pay-modal-content card" onClick={(e) => e.stopPropagation()}>
                    <div className="pay-modal-header">
                      <h3>Pay Request to @{acceptingReq.requesterHandle}</h3>
                      <button type="button" className="btn-icon" onClick={() => setAcceptingReq(null)}>
                        <X size={18} />
                      </button>
                    </div>

                    <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      Amount: <strong>RM {Number(acceptingReq.amount).toFixed(2)}</strong>. Enter your demo 4-digit PIN to authorize payment.
                    </p>

                    <form onSubmit={handleConfirmAcceptPendingRequest}>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        className="form-control pay-pin-field"
                        placeholder="â€¢â€¢â€¢â€¢"
                        value={acceptReqPin}
                        onChange={(e) => setAcceptReqPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        autoFocus
                        required
                      />

                      {acceptReqError && <div className="pay-error-banner">{acceptReqError}</div>}

                      <div className="pay-modal-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setAcceptingReq(null)}
                          disabled={isAcceptingReq}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-primary" disabled={isAcceptingReq}>
                          {isAcceptingReq ? 'Paying...' : 'Authorize & Pay'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Recent Activity List Card */}
          <div className="card">
            <div className="card-title" style={{ marginBottom: '0.85rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <History size={16} color="var(--primary)" /> Recent Activity
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigateSubroute ? onNavigateSubroute('history') : null}
              >
                See all
              </button>
            </div>

            {allLedger.length === 0 ? (
              <div className="pay-empty-note">
                No transfers recorded yet. Try scanning a QR or sending demo money!
              </div>
            ) : (
              <div className="pay-history-list">
                {allLedger.slice(0, 5).map((item) => {
                  const isSent = item.senderId === wallet?.userId;
                  const isTopup = item.type === 'topup';
                  return (
                    <div
                      key={item.id}
                      className="pay-history-item-row"
                      onClick={() => openWalletReceiptById ? openWalletReceiptById(item.id) : null}
                    >
                      <div className="pay-history-item-icon">
                        {isTopup ? (
                          <PlusCircle size={18} color="var(--primary)" />
                        ) : isSent ? (
                          <ArrowUpRight size={18} color="var(--expense)" />
                        ) : (
                          <ArrowDownLeft size={18} color="var(--income)" />
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="pay-history-title">
                          {isTopup
                            ? item.senderName || 'Added Demo Money'
                            : isSent
                              ? `To: ${item.receiverName || item.receiverHandle}`
                              : `From: ${item.senderName || item.senderHandle}`}
                        </div>
                        <div className="pay-history-meta">
                          {new Date(item.createdAt).toLocaleDateString('en-MY', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div
                          className="pay-history-amount"
                          style={{
                            color: isSent && !isTopup ? 'var(--expense)' : 'var(--income)'
                          }}
                        >
                          {isSent && !isTopup ? '-' : '+'} RM {Number(item.amount).toFixed(2)}
                        </div>
                      </div>
                      <ChevronRight size={14} color="var(--text-muted)" />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Responsive QR frame & mobile bottom nav clearance (main styles in src/styles/pay.css) */}
      <style>{`
        .pay-qr-display-frame {
          width: min(220px, 100%);
          max-width: 220px;
          aspect-ratio: 1 / 1;
          height: auto;
          margin: 0 auto;
          padding: 14px;
          background: #FFFFFF;
          border: 1.5px solid #CBD5E1;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-sizing: border-box;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.06);
        }
        @media (max-width: 900px) {
          .pay-view-container {
            padding-bottom: calc(var(--mobile-nav-clearance, 88px) + 3.5rem + env(safe-area-inset-bottom, 0px));
          }
        }
        @media (max-width: 480px) {
          .pay-qr-display-frame {
            width: min(196px, 100%);
            max-width: 196px;
            padding: 12px;
          }
        }
      `}</style>
    </div>
  );
}
