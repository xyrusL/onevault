import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowsClockwise,
  Camera,
  CheckCircle,
  WarningCircle,
} from '@phosphor-icons/react';
import jsQR from 'jsqr';
import { BaseModal } from '../../../shared/components/modals';
import { twoFactorService } from '../services/two-factor.service';
import type { TwoFactorTokenItem } from '../types/two-factor.types';

interface CameraQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (token: TwoFactorTokenItem) => void;
}

type ScannerStatus = 'requesting' | 'scanning' | 'detected' | 'error';
type OverlayMode = 'idle' | 'valid' | 'invalid';

interface QrCorner {
  x: number;
  y: number;
}

type Quad = [QrCorner, QrCorner, QrCorner, QrCorner];

interface DetectedQr {
  data: string;
  quad: Quad; // in video pixel coordinates: [TL, TR, BR, BL]
}

interface OverlayAnimState {
  currentQuad: Quad | null;
  targetQuad: Quad | null;
  mode: OverlayMode;
  lastDetectedAt: number;
}

interface NativeBarcodeResult {
  rawValue?: string;
  cornerPoints?: Array<{ x: number; y: number }>;
}

interface NativeBarcodeDetector {
  detect: (source: CanvasImageSource) => Promise<NativeBarcodeResult[]>;
}

