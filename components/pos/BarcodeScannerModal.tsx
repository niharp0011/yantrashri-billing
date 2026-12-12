'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ScanBarcode,
  Camera,
  CameraOff,
  Keyboard,
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  Plus,
} from 'lucide-react';
import { AppLoader } from '@/components/ui/AppLoader';
import { posCache } from '@/lib/cache/posCache';
import { parseSerializedBarcode, findProductForBarcode } from '@/lib/pos/barcode';
import type { ScanAddResult } from './POSView';
import { toast } from 'sonner';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProductScanned: (product: any, rawBarcode: string) => ScanAddResult;
  scannedCountInSession?: number;
}

interface ScanFeedback {
  type: 'success' | 'info' | 'error';
  message: string;
  code: string;
  timestamp: string;
}

const NATIVE_BARCODE_FORMATS = [
  'code_128',
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_39',
  'qr_code',
] as const;

/**
 * Play a short Web Audio beep to confirm barcode lookup outcome.
 */
function playScanBeep(success: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = success ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(success ? 1280 : 320, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.1 : 0.18));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.11 : 0.19));

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 250);
  } catch {
    // Ignore audio context restrictions
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  onClose,
  onProductScanned,
  scannedCountInSession = 0,
}) => {
  const [manualCode, setManualCode] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);

  // Camera state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraPermission, setCameraPermission] = useState<'unknown' | 'prompt' | 'granted' | 'denied'>('unknown');
  const [scannerEngine, setScannerEngine] = useState<'native' | 'html5-qrcode' | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const contrastCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafTimerRef = useRef<number | null>(null);
  const scannerRef = useRef<any>(null);
  const inFlightRef = useRef(false);
  const lastCameraScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const pendingUnknownRef = useRef<{ code: string; count: number; at: number } | null>(null);
  const readerContainerId = 'yantrashri-barcode-camera-reader';

  // Keep USB/manual input focused when modal opens or after each scan
  const focusManualInput = useCallback(() => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  }, []);

  const stopCamera = useCallback(async () => {
    if (rafTimerRef.current !== null) {
      cancelAnimationFrame(rafTimerRef.current);
      rafTimerRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    pendingUnknownRef.current = null;
    const instance = scannerRef.current;
    scannerRef.current = null;
    setIsCameraActive(false);
    setIsStartingCamera(false);
    setScannerEngine(null);

    if (instance) {
      try {
        if (typeof instance.isScanning === 'boolean' ? instance.isScanning : true) {
          await instance.stop();
        }
      } catch {
        // Scanner may already be stopped
      }
      try {
        await instance.clear();
      } catch {
        // Ignore clear errors on unmount
      }
    }
  }, []);

  const checkCameraPermissionStatus = useCallback(async (): Promise<'unknown' | 'prompt' | 'granted' | 'denied'> => {
    try {
      if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
        return 'unknown';
      }
      const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
      setCameraPermission(status.state);
      status.onchange = () => {
        setCameraPermission(status.state);
        if (status.state === 'granted') {
          setCameraError(null);
        }
      };
      return status.state;
    } catch {
      return 'unknown';
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setFeedback(null);
      setCameraError(null);
      pendingUnknownRef.current = null;
      checkCameraPermissionStatus();
      focusManualInput();
    } else {
      setManualCode('');
      stopCamera();
    }
  }, [isOpen, checkCameraPermissionStatus, focusManualInput, stopCamera]);

  // Cleanup camera cleanly on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Close modal on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onEsc, { capture: true });
    return () => window.removeEventListener('keydown', onEsc, { capture: true });
  }, [isOpen, onClose]);

  const processScannedCode = useCallback(
    async (rawCode: string, fromCamera = false) => {
      const code = rawCode.trim();
      if (!code || inFlightRef.current) return;

      const parsed = parseSerializedBarcode(code);
      const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const nowMs = Date.now();

      // 1.5s debounce on repeated frames of the exact same code while camera stays pointed at a barcode
      if (fromCamera) {
        if (lastCameraScanRef.current.code === parsed.normalizedFull && nowMs - lastCameraScanRef.current.at < 1500) {
          return;
        }
      }

      inFlightRef.current = true;
      setIsLookingUp(true);
      try {
        // 1. Instant lookup from in-memory POS cache (supports serialized barcodes like SKU#001)
        const cachedProducts = posCache.getProducts();
        let matched = cachedProducts ? findProductForBarcode(cachedProducts, parsed) : undefined;

        // 2. Live inventory fallback querying by base SKU / barcode
        if (!matched) {
          const searchTerm = parsed.baseCode || parsed.fullCode;
          const res = await fetch(`/api/products?search=${encodeURIComponent(searchTerm)}`);
          const data = await res.json();
          if (res.ok && Array.isArray(data.products)) {
            matched = findProductForBarcode(data.products, parsed);
          }
        }

        if (!matched) {
          // On webcam: require 2 consecutive matching frames to ignore transient blurry misreads
          if (fromCamera) {
            const prev = pendingUnknownRef.current;
            if (!prev || prev.code !== parsed.normalizedFull || nowMs - prev.at > 1500) {
              pendingUnknownRef.current = { code: parsed.normalizedFull, count: 1, at: nowMs };
              return;
            }
            pendingUnknownRef.current = null;
            lastCameraScanRef.current = { code: parsed.normalizedFull, at: nowMs };
          }

          playScanBeep(false);
          const msg = `Barcode / SKU "${parsed.fullCode}" not found in inventory.`;
          setFeedback({ type: 'error', message: msg, code: parsed.fullCode, timestamp: nowTime });
          toast.error(msg);
          return;
        }

        // Valid product resolved: clear any transient unknown read state and record cooldown timestamp
        pendingUnknownRef.current = null;
        if (fromCamera) {
          lastCameraScanRef.current = { code: parsed.normalizedFull, at: nowMs };
        }

        const scanOutcome = onProductScanned(matched, parsed.fullCode);

        if (scanOutcome.status === 'duplicate') {
          const dupMsg = `Already scanned in this bill — "${matched.name}" (${parsed.unitTag || parsed.fullCode})`;
          setFeedback({ type: 'info', message: dupMsg, code: parsed.fullCode, timestamp: nowTime });
          toast.info(`Already scanned in this bill (${parsed.unitTag || parsed.fullCode})`);
          return;
        }

        if (scanOutcome.status === 'out_of_stock') {
          playScanBeep(false);
          const stockMsg = `"${matched.name}" (${matched.sku}) has reached maximum available stock.`;
          setFeedback({ type: 'error', message: stockMsg, code: parsed.fullCode, timestamp: nowTime });
          return;
        }

        playScanBeep(true);
        const unitLabel = scanOutcome.unitTag ? ` • Unit ${scanOutcome.unitTag}` : '';
        const msg = `Added ${matched.name} (${matched.sku}${unitLabel}) — ₹${Number(matched.sellingPrice || 0).toFixed(2)}`;
        setFeedback({ type: 'success', message: msg, code: parsed.fullCode, timestamp: nowTime });
        toast.success(`Scanned: ${matched.name}${unitLabel}`);
      } catch {
        playScanBeep(false);
        const msg = `Failed to look up barcode "${parsed.fullCode}". Please try again.`;
        setFeedback({ type: 'error', message: msg, code: parsed.fullCode, timestamp: nowTime });
        toast.error(msg);
      } finally {
        inFlightRef.current = false;
        setIsLookingUp(false);
        if (!fromCamera) {
          setManualCode('');
          focusManualInput();
        }
      }
    },
    [onProductScanned, focusManualInput]
  );

  const processScanRef = useRef(processScannedCode);
  useEffect(() => {
    processScanRef.current = processScannedCode;
  }, [processScannedCode]);

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await processScannedCode(manualCode, false);
  };

  /**
   * Initialize native Chromium/Electron BarcodeDetector with full-frame + contrast-boosted alternate passes (~25-30 FPS).
   */
  const tryStartNativeDetector = async (stream: MediaStream): Promise<boolean> => {
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
    if (!BarcodeDetectorCtor || !videoRef.current) return false;

    try {
      let detectorFormats: string[] = [...NATIVE_BARCODE_FORMATS];
      if (typeof BarcodeDetectorCtor.getSupportedFormats === 'function') {
        const supported: string[] = await BarcodeDetectorCtor.getSupportedFormats();
        detectorFormats = NATIVE_BARCODE_FORMATS.filter((f) => supported.includes(f));
        if (detectorFormats.length === 0) return false;
      }

      const detector = new BarcodeDetectorCtor({ formats: detectorFormats });
      const videoEl = videoRef.current;

      if (!contrastCanvasRef.current) {
        contrastCanvasRef.current = document.createElement('canvas');
      }
      const canvas = contrastCanvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: false });

      mediaStreamRef.current = stream;
      videoEl.srcObject = stream;
      await videoEl.play();

      setScannerEngine('native');
      setIsCameraActive(true);

      let lastDetectAt = 0;
      let frameIndex = 0;

      const detectFrame = async (timestamp: number) => {
        if (!mediaStreamRef.current || !videoRef.current) return;
        // ~28 FPS loop (35ms interval) alternating raw full-frame video and contrast-boosted canvas
        if (timestamp - lastDetectAt >= 35 && videoRef.current.readyState >= 2) {
          lastDetectAt = timestamp;
          frameIndex++;

          try {
            let detected = await detector.detect(videoRef.current);

            // Second-pass contrast boost on full-frame canvas for long-range / low-contrast printed barcodes
            if ((!Array.isArray(detected) || detected.length === 0) && ctx && frameIndex % 2 === 0) {
              const vw = videoRef.current.videoWidth || 1280;
              const vh = videoRef.current.videoHeight || 720;
              const targetW = Math.min(vw, 1280);
              const targetH = Math.round((vh * targetW) / vw);
              if (canvas.width !== targetW || canvas.height !== targetH) {
                canvas.width = targetW;
                canvas.height = targetH;
              }
              ctx.filter = 'grayscale(100%) contrast(175%) brightness(105%)';
              ctx.drawImage(videoRef.current, 0, 0, targetW, targetH);
              detected = await detector.detect(canvas);
            }

            if (Array.isArray(detected) && detected.length > 0 && detected[0]?.rawValue) {
              processScanRef.current(String(detected[0].rawValue), true);
            }
          } catch {
            // Ignore transient frame decode errors
          }
        }
        rafTimerRef.current = requestAnimationFrame(detectFrame);
      };

      rafTimerRef.current = requestAnimationFrame(detectFrame);
      return true;
    } catch {
      return false;
    }
  };

  const acquireHighResCameraStream = async (): Promise<MediaStream> => {
    try {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { min: 1280, ideal: 1920 },
          height: { min: 720, ideal: 1080 },
        },
        audio: false,
      });
    } catch (err: any) {
      if (err?.name === 'OverconstrainedError') {
        return navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      }
      throw err;
    }
  };

  const handleStartCamera = async () => {
    if (isStartingCamera || isCameraActive) return;
    setCameraError(null);
    pendingUnknownRef.current = null;
    setIsStartingCamera(true);

    try {
      const currentPerm = await checkCameraPermissionStatus();
      if (currentPerm === 'denied') {
        setCameraPermission('denied');
        setCameraError(
          'Camera access is blocked by your browser. Click the lock / tune icon next to the URL bar, set Camera to "Allow", then click Retry Permission.'
        );
        return;
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser context. Open via localhost or HTTPS, or use USB/Manual entry above.'
        );
        return;
      }

      const stream = await acquireHighResCameraStream();
      setCameraPermission('granted');

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
        videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' } as any] }).catch(() => {});
      }

      // Prefer native BarcodeDetector when available for near-instant full-frame 1D/QR detection
      const nativeStarted = await tryStartNativeDetector(stream);
      if (nativeStarted) {
        return;
      }

      // Fallback to Html5Qrcode with full-frame wide scanning (no small qrbox crop), disableFlip: true, fps: 25
      const selectedDeviceId = videoTrack?.getSettings?.().deviceId;
      stream.getTracks().forEach((track) => track.stop());

      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
      const html5QrCode = new Html5Qrcode(readerContainerId, {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
      });

      scannerRef.current = html5QrCode;
      setScannerEngine('html5-qrcode');

      await html5QrCode.start(
        selectedDeviceId || { facingMode: 'environment' },
        {
          fps: 25,
          disableFlip: true,
          aspectRatio: 16 / 9,
          videoConstraints: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        },
        (decodedText: string) => {
          processScanRef.current(decodedText, true);
        },
        () => {
          // Ignore per-frame decode misses while scanning
        }
      );

      setIsCameraActive(true);
    } catch (err: any) {
      await stopCamera();
      const updatedPerm = await checkCameraPermissionStatus();
      const rawName = (err?.name || '').toLowerCase();
      const rawMsg = (err?.message || String(err || '')).toLowerCase();

      if (
        updatedPerm === 'denied' ||
        rawName.includes('notallowed') ||
        rawName.includes('permissiondenied') ||
        rawMsg.includes('permission') ||
        rawMsg.includes('notallowed') ||
        rawMsg.includes('denied')
      ) {
        setCameraPermission('denied');
        setCameraError(
          'Camera permission denied. Click the lock / tune icon next to the URL bar, change Camera to "Allow", then click Retry Permission.'
        );
      } else if (rawName.includes('notfound') || rawMsg.includes('notfound') || rawMsg.includes('device')) {
        setCameraError('No webcam/camera detected on this device. Use USB/Manual Barcode input above.');
      } else if (rawName.includes('notreadable') || rawMsg.includes('in use') || rawMsg.includes('could not start')) {
        setCameraError('Camera is busy in another app or tab. Close the other app and click Retry Permission.');
      } else {
        setCameraError(err?.message || 'Unable to start camera scanner.');
      }
    } finally {
      setIsStartingCamera(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#222222]/60 backdrop-blur-xs p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Barcode Scanner"
        className="w-[95vw] sm:w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#FFFFFF] rounded-xl shadow-2xl border border-[#E5DFD7] my-auto animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#FAF8F5] border-b border-[#E5DFD7] flex items-center justify-between gap-2 sticky top-0 z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F5ECE2] text-[#A66A35] border border-[#E5DFD7] flex items-center justify-center shrink-0">
              <ScanBarcode className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#222222] leading-tight flex items-center gap-2">
                <span>Barcode Scanner</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#FFFFFF] border border-[#E5DFD7] font-mono text-[10px] text-[#5C5852]">
                  F12
                </kbd>
              </h3>
              <p className="text-[11px] text-[#5C5852]">
                Scan unique unit labels (#001) or base SKU via USB or webcam
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#5C5852] hover:text-[#222222] hover:bg-[#F2EEE8] transition-colors cursor-pointer"
            title="Close (Esc / F12)"
            aria-label="Close Barcode Scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Mode A: USB / Wireless Scanner & Manual Test Input */}
          <div className="p-3.5 rounded-lg border border-[#E5DFD7] bg-[#FAF8F5] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#222222] flex items-center gap-1.5">
                <Keyboard className="w-3.5 h-3.5 text-[#A66A35]" />
                <span>Mode A: USB / Wireless & Manual Entry</span>
              </span>
              <span className="text-[10px] font-semibold text-[#1E6F50] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-full">
                Auto-Focused
              </span>
            </div>

            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                autoFocus
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Scan SKU#001 or type barcode & press Enter..."
                className="flex-1 px-3 py-2.5 rounded-md border border-[#D4CCC0] bg-[#FFFFFF] text-base sm:text-xs font-mono font-semibold text-[#222222] placeholder:text-[#8A8278] focus:border-[#A66A35] focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={isLookingUp || !manualCode.trim()}
                className="px-3.5 py-2.5 rounded-md bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs disabled:opacity-50 cursor-pointer transition-all shrink-0 active:scale-[0.98]"
              >
                {isLookingUp ? (
                  <AppLoader size="sm" onDark />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>Add</span>
              </button>
            </form>
            <p className="text-[11px] text-[#5C5852]">
              Supports per-unit barcodes (e.g. <span className="font-mono font-semibold text-[#222222]">SKU-01#001</span>). Duplicate scans of the same code are blocked within a bill.
            </p>
          </div>

          {/* Scan Feedback Banner */}
          {feedback && (
            <div
              className={`p-2.5 rounded-lg border flex items-start justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#1E6F50]'
                  : feedback.type === 'info'
                    ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              }`}
            >
              <div className="flex items-start gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : feedback.type === 'info' ? (
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-bold">{feedback.message}</div>
                  <div className="text-[10px] opacity-80 font-mono">
                    Code: {feedback.code} • {feedback.timestamp}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Mode B: Laptop Webcam / Camera Scanner */}
          <div className="p-3.5 rounded-lg border border-[#E5DFD7] bg-[#FFFFFF] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#222222] flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#A66A35]" />
                  <span>Mode B: Webcam / Camera Scanner</span>
                </span>
                {isCameraActive && scannerEngine && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F5ECE2] text-[#805025] border border-[#E5DFD7]">
                    {scannerEngine === 'native' ? 'HD Full-Frame AI' : 'Full-Frame 25fps'}
                  </span>
                )}
              </div>

              {isCameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="px-3 py-1.5 rounded-md bg-[#222222] hover:bg-[#333333] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98]"
                >
                  <CameraOff className="w-3.5 h-3.5" />
                  <span>Stop Camera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  disabled={isStartingCamera}
                  className="px-3 py-1.5 rounded-md bg-[#F5ECE2] hover:bg-[#EADBC9] text-[#805025] border border-[#D4CCC0] font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 active:scale-[0.98]"
                >
                  {isStartingCamera ? (
                    <AppLoader size="sm" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>{isStartingCamera ? 'Starting...' : 'Start Camera'}</span>
                </button>
              )}
            </div>

            {(cameraError || cameraPermission === 'denied') && (
              <div className="p-3 rounded-md bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-[11px] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {cameraError ||
                      'Camera access is blocked. Click the lock / tune icon next to the URL bar, set Camera to "Allow", then click Retry Permission.'}
                  </span>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleStartCamera}
                    disabled={isStartingCamera}
                    className="px-2.5 py-1 rounded bg-[#A66A35] hover:bg-[#805025] text-white font-bold text-[11px] cursor-pointer transition-colors disabled:opacity-50"
                  >
                    Retry Permission
                  </button>
                </div>
              </div>
            )}

            {/* Full-frame un-mirrored viewfinder container */}
            <div
              className={`rounded-lg overflow-hidden border border-[#E5DFD7] bg-[#18181B] relative ${
                isCameraActive || isStartingCamera ? 'min-h-[240px]' : 'hidden'
              }`}
            >
              {/* Native BarcodeDetector full-frame stream */}
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                style={{ transform: 'scaleX(1)' }}
                className={`w-full h-[240px] object-cover ${
                  scannerEngine === 'native' && isCameraActive ? 'block' : 'hidden'
                }`}
              />

              {/* Subtle wide alignment guide (full frame remains active for long-range detection) */}
              {scannerEngine === 'native' && isCameraActive && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-[88%] max-w-[360px] h-[140px] rounded-lg border-2 border-dashed border-[#A66A35]/85 relative">
                    <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 bg-[#A66A35]/70 animate-pulse" />
                  </div>
                </div>
              )}

              {/* Html5Qrcode fallback container (force non-mirrored video) */}
              <div
                id={readerContainerId}
                className={`w-full [&_video]:transform-[scaleX(1)]! ${
                  scannerEngine === 'native' ? 'hidden' : 'block'
                }`}
              />
            </div>

            {!isCameraActive && !isStartingCamera && !cameraError && cameraPermission !== 'denied' && (
              <div className="py-5 px-3 rounded-lg border border-dashed border-[#D4CCC0] bg-[#FAF8F5] text-center text-[#5C5852] space-y-1">
                <div>
                  Click <strong>Start Camera</strong> to scan EAN-13, Code 128, UPC, or QR labels from 30–50 cm away.
                </div>
                {cameraPermission === 'prompt' && (
                  <div className="text-[11px] text-[#805025] font-semibold">
                    Click Start Camera to allow camera access when prompted.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#FAF8F5] border-t border-[#E5DFD7] flex items-center justify-between text-[11px] text-[#5C5852]">
          <span>
            {scannedCountInSession > 0
              ? `${scannedCountInSession} unique barcode${scannedCountInSession === 1 ? '' : 's'} scanned in this bill`
              : 'Cart updates live with every unique scan'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-md border border-[#D4CCC0] bg-[#FFFFFF] hover:bg-[#F2EEE8] text-[#222222] font-bold cursor-pointer transition-colors"
          >
            Done (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
