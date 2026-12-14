// p/CameraScanner.tsx — مسح QR والباركود عبر مكتبة ZXing (تعمل على جميع المتصفحات)
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserCodeReader, BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType, type Result } from '@zxing/library';
import { Camera, Flashlight, FlashlightOff, X } from 'lucide-react';

const hints = new Map<DecodeHintType, unknown>();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.QR_CODE,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
]);
hints.set(DecodeHintType.TRY_HARDER, true);

const HD_VIDEO_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
};

const SAME_CODE_COOLDOWN_MS = 1800;

interface CameraScannerProps {
  onDetected: (value: string) => void;
  onClose?: () => void;
  autoStart?: boolean;
  continuous?: boolean;
}

export default function CameraScanner({ onDetected, onClose, autoStart = false, continuous = false }: CameraScannerProps) {
  const [active, setActive] = useState(autoStart);
  const [starting, setStarting] = useState(autoStart);
  const [error, setError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  const lastScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  useEffect(() => {
    onDetectedRef.current = onDetected;
    onCloseRef.current = onClose;
  }, [onDetected, onClose]);

  const stop = useCallback(() => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // القارئ متوقف أصلاً
      }
      controlsRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
    setActive(false);
    setStarting(false);
  }, []);

  const close = useCallback(() => {
    stop();
    onCloseRef.current?.();
  }, [stop]);

  const start = () => {
    setError('');
    lastScanRef.current = { text: '', at: 0 };
    setStarting(true);
    setActive(true);
  };

  useEffect(() => {
    if (!active) return;
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;
    const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 180 });

    const handleResult = (result: Result | undefined) => {
      if (cancelled || !result) return;
      const text = result.getText();
      if (!text) return;
      const now = Date.now();
      if (text === lastScanRef.current.text && now - lastScanRef.current.at < SAME_CODE_COOLDOWN_MS) return;
      lastScanRef.current = { text, at: now };
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(120);
      if (!continuous) {
        cancelled = true;
        stop();
        onCloseRef.current?.();
      }
      onDetectedRef.current(text);
    };

    const syncStreamState = () => {
      if (video.srcObject instanceof MediaStream) {
        streamRef.current = video.srcObject;
        setTorchSupported(BrowserCodeReader.mediaStreamIsTorchCompatible(video.srcObject));
      }
    };

    const run = async () => {
      try {
        const controls = await reader.decodeFromConstraints(HD_VIDEO_CONSTRAINTS, video, handleResult);
        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        syncStreamState();
        setStarting(false);
      } catch {
        if (cancelled) return;
        try {
          const controls = await reader.decodeFromVideoDevice(undefined, video, handleResult);
          if (cancelled) {
            controls.stop();
            return;
          }
          controlsRef.current = controls;
          syncStreamState();
          setStarting(false);
        } catch {
          if (!cancelled) {
            setStarting(false);
            setActive(false);
            setError('تعذر فتح الكاميرا — تأكد من منح إذن الكاميرا للموقع');
          }
        }
      }
    };

    void run();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, continuous, stop]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await BrowserCodeReader.mediaStreamSetTorch(track, next);
      setTorchOn(next);
    } catch {
      // الفلاش غير مدعوم على هذا المتصفح
    }
  };

  if (!active) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={start}
          disabled={starting}
          className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium px-4 py-3 rounded-xl transition-colors"
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          {starting ? 'جارٍ فتح الكاميرا...' : 'فتح الكاميرا لمسح رمز المنتج'}
        </button>
        {error && <p className="text-xs text-amber-600 leading-relaxed">{error}</p>}
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl overflow-hidden bg-black">
      <style>{`
        @keyframes scanner-laser { 0%, 100% { top: 12%; } 50% { top: 88%; } }
        .animate-scanner-laser { animation: scanner-laser 1.8s ease-in-out infinite; }
      `}</style>
      <video ref={videoRef} className="w-full aspect-[4/3] object-cover" playsInline muted />
      <div className="absolute inset-x-5 top-1/2 -translate-y-1/2 h-28 border-2 border-white/80 rounded-lg pointer-events-none overflow-hidden">
        <span className="animate-scanner-laser absolute inset-x-2 h-0.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
      </div>
      <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-black/60 text-white rounded-lg px-2 py-1">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-[11px]">{starting ? 'جارٍ تشغيل الكاميرا...' : 'جارٍ المسح...'}</span>
      </div>
      <div className="absolute top-2 left-2 flex items-center gap-1.5">
        {torchSupported && (
          <button
            type="button"
            onClick={toggleTorch}
            aria-label={torchOn ? 'إطفاء الفلاش' : 'تشغيل الفلاش'}
            className={`p-2 rounded-lg transition-colors ${torchOn ? 'bg-amber-400 text-slate-900' : 'bg-black/60 text-white'}`}
          >
            {torchOn ? <FlashlightOff className="w-5 h-5" aria-hidden="true" /> : <Flashlight className="w-5 h-5" aria-hidden="true" />}
          </button>
        )}
        <button
          type="button"
          onClick={close}
          aria-label="إغلاق الكاميرا"
          className="p-2 bg-black/60 text-white rounded-lg transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <p className="absolute bottom-2 inset-x-2 text-center text-xs text-white/90 bg-black/50 rounded-lg py-1.5">
        قرّب الكاميرا (15–20 سم) حتى يملأ الباركود الإطار الأفقي
      </p>
    </div>
  );
}