function getIdleQuad(w: number, h: number): Quad {
  const size = Math.min(w, h) * 0.56;
  const cx = w / 2;
  const cy = h / 2;
  const half = size / 2;
  return [
    { x: cx - half, y: cy - half },
    { x: cx + half, y: cy - half },
    { x: cx + half, y: cy + half },
    { x: cx - half, y: cy + half },
  ];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpQuad(from: Quad, to: Quad, t: number): Quad {
  return [
    { x: lerp(from[0].x, to[0].x, t), y: lerp(from[0].y, to[0].y, t) },
    { x: lerp(from[1].x, to[1].x, t), y: lerp(from[1].y, to[1].y, t) },
    { x: lerp(from[2].x, to[2].x, t), y: lerp(from[2].y, to[2].y, t) },
    { x: lerp(from[3].x, to[3].x, t), y: lerp(from[3].y, to[3].y, t) },
  ];
}

function mapVideoQuadToOverlay(
  videoQuad: Quad,
  video: HTMLVideoElement,
  displayW: number,
  displayH: number
): Quad {
  const scale = Math.max(
    displayW / video.videoWidth,
    displayH / video.videoHeight
  );
  const renderedW = video.videoWidth * scale;
  const renderedH = video.videoHeight * scale;
  const offsetX = (displayW - renderedW) / 2;
  const offsetY = (displayH - renderedH) / 2;

  const mapPt = (pt: QrCorner): QrCorner => ({
    x: pt.x * scale + offsetX,
    y: pt.y * scale + offsetY,
  });

  // Expand slightly (6%) around center so the green line frames the QR cleanly
  const mapped: Quad = [
    mapPt(videoQuad[0]),
    mapPt(videoQuad[1]),
    mapPt(videoQuad[2]),
    mapPt(videoQuad[3]),
  ];
  const cx = (mapped[0].x + mapped[1].x + mapped[2].x + mapped[3].x) / 4;
  const cy = (mapped[0].y + mapped[1].y + mapped[2].y + mapped[3].y) / 4;
  const pad = 1.06;

  return [
    { x: cx + (mapped[0].x - cx) * pad, y: cy + (mapped[0].y - cy) * pad },
    { x: cx + (mapped[1].x - cx) * pad, y: cy + (mapped[1].y - cy) * pad },
    { x: cx + (mapped[2].x - cx) * pad, y: cy + (mapped[2].y - cy) * pad },
    { x: cx + (mapped[3].x - cx) * pad, y: cy + (mapped[3].y - cy) * pad },
  ];
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  quad: Quad,
  color: string,
  lineWidth: number,
  fraction = 0.24
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < 4; i++) {
    const curr = quad[i];
    const prev = quad[(i + 3) % 4];
    const next = quad[(i + 1) % 4];

    const p1 = {
      x: curr.x + (prev.x - curr.x) * fraction,
      y: curr.y + (prev.y - curr.y) * fraction,
    };
    const p2 = {
      x: curr.x + (next.x - curr.x) * fraction,
      y: curr.y + (next.y - curr.y) * fraction,
    };

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(curr.x, curr.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }
  ctx.restore();
}

function renderOverlay(
  overlay: HTMLCanvasElement,
  anim: OverlayAnimState,
  timestamp: number
) {
  const ctx = overlay.getContext('2d');
  if (!ctx) return;

  const displayW = overlay.clientWidth;
  const displayH = overlay.clientHeight;
  if (!displayW || !displayH) return;

  if (overlay.width !== displayW || overlay.height !== displayH) {
    overlay.width = displayW;
    overlay.height = displayH;
  }

  ctx.clearRect(0, 0, displayW, displayH);

  const idleQuad = getIdleQuad(displayW, displayH);
  if (!anim.currentQuad) {
    anim.currentQuad = idleQuad;
  }

  const target = anim.targetQuad ?? idleQuad;
  const smoothing = anim.mode === 'idle' ? 0.14 : 0.3;
  anim.currentQuad = lerpQuad(anim.currentQuad, target, smoothing);
  const quad = anim.currentQuad;

  if (anim.mode === 'valid' || anim.mode === 'invalid') {
    const isValid = anim.mode === 'valid';
    const strokeColor = isValid ? '#22c55e' : '#f59e0b';
    const fillColor = isValid
      ? 'rgba(34, 197, 94, 0.14)'
      : 'rgba(245, 158, 11, 0.14)';

    // Smart auto-crop spotlight: dim everything outside the detected QR quad
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, displayW, displayH);
    ctx.moveTo(quad[0].x, quad[0].y);
    ctx.lineTo(quad[1].x, quad[1].y);
    ctx.lineTo(quad[2].x, quad[2].y);
    ctx.lineTo(quad[3].x, quad[3].y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fill('evenodd');
    ctx.restore();

    // Tinted polygon + thin outline
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    ctx.lineTo(quad[1].x, quad[1].y);
    ctx.lineTo(quad[2].x, quad[2].y);
    ctx.lineTo(quad[3].x, quad[3].y);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Bold corner brackets locked onto the QR code
    drawCornerBrackets(ctx, quad, strokeColor, 4, 0.24);
  } else {
    // Idle mode: subtle dynamic corner brackets + sweeping scan line
    drawCornerBrackets(ctx, quad, 'rgba(255, 255, 255, 0.55)', 2.5, 0.18);

    // Sweeping green scan line inside the idle area
    const phase = (Math.sin(timestamp / 650) + 1) / 2; // 0..1
    const leftX = lerp(quad[0].x, quad[3].x, phase);
    const leftY = lerp(quad[0].y, quad[3].y, phase);
    const rightX = lerp(quad[1].x, quad[2].x, phase);
    const rightY = lerp(quad[1].y, quad[2].y, phase);

    const grad = ctx.createLinearGradient(leftX, leftY, rightX, rightY);
    grad.addColorStop(0, 'rgba(34, 197, 94, 0)');
    grad.addColorStop(0.5, 'rgba(34, 197, 94, 0.85)');
    grad.addColorStop(1, 'rgba(34, 197, 94, 0)');

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftX + 10, leftY);
    ctx.lineTo(rightX - 10, rightY);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Multi-pass smart QR detector:
 * 1. Native BarcodeDetector (when available) for fast full-frame tracking
 * 2. Full-frame jsQR
 * 3. Auto-cropped & upscaled center region jsQR for smaller / distant QR codes
 */
async function detectQrInVideoFrame(
  video: HTMLVideoElement,
  fullCanvas: HTMLCanvasElement,
  cropCanvas: HTMLCanvasElement,
  nativeDetector: NativeBarcodeDetector | null
): Promise<DetectedQr | null> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  // Pass 1: Native BarcodeDetector (fast & supports any angle/size)
  if (nativeDetector) {
    try {
      const barcodes = await nativeDetector.detect(video);
      const first = barcodes?.[0];
      if (first?.rawValue && first.cornerPoints && first.cornerPoints.length >= 4) {
        const pts = first.cornerPoints;
        return {
          data: first.rawValue,
          quad: [
            { x: pts[0].x, y: pts[0].y },
            { x: pts[1].x, y: pts[1].y },
            { x: pts[2].x, y: pts[2].y },
            { x: pts[3].x, y: pts[3].y },
          ],
        };
      }
    } catch {
      // Fall back to jsQR passes
    }
  }

  // Pass 2: Full-frame jsQR (downscaled slightly if > 960px for speed)
  const maxDim = Math.max(vw, vh);
  const fullScale = maxDim > 960 ? 960 / maxDim : 1;
  const fw = Math.max(1, Math.round(vw * fullScale));
  const fh = Math.max(1, Math.round(vh * fullScale));

  if (fullCanvas.width !== fw || fullCanvas.height !== fh) {
    fullCanvas.width = fw;
    fullCanvas.height = fh;
  }

  const fullCtx = fullCanvas.getContext('2d', { willReadFrequently: true });
  if (fullCtx) {
    fullCtx.drawImage(video, 0, 0, fw, fh);
    const fullData = fullCtx.getImageData(0, 0, fw, fh);
    const fullResult = jsQR(fullData.data, fw, fh, {
      inversionAttempts: 'attemptBoth',
    });
    if (fullResult?.data && fullResult.location) {
      const inv = 1 / fullScale;
      const loc = fullResult.location;
      return {
        data: fullResult.data,
        quad: [
          { x: loc.topLeftCorner.x * inv, y: loc.topLeftCorner.y * inv },
          { x: loc.topRightCorner.x * inv, y: loc.topRightCorner.y * inv },
          { x: loc.bottomRightCorner.x * inv, y: loc.bottomRightCorner.y * inv },
          { x: loc.bottomLeftCorner.x * inv, y: loc.bottomLeftCorner.y * inv },
        ],
      };
    }
  }

  // Pass 3: Smart auto-crop center 60% for smaller / further-away QR codes
  const cropW = Math.round(vw * 0.6);
  const cropH = Math.round(vh * 0.6);
  const cropX = Math.round((vw - cropW) / 2);
  const cropY = Math.round((vh - cropH) / 2);
  const targetW = Math.min(640, Math.max(360, cropW));
  const targetH = Math.round((cropH / cropW) * targetW);

  if (cropCanvas.width !== targetW || cropCanvas.height !== targetH) {
    cropCanvas.width = targetW;
    cropCanvas.height = targetH;
  }

  const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
  if (cropCtx) {
    cropCtx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
    const cropData = cropCtx.getImageData(0, 0, targetW, targetH);
    const cropResult = jsQR(cropData.data, targetW, targetH, {
      inversionAttempts: 'attemptBoth',
    });
    if (cropResult?.data && cropResult.location) {
      const loc = cropResult.location;
      const mapBack = (pt: QrCorner): QrCorner => ({
        x: cropX + (pt.x / targetW) * cropW,
        y: cropY + (pt.y / targetH) * cropH,
      });
      return {
        data: cropResult.data,
        quad: [
          mapBack(loc.topLeftCorner),
          mapBack(loc.topRightCorner),
          mapBack(loc.bottomRightCorner),
          mapBack(loc.bottomLeftCorner),
        ],
      };
    }
  }

  return null;
}

export const CameraQrScannerModal: React.FC<CameraQrScannerModalProps> = ({
  isOpen,
  onClose,
  onDetected,
}) => {
  const [status, setStatus] = useState<ScannerStatus>('requesting');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Waiting for camera permission...'
  );
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [attemptKey, setAttemptKey] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const scanningBusyRef = useRef(false);
  const animStateRef = useRef<OverlayAnimState>({
    currentQuad: null,
    targetQuad: null,
    mode: 'idle',
    lastDetectedAt: 0,
  });

  const stopCamera = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    animStateRef.current = {
      currentQuad: null,
      targetQuad: null,
      mode: 'idle',
      lastDetectedAt: 0,
    };
    if (overlayRef.current) {
      const ctx = overlayRef.current.getContext('2d');
      ctx?.clearRect(0, 0, overlayRef.current.width, overlayRef.current.height);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    let cancelled = false;
    completedRef.current = false;
    scanningBusyRef.current = false;
    setStatus('requesting');
    setStatusMessage('Requesting camera access...');
    setScanWarning(null);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setStatus('error');
          setStatusMessage(
            'Camera access is not supported in this browser or requires HTTPS / localhost.'
          );
        }
        return;
      }

      try {
        if (navigator.permissions?.query) {
          try {
            const perm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            if (!cancelled && perm.state === 'denied') {
              setStatus('error');
              setStatusMessage(
                'Camera access is blocked for this site. Allow camera in your browser site settings, then click Retry.'
              );
              return;
            }
          } catch {
            // Ignore unsupported permission query
          }
        }

        let stream: MediaStream;
        const videoConstraints: MediaTrackConstraints | boolean =
          selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: { ideal: 'environment' } };

        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        try {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            const videoInputs = allDevices.filter(
              (d) => d.kind === 'videoinput'
            );
            setDevices(videoInputs);
            const activeTrack = stream.getVideoTracks()[0];
            const activeId = activeTrack?.getSettings()?.deviceId;
            if (activeId && !selectedDeviceId) {
              setSelectedDeviceId(activeId);
            }
          }
        } catch {
          // Ignore device enumeration errors
        }

        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Ignore benign autoplay/abort errors
        }

        if (cancelled) return;

        setStatus('scanning');
        setStatusMessage('Point your camera at a 2FA QR code');

        if (!fullCanvasRef.current) {
          fullCanvasRef.current = document.createElement('canvas');
        }
        if (!cropCanvasRef.current) {
          cropCanvasRef.current = document.createElement('canvas');
        }

        let nativeDetector: NativeBarcodeDetector | null = null;
        if ('BarcodeDetector' in window) {
          try {
            const DetectorCtor = (
              window as unknown as {
                BarcodeDetector: new (opts: {
                  formats: string[];
                }) => NativeBarcodeDetector;
              }
            ).BarcodeDetector;
            nativeDetector = new DetectorCtor({ formats: ['qr_code'] });
          } catch {
            nativeDetector = null;
          }
        }

        let lastScanAt = 0;

        const tick = (timestamp: number) => {
          if (cancelled) return;

          // Smoothly animate overlay canvas at 60fps
          if (overlayRef.current) {
            if (
              !completedRef.current &&
              animStateRef.current.mode !== 'idle' &&
              timestamp - animStateRef.current.lastDetectedAt > 320
            ) {
              animStateRef.current.mode = 'idle';
              animStateRef.current.targetQuad = null;
            }
            renderOverlay(overlayRef.current, animStateRef.current, timestamp);
          }

          // Run smart QR detection every ~90ms
          if (
            !completedRef.current &&
            !scanningBusyRef.current &&
            timestamp - lastScanAt >= 90 &&
            video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
          ) {
            lastScanAt = timestamp;
            scanningBusyRef.current = true;

            void detectQrInVideoFrame(
              video,
              fullCanvasRef.current!,
              cropCanvasRef.current!,
              nativeDetector
            )
              .then((detected) => {
                if (cancelled || completedRef.current) return;

                if (detected && overlayRef.current) {
                  const overlayQuad = mapVideoQuadToOverlay(
                    detected.quad,
                    video,
                    overlayRef.current.clientWidth,
                    overlayRef.current.clientHeight
                  );
                  animStateRef.current.targetQuad = overlayQuad;
                  animStateRef.current.lastDetectedAt = performance.now();

                  try {
                    const token = twoFactorService.parseOtpInput(detected.data);
                    completedRef.current = true;
                    animStateRef.current.mode = 'valid';
                    setScanWarning(null);
                    setStatus('detected');
                    setStatusMessage('QR code locked! Auto-populating...');

                    closeTimerRef.current = window.setTimeout(() => {
                      if (!cancelled) {
                        stopCamera();
                        onDetected(token);
                      }
                    }, 480);
                  } catch {
                    // Valid QR shape, but not a 2FA URI: track in amber & keep scanning
                    animStateRef.current.mode = 'invalid';
                    setScanWarning(
                      'QR code detected, but it is not a valid 2FA code. Keep scanning...'
                    );
                  }
                }
              })
              .finally(() => {
                scanningBusyRef.current = false;
              });
          }

          rafIdRef.current = requestAnimationFrame(tick);
        };

        rafIdRef.current = requestAnimationFrame(tick);
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access for this site in your browser and click Retry.'
            : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No camera device was found on this system.'
            : err instanceof DOMException && err.name === 'NotReadableError'
            ? 'Camera is currently in use by another application.'
            : 'Unable to access camera. Check browser permissions and click Retry.';
        setStatus('error');
        setStatusMessage(message);
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen, selectedDeviceId, attemptKey, onDetected, stopCamera]);

  const handleRetryCamera = () => {
    stopCamera();
    setAttemptKey((prev) => prev + 1);
  };

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      title="Scan 2FA QR Code"
      subtitle="Allow camera access and point at your authenticator QR code."
      icon={<Camera size={15} weight="duotone" />}
      maxWidthClass="max-w-md"
      bodyClassName="p-3"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <div>
            {devices.length > 1 && status === 'scanning' && (
              <button
                type="button"
                onClick={() => {
                  const idx = devices.findIndex(
                    (d) => d.deviceId === selectedDeviceId
                  );
                  const next = devices[(idx + 1) % devices.length];
                  if (next) {
                    stopCamera();
                    setSelectedDeviceId(next.deviceId);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-default bg-elevated px-2.5 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
              >
                <ArrowsClockwise size={13} />
                <span>Switch Camera</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-default bg-surface-lowest">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-cover ${
              status === 'error' ? 'hidden' : 'block'
            }`}
          />
          <canvas
            ref={overlayRef}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Requesting / Error placeholder */}
          {(status === 'requesting' || status === 'error') && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-6 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-default bg-surface-container text-fg-secondary">
                {status === 'error' ? (
                  <WarningCircle size={20} weight="fill" className="text-error" />
                ) : (
                  <Camera size={20} weight="duotone" />
                )}
              </div>
              <p className="max-w-xs text-xs font-medium text-fg-secondary">
                {statusMessage}
              </p>
              {status === 'error' && (
                <button
                  type="button"
                  onClick={handleRetryCamera}
                  className="inline-flex items-center gap-1.5 rounded-md border border-default bg-elevated px-3 py-1.5 text-xs font-medium text-fg-primary hover:border-strong cursor-pointer"
                >
                  <ArrowsClockwise size={13} />
                  <span>Retry Camera</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Status / Warning Bar */}
        {status === 'detected' ? (
          <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-on-primary px-3 py-2 text-xs font-medium text-primary">
            <CheckCircle size={15} weight="fill" className="shrink-0" />
            <span>{statusMessage}</span>
          </div>
        ) : scanWarning ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-tertiary/30 bg-on-tertiary px-3 py-2 text-xs font-medium text-tertiary"
          >
            <WarningCircle size={15} weight="fill" className="shrink-0" />
            <span>{scanWarning}</span>
          </div>
        ) : status === 'scanning' ? (
          <div className="flex items-center justify-between rounded-lg border border-default bg-elevated px-3 py-2 text-xs text-fg-secondary">
            <span>Scanning automatically for 2FA QR code...</span>
            <span className="inline-block h-2 w-2 rounded-full bg-primary animate-pulse" />
          </div>
        ) : null}
      </div>
    </BaseModal>
  );
};
