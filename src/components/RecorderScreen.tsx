import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Mic,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings as SettingsIcon,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { CameraFacing, Script, Settings } from '../types/telepronto';
import { buildColorFilterString, getColorFilterPreset } from '../utils/colorFilters';
import { PT_COPY, STUDIO_PREVIEW_PORTRAIT_URL } from '../utils/copy';
import {
  SPEED_MAX,
  SPEED_MIN,
  formatRecordingTimer,
  getSupportedZoomLevels,
  pickSupportedVideoMimeType,
} from '../utils/teleprompter';
import { AppearanceSheet } from './AppearanceSheet';
import { SpeedSheet } from './SpeedSheet';
import { TeleprompterOverlay } from './TeleprompterOverlay';

interface RecorderScreenProps {
  script: Script;
  settings: Settings;
  onUpdateSettings: (patch: Partial<Settings>) => void;
  onClose: () => void;
  onRecordingComplete: (payload: {
    blob: Blob;
    mimeType: string;
    durationSec: number;
    isDemoPreview: boolean;
    savedFromBackground: boolean;
  }) => void;
}

type CameraStatus = 'loading' | 'prompt' | 'live' | 'denied' | 'demo';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface ZoomRange {
  min: number;
  max: number;
  step: number;
}

export function RecorderScreen({
  script,
  settings,
  onUpdateSettings,
  onClose,
  onRecordingComplete,
}: RecorderScreenProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const demoRafRef = useRef<number | null>(null);
  const demoImageRef = useRef<HTMLImageElement | null>(null);
  const liveFilterRafRef = useRef<number | null>(null);
  const filterCanvasTrackRef = useRef<MediaStreamTrack | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number | null>(null);

  const colorSettingsRef = useRef({
    colorFilter: settings.colorFilter,
    colorFilterIntensity: settings.colorFilterIntensity,
  });

  const pinchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const currentZoomRef = useRef(1);
  const zoomApplyingRef = useRef(false);
  const zoomRangeRef = useRef<ZoomRange | null>(null);

  const recordingStartedAtRef = useRef<number | null>(null);
  const backgroundExitRef = useRef(false);
  const isRecordingRef = useRef(false);
  const isUnmountedRef = useRef(false);
  const hasMountedOnceRef = useRef(false);
  const countdownTimerRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);

  const [facing, setFacing] = useState<CameraFacing>('user');
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('loading');
  const [activeQualityLabel, setActiveQualityLabel] = useState<string>(settings.quality);
  const [zoomRange, setZoomRange] = useState<ZoomRange | null>(null);
  const [currentZoom, setCurrentZoom] = useState(1);
  const [micLevel, setMicLevel] = useState(0);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [isCompactLandscape, setIsCompactLandscape] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [sheet, setSheet] = useState<'none' | 'appearance' | 'speed'>('none');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [cameraErrorDetail, setCameraErrorDetail] = useState<string | null>(null);

  // Detect phone rotated horizontally (keeps tall vertical studio frame on desktop monitors)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(orientation: landscape) and (max-height: 560px)');
    const update = () => setIsCompactLandscape(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const stopMicMeter = useCallback(() => {
    if (micRafRef.current !== null) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(
    (stream: MediaStream) => {
      stopMicMeter();
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        setHasAudioTrack(false);
        return;
      }
      setHasAudioTrack(true);
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        micCtxRef.current = ctx;

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i += 1) {
            const centered = (data[i] - 128) / 128;
            sumSq += centered * centered;
          }
          const rms = Math.sqrt(sumSq / data.length);
          const scaled = Math.min(100, Math.round(rms * 320));
          setMicLevel(scaled);
          micRafRef.current = window.requestAnimationFrame(tick);
        };
        micRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Silent fallback if AudioContext is blocked
      }
    },
    [stopMicMeter],
  );

  const attachStreamToVideo = useCallback((stream: MediaStream | null) => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    if (stream) {
      video.muted = true;
      video.playsInline = true;
      video.play().catch(() => {
        // Retry once metadata finishes loading on mobile PWAs
      });
    }
  }, []);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    currentZoomRef.current = currentZoom;
  }, [currentZoom]);

  useEffect(() => {
    zoomRangeRef.current = zoomRange;
  }, [zoomRange]);

  useEffect(() => {
    colorSettingsRef.current = {
      colorFilter: settings.colorFilter,
      colorFilterIntensity: settings.colorFilterIntensity,
    };
  }, [settings.colorFilter, settings.colorFilterIntensity]);

  const stopCameraStream = useCallback(() => {
    stopMicMeter();
    setHasAudioTrack(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, [stopMicMeter]);

  const stopDemoCanvasLoop = useCallback(() => {
    if (demoRafRef.current !== null) {
      window.cancelAnimationFrame(demoRafRef.current);
      demoRafRef.current = null;
    }
  }, []);

  const stopLiveFilterLoop = useCallback(() => {
    if (liveFilterRafRef.current !== null) {
      window.cancelAnimationFrame(liveFilterRafRef.current);
      liveFilterRafRef.current = null;
    }
    if (filterCanvasTrackRef.current) {
      filterCanvasTrackRef.current.stop();
      filterCanvasTrackRef.current = null;
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake Lock opcional
    }
  }, []);

  const applyHardwareZoom = useCallback(async (requestedZoom: number) => {
    const range = zoomRangeRef.current;
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (!range || !videoTrack || typeof videoTrack.applyConstraints !== 'function') return;

    const clamped = Math.min(range.max, Math.max(range.min, requestedZoom));
    const step = range.step > 0 ? range.step : 0.1;
    const stepped = Math.round(clamped / step) * step;
    const finalZoom = Math.min(range.max, Math.max(range.min, Number(stepped.toFixed(2))));

    setCurrentZoom(finalZoom);
    currentZoomRef.current = finalZoom;

    if (zoomApplyingRef.current) return;
    zoomApplyingRef.current = true;
    try {
      await videoTrack.applyConstraints({
        advanced: [{ zoom: finalZoom } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore transient zoom constraint rejections on mobile sensors
    } finally {
      zoomApplyingRef.current = false;
    }
  }, []);

  const startDemoCanvasLoop = useCallback(() => {
    stopDemoCanvasLoop();
    const canvas = demoCanvasRef.current;
    if (!canvas) return;
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.src = STUDIO_PREVIEW_PORTRAIT_URL;
    demoImageRef.current = img;

    const startTime = performance.now();
    const drawFrame = (now: number) => {
      const t = (now - startTime) / 1000;
      ctx.filter = 'none';
      ctx.fillStyle = '#111312';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (img.complete && img.naturalWidth > 0) {
        const { colorFilter, colorFilterIntensity } = colorSettingsRef.current;
        const filterStr = buildColorFilterString(colorFilter, colorFilterIntensity);
        ctx.filter = filterStr;
        const scale = 1.02 + Math.sin(t * 0.9) * 0.006;
        const imgAspect = img.naturalWidth / img.naturalHeight;
        const canvasAspect = canvas.width / canvas.height;
        let drawW = canvas.width;
        let drawH = canvas.height;
        if (imgAspect > canvasAspect) {
          drawH = canvas.height * scale;
          drawW = drawH * imgAspect;
        } else {
          drawW = canvas.width * scale;
          drawH = drawW / imgAspect;
        }
        const dx = (canvas.width - drawW) / 2;
        const dy = (canvas.height - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        ctx.filter = 'none';
      }

      demoRafRef.current = window.requestAnimationFrame(drawFrame);
    };

    demoRafRef.current = window.requestAnimationFrame(drawFrame);
  }, [stopDemoCanvasLoop]);

  const startLiveFilterLoop = useCallback((): MediaStream | null => {
    stopLiveFilterLoop();
    const canvas = demoCanvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video || typeof canvas.captureStream !== 'function') {
      return null;
    }

    const rawW = video.videoWidth || 720;
    const rawH = video.videoHeight || 1280;
    const maxEdge = Math.max(rawW, rawH);
    const scale = maxEdge > 1280 ? 1280 / maxEdge : 1;
    canvas.width = Math.max(2, Math.round(rawW * scale));
    canvas.height = Math.max(2, Math.round(rawH * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const drawLiveFrame = () => {
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const curMax = Math.max(video.videoWidth, video.videoHeight);
        const curScale = curMax > 1280 ? 1280 / curMax : 1;
        const curW = Math.max(2, Math.round(video.videoWidth * curScale));
        const curH = Math.max(2, Math.round(video.videoHeight * curScale));
        if (canvas.width !== curW || canvas.height !== curH) {
          canvas.width = curW;
          canvas.height = curH;
        }
        const { colorFilter, colorFilterIntensity } = colorSettingsRef.current;
        ctx.filter = buildColorFilterString(colorFilter, colorFilterIntensity);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        ctx.filter = 'none';
      }
      liveFilterRafRef.current = window.requestAnimationFrame(drawLiveFrame);
    };

    liveFilterRafRef.current = window.requestAnimationFrame(drawLiveFrame);

    const canvasStream = canvas.captureStream(24);
    const combined = new MediaStream();
    const [canvasVideoTrack] = canvasStream.getVideoTracks();
    if (canvasVideoTrack) {
      filterCanvasTrackRef.current = canvasVideoTrack;
      combined.addTrack(canvasVideoTrack);
    }
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((track) => combined.addTrack(track));
    }
    return combined;
  }, [stopLiveFilterLoop]);

  const startCamera = useCallback(
    async (targetFacing: CameraFacing) => {
      stopCameraStream();
      stopDemoCanvasLoop();
      setErrorBanner(null);
      setCameraErrorDetail(null);
      setZoomRange(null);
      setCurrentZoom(1);
      setCameraStatus('loading');

      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setCameraErrorDetail(
          'A câmara exige ligação segura (HTTPS). Abra o endereço oficial https:// no telemóvel.',
        );
        setCameraStatus('denied');
        return;
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setCameraStatus('demo');
        setActiveQualityLabel('720p');
        return;
      }

      const isPermissionError = (err: unknown) => {
        const name = err instanceof DOMException ? err.name : '';
        return (
          name === 'NotAllowedError' ||
          name === 'PermissionDeniedError' ||
          name === 'SecurityError'
        );
      };

      try {
        let stream: MediaStream | null = null;
        let audioUnavailable = false;

        // Avoid forced portrait width/height so mobile sensors never start digitally zoomed/cropped
        const attempts: Array<{
          videoOnly?: boolean;
          constraints: MediaStreamConstraints;
        }> = [
          {
            constraints: {
              video: { facingMode: { ideal: targetFacing } },
              audio: true,
            },
          },
          {
            videoOnly: true,
            constraints: {
              video: { facingMode: { ideal: targetFacing } },
              audio: false,
            },
          },
          {
            videoOnly: true,
            constraints: {
              video: true,
              audio: false,
            },
          },
        ];

        let lastError: unknown = null;
        for (const attempt of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
            audioUnavailable = Boolean(attempt.videoOnly);
            break;
          } catch (err) {
            lastError = err;
            if (isPermissionError(err)) {
              throw err;
            }
          }
        }

        if (!stream) {
          throw lastError ?? new Error('Camera unavailable');
        }

        if (isUnmountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoTrack = stream.getVideoTracks()[0];
        let resolvedQuality = settings.quality;
        if (videoTrack) {
          const caps =
            typeof videoTrack.getCapabilities === 'function'
              ? (videoTrack.getCapabilities() as MediaTrackCapabilities & {
                  zoom?: { min?: number; max?: number; step?: number };
                })
              : undefined;

          if (
            caps?.zoom &&
            typeof caps.zoom.min === 'number' &&
            typeof caps.zoom.max === 'number' &&
            caps.zoom.max > caps.zoom.min
          ) {
            const nextRange: ZoomRange = {
              min: caps.zoom.min,
              max: caps.zoom.max,
              step:
                typeof caps.zoom.step === 'number' && caps.zoom.step > 0
                  ? caps.zoom.step
                  : 0.1,
            };
            const baseZoom =
              nextRange.min <= 1 && nextRange.max >= 1 ? 1 : nextRange.min;
            setZoomRange(nextRange);
            zoomRangeRef.current = nextRange;
            setCurrentZoom(baseZoom);
            currentZoomRef.current = baseZoom;
            if (typeof videoTrack.applyConstraints === 'function') {
              await videoTrack
                .applyConstraints({
                  advanced: [{ zoom: baseZoom } as MediaTrackConstraintSet],
                })
                .catch(() => {});
            }
          }

          const trackSettings =
            typeof videoTrack.getSettings === 'function' ? videoTrack.getSettings() : {};
          const w = trackSettings.width ?? 0;
          const h = trackSettings.height ?? 0;
          if (w > 0 && h > 0) {
            resolvedQuality = Math.min(w, h) >= 1000 || Math.max(w, h) >= 1600 ? '1080p' : '720p';
          }
        }

        streamRef.current = stream;
        setActiveQualityLabel(resolvedQuality);
        attachStreamToVideo(stream);
        startMicMeter(stream);
        setCameraStatus('live');
        if (audioUnavailable) {
          setErrorBanner('Microfone indisponível — a câmara está ativa sem áudio.');
        }
      } catch (err) {
        if (isUnmountedRef.current) return;
        if (isPermissionError(err)) {
          const name = err instanceof DOMException ? err.name : '';
          setCameraErrorDetail(
            name === 'SecurityError'
              ? 'O navegador bloqueou o acesso à câmara. Permita a câmara e o microfone nas definições do telefone.'
              : null,
          );
          setCameraStatus('denied');
        } else {
          setCameraStatus('demo');
          setActiveQualityLabel('720p');
        }
      }
    },
    [attachStreamToVideo, settings.quality, startMicMeter, stopCameraStream, stopDemoCanvasLoop],
  );

  useEffect(() => {
    isUnmountedRef.current = false;
    acquireWakeLock();

    const init = async () => {
      if (!hasMountedOnceRef.current) {
        hasMountedOnceRef.current = true;
        try {
          if (
            navigator.permissions &&
            typeof navigator.permissions.query === 'function'
          ) {
            const camPerm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            if (isUnmountedRef.current) return;
            if (camPerm.state === 'prompt') {
              setCameraStatus('prompt');
              return;
            }
          }
        } catch {
          // Safari/some WebViews throw on camera permission query
        }
      }
      startCamera(facing);
    };

    init();

    return () => {
      isUnmountedRef.current = true;
      if (countdownTimerRef.current) window.clearTimeout(countdownTimerRef.current);
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      stopCameraStream();
      stopDemoCanvasLoop();
      stopLiveFilterLoop();
      releaseWakeLock();
    };
  }, [
    facing,
    startCamera,
    acquireWakeLock,
    stopCameraStream,
    stopDemoCanvasLoop,
    stopLiveFilterLoop,
    releaseWakeLock,
  ]);

  useEffect(() => {
    if (cameraStatus === 'live' && streamRef.current) {
      attachStreamToVideo(streamRef.current);
    }
    if (cameraStatus === 'demo') {
      startDemoCanvasLoop();
    } else {
      stopDemoCanvasLoop();
    }
  }, [attachStreamToVideo, cameraStatus, startDemoCanvasLoop, stopDemoCanvasLoop]);

  const finishRecording = useCallback(
    (mimeType: string, isDemoPreview: boolean, savedFromBackground: boolean) => {
      const startedAt = recordingStartedAtRef.current;
      const durationSec = startedAt
        ? Math.max(1, (Date.now() - startedAt) / 1000)
        : Math.max(1, elapsedSec);
      const chunks = recordedChunksRef.current;
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });

      recordedChunksRef.current = [];
      recordingStartedAtRef.current = null;
      stopLiveFilterLoop();
      setIsRecording(false);
      setIsScrolling(false);
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }

      onRecordingComplete({
        blob,
        mimeType: mimeType || 'video/webm',
        durationSec,
        isDemoPreview,
        savedFromBackground,
      });
    },
    [elapsedSec, onRecordingComplete, stopLiveFilterLoop],
  );

  const stopRecording = useCallback(
    (fromBackground = false) => {
      backgroundExitRef.current = fromBackground;
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          if (typeof recorder.requestData === 'function') {
            recorder.requestData();
          }
          recorder.stop();
          return;
        } catch {
          // Fallback below
        }
      }
      if (isRecordingRef.current) {
        finishRecording('video/webm', cameraStatus === 'demo', fromBackground);
      }
    },
    [cameraStatus, finishRecording],
  );

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && isRecordingRef.current) {
        stopRecording(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [stopRecording]);

  const beginCapture = useCallback(() => {
    setErrorBanner(null);
    recordedChunksRef.current = [];
    const isDemo = cameraStatus === 'demo';
    let sourceStream: MediaStream | null = streamRef.current;

    if (
      isDemo &&
      demoCanvasRef.current &&
      typeof demoCanvasRef.current.captureStream === 'function'
    ) {
      sourceStream = demoCanvasRef.current.captureStream(24);
    } else if (!isDemo && colorSettingsRef.current.colorFilter !== 'original') {
      const filteredStream = startLiveFilterLoop();
      if (filteredStream) {
        sourceStream = filteredStream;
      }
    }

    const sourceHasAudio = Boolean(sourceStream && sourceStream.getAudioTracks().length > 0);
    const mimeType = pickSupportedVideoMimeType(
      typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
        ? (m) => MediaRecorder.isTypeSupported(m)
        : undefined,
      sourceHasAudio,
    );

    if (sourceStream && typeof MediaRecorder !== 'undefined') {
      let recorder: MediaRecorder | null = null;
      try {
        recorder = mimeType
          ? new MediaRecorder(sourceStream, { mimeType })
          : new MediaRecorder(sourceStream);
      } catch {
        try {
          recorder = new MediaRecorder(sourceStream);
        } catch {
          recorder = null;
        }
      }

      if (recorder) {
        const activeRecorder = recorder;
        activeRecorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            recordedChunksRef.current.push(event.data);
          }
        };
        activeRecorder.onstop = () => {
          finishRecording(
            activeRecorder.mimeType || mimeType || 'video/webm',
            isDemo,
            backgroundExitRef.current,
          );
        };
        activeRecorder.onerror = () => {
          setErrorBanner('Erro durante a gravação. A guardar o que já foi captado.');
          finishRecording(activeRecorder.mimeType || mimeType || 'video/webm', isDemo, false);
        };

        mediaRecorderRef.current = activeRecorder;
        try {
          activeRecorder.start(250);
        } catch {
          mediaRecorderRef.current = null;
        }
      } else {
        mediaRecorderRef.current = null;
      }
    } else {
      mediaRecorderRef.current = null;
    }

    recordingStartedAtRef.current = Date.now();
    setElapsedSec(0);
    setIsRecording(true);
    setIsScrolling(true);
    setSheet('none');

    if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
    timerIntervalRef.current = window.setInterval(() => {
      if (recordingStartedAtRef.current) {
        setElapsedSec((Date.now() - recordingStartedAtRef.current) / 1000);
      }
    }, 250);
  }, [cameraStatus, finishRecording, startLiveFilterLoop]);

  const handleRecordButton = () => {
    if (countdown !== null) {
      if (countdownTimerRef.current) window.clearTimeout(countdownTimerRef.current);
      setCountdown(null);
      return;
    }
    if (isRecording) {
      stopRecording(false);
      return;
    }
    if (cameraStatus === 'denied' || cameraStatus === 'prompt' || cameraStatus === 'loading') {
      return;
    }

    setResetSignal((n) => n + 1);
    setSheet('none');
    let remaining = settings.countdown;
    setCountdown(remaining);

    const step = () => {
      remaining -= 1;
      if (remaining <= 0) {
        setCountdown(null);
        beginCapture();
      } else {
        setCountdown(remaining);
        countdownTimerRef.current = window.setTimeout(step, 1000);
      }
    };
    countdownTimerRef.current = window.setTimeout(step, 1000);
  };

  const handleClose = () => {
    if (countdownTimerRef.current) window.clearTimeout(countdownTimerRef.current);
    if (isRecordingRef.current) {
      stopRecording(false);
      return;
    }
    onClose();
  };

  const handleSwitchCamera = () => {
    if (isRecording) return;
    setFacing((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const adjustSpeedBy = (delta: number) => {
    const next = Math.min(SPEED_MAX, Math.max(SPEED_MIN, settings.speed + delta));
    onUpdateSettings({ speed: next });
  };

  // Pinch-to-zoom handlers (before AND during recording)
  const getPinchDistance = (
    p1: { x: number; y: number },
    p2: { x: number; y: number },
  ) => Math.hypot(p2.x - p1.x, p2.y - p1.y);

  const handleCameraPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (cameraStatus !== 'live' || !zoomRangeRef.current) return;
    if ((event.target as HTMLElement).closest('button')) return;
    pinchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchPointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pinchPointersRef.current.values());
      const dist = getPinchDistance(p1, p2);
      if (dist > 0) {
        pinchStartRef.current = { dist, zoom: currentZoomRef.current };
      }
    }
  };

  const handleCameraPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pinchPointersRef.current.has(event.pointerId)) return;
    pinchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchPointersRef.current.size === 2 && pinchStartRef.current && zoomRangeRef.current) {
      const [p1, p2] = Array.from(pinchPointersRef.current.values());
      const dist = getPinchDistance(p1, p2);
      if (pinchStartRef.current.dist > 0) {
        const nextZoom = pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist);
        applyHardwareZoom(nextZoom);
      }
    }
  };

  const handleCameraPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pinchPointersRef.current.delete(event.pointerId);
    if (pinchPointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
  };

  const isNearLens = settings.mode === 'near-lens';
  const showMirroredPreview = cameraStatus === 'live' && facing === 'user';
  const activeFilterPreset = getColorFilterPreset(settings.colorFilter);
  const activeCssFilter = buildColorFilterString(
    settings.colorFilter,
    settings.colorFilterIntensity,
  );
  const previewFilterStyle = activeCssFilter !== 'none' ? { filter: activeCssFilter } : undefined;
  const zoomLevels = getSupportedZoomLevels(zoomRange?.min, zoomRange?.max);
  const showZoomControls = cameraStatus === 'live' && zoomLevels.length > 0;
  const recordDisabled =
    cameraStatus === 'denied' || cameraStatus === 'prompt' || cameraStatus === 'loading';

  const resolutionBadge = activeQualityLabel === '1080p' ? '1080×1920' : '720×1280';

  return (
    <div
      data-testid="recorder-screen"
      data-recording={isRecording ? 'true' : 'false'}
      data-camera-status={cameraStatus}
      data-color-filter={settings.colorFilter}
      data-orientation={isCompactLandscape ? 'landscape' : 'portrait'}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#111312] text-white flex items-center justify-center sm:p-4"
    >
      {/* Off-screen clean canvas for studio demo capture & optional baked color filter */}
      <canvas
        ref={demoCanvasRef}
        className="pointer-events-none fixed -left-[9999px] top-0 opacity-0"
        aria-hidden="true"
      />

      {/* Full-bleed mobile / centered vertical studio frame on desktop */}
      <div
        className={`relative flex h-full w-full overflow-hidden bg-[#111312] ${
          isCompactLandscape
            ? 'max-w-none max-h-none rounded-none border-0'
            : 'sm:h-full sm:max-h-[844px] sm:w-auto sm:aspect-[390/844] sm:rounded-[28px] sm:border sm:border-white/15'
        }`}
        onPointerDown={handleCameraPointerDown}
        onPointerMove={handleCameraPointerMove}
        onPointerUp={handleCameraPointerEnd}
        onPointerCancel={handleCameraPointerEnd}
        style={{ touchAction: showZoomControls ? 'none' : 'auto' }}
      >
        {/* Full-Bleed Camera Layer (always mounted, zero forced crop, object-contain) */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={(e) => {
            e.currentTarget.play().catch(() => {});
          }}
          style={previewFilterStyle}
          className={`absolute inset-0 z-0 h-full w-full bg-[#111312] transition-opacity duration-200 ${
            isCompactLandscape ? 'object-contain' : 'object-cover'
          } ${
            cameraStatus === 'live' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${showMirroredPreview ? '-scale-x-100' : ''}`}
        />

        {cameraStatus === 'demo' && (
          <img
            src={STUDIO_PREVIEW_PORTRAIT_URL}
            alt="Pré-visualização vertical de estúdio"
            referrerPolicy="no-referrer"
            style={previewFilterStyle}
            className="absolute inset-0 z-0 h-full w-full object-cover object-[center_35%]"
          />
        )}

        {/* UI-only 3x3 framing grid (NEVER recorded) */}
        {settings.showGrid && cameraStatus !== 'denied' && cameraStatus !== 'prompt' && (
          <div
            data-testid="framing-grid"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[12] grid grid-cols-3 grid-rows-3"
          >
            <div className="border-r border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-r border-b border-white/25" />
            <div className="border-b border-white/25" />
            <div className="border-r border-white/25" />
            <div className="border-r border-white/25" />
            <div />
          </div>
        )}

        {/* UI-only camera eye-line guide (NEVER recorded) */}
        {settings.showEyeGuide &&
          !isCompactLandscape &&
          cameraStatus !== 'denied' &&
          cameraStatus !== 'prompt' && (
            <div
              data-testid="eye-guide"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[13]"
            >
              <div className="absolute top-2 left-1/2 -translate-x-1/2 opacity-75">
                <div className="h-0 w-0 border-x-[5px] border-b-[6px] border-x-transparent border-b-white/90" />
              </div>
            </div>
          )}

        {/* Loading State */}
        {cameraStatus === 'loading' && (
          <div className="relative z-30 flex flex-1 items-center justify-center bg-[#111312]">
            <p className="text-[14px] text-white/75">A ligar câmara…</p>
          </div>
        )}

        {/* Pre-Permission Explanation State */}
        {cameraStatus === 'prompt' && (
          <div
            data-testid="camera-prompt-state"
            className="relative z-30 flex flex-1 items-center justify-center bg-[#111312] px-6 text-center"
          >
            <div className="w-full max-w-sm rounded-[16px] border border-white/15 bg-[#1B1E1C] p-6">
              <h1 className="text-[20px] font-semibold text-white">
                {PT_COPY.recorder.permissionPromptTitle}
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-white/75">
                {PT_COPY.recorder.permissionPromptBody}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => startCamera(facing)}
                  className="h-14 w-full rounded-[14px] bg-[#C4271B] px-5 text-[16px] font-semibold text-white hover:bg-[#A62016] cursor-pointer"
                >
                  Ativar câmara e microfone
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraStatus('demo');
                    setActiveQualityLabel('720p');
                  }}
                  className="h-12 w-full rounded-[14px] border border-white/25 px-5 text-[14.5px] font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  {PT_COPY.recorder.testWithoutCamera}
                </button>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="mt-3 h-12 w-full rounded-[14px] text-[14px] font-medium text-white/70 hover:text-white cursor-pointer"
              >
                Voltar
              </button>
            </div>
          </div>
        )}

        {/* Permission Denied State */}
        {cameraStatus === 'denied' && (
          <div
            data-testid="camera-denied-state"
            className="relative z-30 flex flex-1 items-center justify-center bg-[#111312] px-6 text-center"
          >
            <div className="w-full max-w-sm rounded-[16px] border border-white/15 bg-[#1B1E1C] p-6">
              <h1 className="text-[20px] font-semibold text-white">
                {PT_COPY.recorder.permissionDeniedTitle}
              </h1>
              <p className="mt-2.5 text-[14px] leading-relaxed text-white/75">
                {cameraErrorDetail || PT_COPY.recorder.permissionDeniedBody}
              </p>
              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => startCamera(facing)}
                  className="h-14 w-full rounded-[14px] bg-[#C4271B] px-5 text-[16px] font-semibold text-white hover:bg-[#A62016] cursor-pointer"
                >
                  {PT_COPY.recorder.tryAgain}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraStatus('demo');
                    setActiveQualityLabel('720p');
                  }}
                  className="h-12 w-full rounded-[14px] border border-white/25 px-5 text-[14.5px] font-medium text-white hover:bg-white/10 cursor-pointer"
                >
                  {PT_COPY.recorder.testWithoutCamera}
                </button>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="mt-3 h-12 w-full rounded-[14px] text-[14px] font-medium text-white/70 hover:text-white cursor-pointer"
              >
                Voltar
              </button>
            </div>
          </div>
        )}

        {/* PORTRAIT STUDIO LAYOUT (refined from attached image_5440ad10.png) */}
        {(cameraStatus === 'live' || cameraStatus === 'demo') && !isCompactLandscape && (
          <div className="relative z-20 flex h-full w-full flex-col pt-safe pb-safe">
            {/* Top floating bar: X close | Timer pill | Sliders */}
            <header className="relative z-30 flex shrink-0 items-center justify-between px-4 pt-3">
              <button
                type="button"
                onClick={handleClose}
                aria-label={PT_COPY.recorder.close}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#111312]/50 text-white backdrop-blur-md transition-colors hover:bg-[#111312]/75 cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </button>

              <div
                data-testid="recording-timer"
                aria-live="off"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-[#111312]/50 px-4 text-[14px] font-semibold text-white tabular-nums backdrop-blur-md"
              >
                {isRecording && (
                  <span className="h-2.5 w-2.5 rounded-full bg-[#C4271B]" aria-hidden="true" />
                )}
                <span>{formatRecordingTimer(elapsedSec)}</span>
              </div>

              <button
                type="button"
                onClick={() => setSheet(sheet === 'appearance' ? 'none' : 'appearance')}
                aria-label={PT_COPY.recorder.appearanceLabel}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#111312]/50 text-white backdrop-blur-md transition-colors hover:bg-[#111312]/75 cursor-pointer"
              >
                <SlidersHorizontal className="h-5 w-5" strokeWidth={1.85} aria-hidden="true" />
              </button>
            </header>

            {!isRecording && cameraStatus === 'demo' && (
              <div className="relative z-20 mt-2 flex justify-center">
                <span className="text-[11.5px] font-medium text-white/75 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                  {PT_COPY.recorder.demoBadge}
                </span>
              </div>
            )}

            {/* Frameless floating Teleprompter zone */}
            <div
              className={`relative z-10 mt-1 flex w-full px-1 ${
                isNearLens ? 'flex-1 min-h-0 flex-col justify-start' : 'flex-1 min-h-0 flex-col'
              }`}
            >
              <TeleprompterOverlay
                body={script.body}
                settings={settings}
                isScrolling={isScrolling}
                isRecording={isRecording}
                resetSignal={resetSignal}
                variant="portrait"
                onToggleScroll={() => setIsScrolling((prev) => !prev)}
              />
            </div>

            {/* Right-edge docked vertical zoom selector (only shown when hardware supports zoom) */}
            {showZoomControls && (
              <div
                data-testid="zoom-controls"
                role="group"
                aria-label="Zoom da câmara"
                className="absolute right-0 top-[51%] z-30 -translate-y-1/2 flex flex-col items-center gap-0.5 rounded-l-[18px] border-y border-l border-white/15 bg-[#111312]/60 py-1.5 pl-1 pr-0.5 backdrop-blur-md"
              >
                {zoomLevels.map((lvl) => {
                  const active = Math.abs(currentZoom - lvl) < 0.25;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => applyHardwareZoom(lvl)}
                      aria-pressed={active}
                      aria-label={`Zoom ${lvl}×`}
                      className={`inline-flex h-11 min-w-[44px] items-center justify-center rounded-[12px] px-1.5 text-[12.5px] font-semibold tabular-nums transition-colors cursor-pointer ${
                        active ? 'bg-white text-[#151716]' : 'text-white/75 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {lvl}×
                    </button>
                  );
                })}
              </div>
            )}

            {/* Slim vertical live microphone meter tucked near bottom-right edge */}
            {hasAudioTrack && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-3 bottom-32 z-20 flex flex-col items-center gap-1.5"
              >
                <div className="relative h-16 w-1.5 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-full bg-[#2FB36D] transition-all duration-75"
                    style={{ height: `${Math.max(10, micLevel)}%` }}
                  />
                </div>
                <Mic className="h-3.5 w-3.5 text-white/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]" strokeWidth={1.75} />
              </div>
            )}

            {/* Bottom symmetrical 5-control thumb dock */}
            <footer className="relative z-30 shrink-0 flex flex-col items-center gap-2 px-4 pb-5">
              {errorBanner && (
                <div
                  role="alert"
                  className="rounded-[12px] bg-[#C4271B] px-4 py-2 text-center text-[12.5px] font-medium text-white"
                >
                  {errorBanner}
                </div>
              )}

              {isRecording && !isScrolling && (
                <button
                  type="button"
                  onClick={() => setIsScrolling(true)}
                  className="mb-1 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/95 px-4 text-[12.5px] font-semibold text-[#151716] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  <span>Em pausa · continuar</span>
                </button>
              )}

              <div className="flex w-full max-w-[356px] items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setResetSignal((n) => n + 1)}
                  aria-label={PT_COPY.recorder.restartPrompt}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#111312]/55 text-white backdrop-blur-md transition-colors hover:bg-[#111312]/80 cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setSheet(sheet === 'speed' ? 'none' : 'speed')}
                  aria-label={`${PT_COPY.recorder.speedBtn} (${settings.speed} ${PT_COPY.recorder.speedUnit})`}
                  className="inline-flex h-12 w-12 flex-col items-center justify-center rounded-full border border-white/15 bg-[#111312]/55 text-white backdrop-blur-md transition-colors hover:bg-[#111312]/80 cursor-pointer shrink-0"
                >
                  <span className="text-[12.5px] font-semibold leading-none tabular-nums">
                    {settings.speed}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleRecordButton}
                  disabled={recordDisabled}
                  aria-label={
                    countdown !== null
                      ? 'Cancelar contagem'
                      : isRecording
                        ? PT_COPY.recorder.stopRec
                        : PT_COPY.recorder.startRec
                  }
                  data-testid="record-toggle-button"
                  className="flex h-[70px] w-[70px] shrink-0 items-center justify-center rounded-full border-[3px] border-white/95 bg-transparent p-[5px] transition-transform active:scale-95 cursor-pointer disabled:opacity-40"
                >
                  {isRecording ? (
                    <span className="h-7 w-7 rounded-[7px] bg-[#C4271B]" aria-hidden="true" />
                  ) : countdown !== null ? (
                    <span className="text-[22px] font-bold text-white tabular-nums">
                      {countdown}
                    </span>
                  ) : (
                    <span className="h-full w-full rounded-full bg-[#C4271B]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  disabled={isRecording || cameraStatus !== 'live'}
                  aria-label={PT_COPY.recorder.switchCamera}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#111312]/55 text-white backdrop-blur-md transition-colors hover:bg-[#111312]/80 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0"
                >
                  <RefreshCw className="h-[18px] w-[18px]" strokeWidth={1.85} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setSheet(sheet === 'appearance' ? 'none' : 'appearance')}
                  aria-label={PT_COPY.recorder.appearanceLabel}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-[#111312]/55 text-[14.5px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-[#111312]/80 cursor-pointer shrink-0"
                >
                  {PT_COPY.recorder.appearanceBtn}
                </button>
              </div>

              {!isRecording && (
                <p className="text-center text-[11px] text-white/65 tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                  {PT_COPY.recorder.cleanVideoNote} · {activeQualityLabel}
                  {settings.colorFilter !== 'original' ? ` · ${activeFilterPreset.label}` : ''}
                </p>
              )}
            </footer>
          </div>
        )}

        {/* LANDSCAPE STUDIO LAYOUT (inspired by attached image_038c8381.png) */}
        {(cameraStatus === 'live' || cameraStatus === 'demo') && isCompactLandscape && (
          <div className="relative z-20 h-full w-full overflow-hidden">
            {/* Left column: Back + Settings + scrolling script (stops before centered 9:16 frame) */}
            <div className="absolute left-4 top-3 bottom-3 flex w-[calc(50%-118px)] max-w-[300px] min-w-0 flex-col gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={PT_COPY.recorder.close}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#111312]/75 text-white hover:bg-[#111312] cursor-pointer"
                >
                  <ChevronLeft className="h-6 w-6 -ml-0.5" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSheet(sheet === 'appearance' ? 'none' : 'appearance')}
                  aria-label={PT_COPY.recorder.appearanceLabel}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#111312]/75 text-white hover:bg-[#111312] cursor-pointer"
                >
                  <SettingsIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>

              <div className="min-h-0 flex-1">
                <TeleprompterOverlay
                  body={script.body}
                  settings={settings}
                  isScrolling={isScrolling}
                  isRecording={isRecording}
                  resetSignal={resetSignal}
                  variant="landscape"
                  onToggleScroll={() => setIsScrolling((prev) => !prev)}
                />
              </div>
            </div>

            {/* Center: dead-center 9:16 framing guide aligned with camera video */}
            <div className="pointer-events-none absolute inset-y-3 left-1/2 -translate-x-1/2 aspect-[9/16] rounded-[14px] border border-white/55">
              <span className="absolute top-2 left-2 rounded-[6px] bg-[#111312]/75 px-2 py-0.5 text-[10.5px] font-medium text-white tabular-nums">
                {resolutionBadge}
              </span>

              {showZoomControls && (
                <div
                  data-testid="zoom-controls"
                  role="group"
                  aria-label="Zoom da câmara"
                  className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#111312]/80 p-1 whitespace-nowrap"
                >
                  {zoomLevels.map((lvl) => {
                    const active = Math.abs(currentZoom - lvl) < 0.25;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => applyHardwareZoom(lvl)}
                        aria-pressed={active}
                        aria-label={`Zoom ${lvl}×`}
                        className={`inline-flex h-10 min-w-[44px] items-center justify-center rounded-full px-2.5 text-[12.5px] font-semibold tabular-nums cursor-pointer ${
                          active ? 'bg-white text-[#151716]' : 'text-white/90 hover:bg-white/10'
                        }`}
                      >
                        {lvl}×
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Horizontal live mic meter tucked cleanly beside the top-right of the 9:16 guide */}
            {hasAudioTrack && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-[calc(50%+116px)] flex items-center gap-1.5 rounded-full border border-white/10 bg-[#111312]/70 px-2.5 py-1.5"
              >
                <div className="relative h-1.5 w-14 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-[#2FB36D] transition-all duration-75"
                    style={{ width: `${Math.max(8, micLevel)}%` }}
                  />
                </div>
                <Mic className="h-3.5 w-3.5 text-white/90" strokeWidth={1.75} />
              </div>
            )}

            {/* Right vertical floating capsules: SCRIPT + REC */}
            <div className="absolute right-4 top-1/2 -translate-y-1/2 flex shrink-0 items-center gap-2.5">
              {/* SCRIPT Capsule */}
              <div className="flex flex-col items-center justify-between gap-1.5 rounded-[22px] border border-white/15 bg-[#111312]/80 px-2 py-2.5 backdrop-blur-sm">
                <span className="text-[10px] font-semibold tracking-wider text-white/65 uppercase">
                  Texto
                </span>
                <button
                  type="button"
                  onClick={() => adjustSpeedBy(10)}
                  aria-label="Aumentar velocidade"
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#2FB36D]/60 text-[#2FB36D] hover:bg-[#2FB36D]/15 cursor-pointer"
                >
                  <ArrowUp className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSheet(sheet === 'speed' ? 'none' : 'speed')}
                  className="flex min-h-[36px] flex-col items-center justify-center text-white cursor-pointer"
                >
                  <span className="text-[14px] font-semibold leading-none tabular-nums">
                    {settings.speed}
                  </span>
                  <span className="text-[10px] text-white/60">ppm</span>
                </button>
                <button
                  type="button"
                  onClick={() => adjustSpeedBy(-10)}
                  aria-label="Diminuir velocidade"
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#C4271B]/70 text-[#C4271B] hover:bg-[#C4271B]/15 cursor-pointer"
                >
                  <ArrowDown className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsScrolling((prev) => !prev)}
                  aria-label={isScrolling ? 'Pausar rolagem' : 'Iniciar rolagem'}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
                >
                  {isScrolling ? (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* REC Capsule */}
              <div className="flex flex-col items-center justify-between gap-2 rounded-[26px] border border-white/15 bg-[#111312]/80 px-2 py-3 backdrop-blur-sm">
                <div
                  data-testid="recording-timer"
                  aria-live="off"
                  className="text-[13px] font-semibold text-white tabular-nums"
                >
                  {formatRecordingTimer(elapsedSec)}
                </div>

                <button
                  type="button"
                  onClick={handleRecordButton}
                  disabled={recordDisabled}
                  aria-label={
                    countdown !== null
                      ? 'Cancelar contagem'
                      : isRecording
                        ? PT_COPY.recorder.stopRec
                        : PT_COPY.recorder.startRec
                  }
                  data-testid="record-toggle-button"
                  className="flex h-[60px] w-[60px] items-center justify-center rounded-full border-[3px] border-white/90 bg-transparent p-1 transition-transform active:scale-95 cursor-pointer disabled:opacity-40"
                >
                  {isRecording ? (
                    <span className="h-6 w-6 rounded-[6px] bg-[#C4271B]" aria-hidden="true" />
                  ) : countdown !== null ? (
                    <span className="text-[20px] font-bold text-white tabular-nums">
                      {countdown}
                    </span>
                  ) : (
                    <span className="h-full w-full rounded-full bg-[#C4271B]" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  disabled={isRecording || cameraStatus !== 'live'}
                  aria-label={PT_COPY.recorder.switchCamera}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full text-white hover:bg-white/10 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  <RefreshCw className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Countdown Overlay */}
        {countdown !== null && (
          <div
            data-testid="countdown-overlay"
            aria-live="assertive"
            className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-[#111312]/55"
          >
            <span className="text-[96px] font-bold leading-none text-white tabular-nums">
              {countdown}
            </span>
          </div>
        )}
      </div>

      <AppearanceSheet
        open={sheet === 'appearance'}
        settings={settings}
        onChange={onUpdateSettings}
        onClose={() => setSheet('none')}
      />
      <SpeedSheet
        open={sheet === 'speed'}
        settings={settings}
        onChange={onUpdateSettings}
        onClose={() => setSheet('none')}
      />
    </div>
  );
}
