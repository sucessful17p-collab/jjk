import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { adjustGestureZoom, calculateHandScrollDelta, isClosedCirclePath, isPinchGestureWithHysteresis, mapHandPosition, OneEuroFilter, mapHeadPosition, scrollAtPoint, type Point2D } from '../../accessibility/headPointerMath';
import { isAndroidNative } from '../../platform/nativeAI';
import { HandsFreeOverlay } from '../../platform/handsFreeOverlay';
import { faceSignature, faceSignaturesMatch } from '../../accessibility/faceGate';
import { areBothEyesClosed } from '../../accessibility/eyeFocus';

export interface HandsFreeControllerHandle {
  start: () => void;
  stop: () => void;
  calibrate: () => void;
}

export interface FaceEffectCapture {
  imageDataUrl: string;
  width: number;
  height: number;
  landmarks: Array<{ x: number; y: number }>;
}

interface Props {
  active: boolean;
  dwellEnabled: boolean;
  mode: 'face' | 'hand';
  scrollEnabled: boolean;
  scrollSensitivity: number;
  zoomEnabled: boolean;
  zoomScale: number;
  onZoomChange: (scale: number) => void;
  onStatus: (status: string) => void;
  onActiveChange: (active: boolean) => void;
  /** Optional normalized cursor output for a browser extension content script. */
  onExternalPointerMove?: (point: Point2D | null) => void;
  onExternalScroll?: (normalizedDelta: number) => void;
  onExternalSelect?: () => void;
  onExternalPinchState?: (pinching: boolean) => void;
  circleSearchEnabled?: boolean;
  onExternalCircle?: (center: Point2D) => void;
  onExternalClapGesture?: () => void;
  pinchPressRatio?: number;
  focusAwayReminderEnabled?: boolean;
  onFocusAwayAlert?: () => void;
  onFirewallJutsuTrigger?: () => void;
  onDomainExpansionTrigger?: (capture: FaceEffectCapture | null) => void;
  onKamehamehaTrigger?: () => void;
  onBajrangGunTrigger?: () => void;
  onOpenGeminiTrigger?: () => void;
  focusCoachEnabled?: boolean;
  onFocusAlert?: (reason: 'eyes-closed' | 'unavailable' | 'resumed') => void;
  /** Skip face-image capture when the target surface cannot safely keep frames private. */
  captureFaceForDomain?: boolean;
  faceGateEnabled?: boolean;
  faceTemplate?: number[] | null;
}

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [role="button"], [tabindex]:not([tabindex="-1"])';
const FACE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function visionWasmUrl(): string {
  const runtime = (globalThis as typeof globalThis & { chrome?: { runtime?: { getURL?: (path: string) => string } } }).chrome?.runtime;
  return runtime?.getURL ? runtime.getURL('vendor/mediapipe/wasm') : 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
}

function describeStartupError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message || '(no error message)'}`;
  if (typeof error === 'string') return error;
  if (typeof Event !== 'undefined' && error instanceof Event) {
    return `Resource loading failed (${error.type} event). Likely blocked by Content Security Policy or network connectivity.`;
  }
  if (error && typeof error === 'object') {
    try { return JSON.stringify(error); } catch { /* fall through */ }
  }
  return String(error);
}

export const HandsFreeController = forwardRef<HandsFreeControllerHandle, Props>(({ active, dwellEnabled, mode, scrollEnabled, scrollSensitivity, zoomEnabled, zoomScale, onZoomChange, onStatus, onActiveChange, onExternalPointerMove, onExternalScroll, onExternalSelect, onExternalPinchState, circleSearchEnabled = false, onExternalCircle, onExternalClapGesture, pinchPressRatio = 0.42, focusAwayReminderEnabled = false, onFocusAwayAlert, onFirewallJutsuTrigger, onDomainExpansionTrigger, onKamehamehaTrigger, onBajrangGunTrigger, onOpenGeminiTrigger, focusCoachEnabled = false, onFocusAlert, captureFaceForDomain = true, faceGateEnabled = false, faceTemplate = null }, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const detectorRef = useRef<FaceLandmarker | null>(null);
  const domainFaceDetectorRef = useRef<FaceLandmarker | null>(null);
  const focusFaceDetectorRef = useRef<FaceLandmarker | null>(null);
  const handDetectorRef = useRef<HandLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const stoppedRef = useRef(false);
  const startingRef = useRef(false);
  const runningRef = useRef(false);
  const baselineRef = useRef<Point2D | null>(null);
  const latestNoseRef = useRef<Point2D | null>(null);
  const filterXRef = useRef(new OneEuroFilter());
  const filterYRef = useRef(new OneEuroFilter());
  const lastFrameRef = useRef(0);
  const lastFocusFrameRef = useRef(0);
  const eyesClosedSinceRef = useRef<number | null>(null);
  const eyesOpenSinceRef = useRef<number | null>(null);
  const focusPausedRef = useRef(false);
  const lastEyeAlertRef = useRef(0);
  const dwellTargetRef = useRef<Element | null>(null);
  const dwellStartedRef = useRef(0);
  const dwellFiredRef = useRef<Element | null>(null);
  const lastStatusRef = useRef('');
  const pinchActiveRef = useRef(false);
  const pinchCandidateSinceRef = useRef<number | null>(null);
  const scrollActiveRef = useRef(false);
  const previousScrollYRef = useRef<number | null>(null);
  const scrollFilterRef = useRef(new OneEuroFilter(0.9, 0.015, 1));
  const previousHandSpanRef = useRef<number | null>(null);
  const zoomScaleRef = useRef(zoomScale);
  const zoomModeRef = useRef(false);
  const scrollSensitivityRef = useRef(scrollSensitivity);
  const namasteSinceRef = useRef<number | null>(null);
  const namasteTriggeredRef = useRef(false);
  const twistStartedRef = useRef(0);
  const twistLastAngleRef = useRef<number | null>(null);
  const twistTurnsRef = useRef(0);
  const domainTriggeredRef = useRef(false);
  const domainSignStartedRef = useRef(0);
  const domainSignTriggeredRef = useRef(false);
  const geminiPoseSinceRef = useRef<number | null>(null);
  const geminiPoseTriggeredRef = useRef(false);
  const beamChargeStartedRef = useRef<number | null>(null);
  const beamChargeSpanRef = useRef<number | null>(null);
  const beamChargedRef = useRef(false);
  const domainTriggerInProgressRef = useRef(false);
  const bajrangPathRef = useRef<Array<{ x: number; y: number; t: number }>>([]);
  const bajrangTriggeredRef = useRef(false);
  const bajrangArmedRef = useRef(false);
  const circleSearchPathRef = useRef<Array<{ x: number; y: number; t: number }>>([]);
  const circleSearchCooldownRef = useRef(0);
  const clapPreviousSpanRef = useRef<number | null>(null);
  const clapPreviousTimeRef = useRef(0);
  const clapArmedRef = useRef(false);
  const clapCooldownRef = useRef(0);
  const handsMissingSinceRef = useRef<number | null>(null);
  const lastHandsAwayAlertRef = useRef(0);

  useEffect(() => { zoomScaleRef.current = zoomScale; }, [zoomScale]);
  useEffect(() => { scrollSensitivityRef.current = scrollSensitivity; }, [scrollSensitivity]);

  const setStatus = (status: string) => {
    if (lastStatusRef.current === status) return;
    lastStatusRef.current = status;
    onStatus(status);
  };

  const reportEyeState = (landmarks: readonly { x: number; y: number }[] | undefined, now: number): boolean => {
    if (!focusCoachEnabled) {
      eyesClosedSinceRef.current = null;
      eyesOpenSinceRef.current = null;
      focusPausedRef.current = false;
      return false;
    }
    if (!landmarks) return focusPausedRef.current;
    if (!areBothEyesClosed(landmarks)) {
      eyesClosedSinceRef.current = null;
      eyesOpenSinceRef.current ??= now;
      if (focusPausedRef.current && now - eyesOpenSinceRef.current >= 300) {
        focusPausedRef.current = false;
        eyesOpenSinceRef.current = null;
        setStatus('Eyes open. Hand pointer resumed.');
        onFocusAlert?.('resumed');
      }
      return focusPausedRef.current;
    }
    eyesOpenSinceRef.current = null;
    eyesClosedSinceRef.current ??= now;
    if (!focusPausedRef.current && now - eyesClosedSinceRef.current >= 700) {
      focusPausedRef.current = true;
      onExternalPointerMove?.(null);
      onExternalPinchState?.(false);
      if (cursorRef.current) cursorRef.current.style.display = 'none';
      pinchActiveRef.current = false;
      pinchCandidateSinceRef.current = null;
      scrollActiveRef.current = false;
      setStatus('Focus Mode paused hand controls until both eyes reopen.');
    }
    if (now - eyesClosedSinceRef.current >= 1500 && (lastEyeAlertRef.current === 0 || now - lastEyeAlertRef.current >= 30000)) {
      lastEyeAlertRef.current = now;
      onFocusAlert?.('eyes-closed');
    }
    return focusPausedRef.current;
  };

  const triggerDomainExpansion = () => {
    if (domainTriggerInProgressRef.current || !onDomainExpansionTrigger) return;
    domainTriggerInProgressRef.current = true;
    if (!captureFaceForDomain) {
      onDomainExpansionTrigger(null);
      domainTriggerInProgressRef.current = false;
      return;
    }
    setStatus('Gesture recognized. Preparing the face effect locally…');
    void (async () => {
      let capture: FaceEffectCapture | null = null;
      try {
        let detector = domainFaceDetectorRef.current;
        if (!detector) {
          const runtime = await import('@mediapipe/tasks-vision');
          const vision = await runtime.FilesetResolver.forVisionTasks(visionWasmUrl());
          const response = await fetch(FACE_MODEL_URL, { mode: 'cors', credentials: 'omit', signal: AbortSignal.timeout(15000) });
          if (!response.ok) throw new Error(`Face model returned HTTP ${response.status}.`);
          const model = new Uint8Array(await response.arrayBuffer());
          detector = await runtime.FaceLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numFaces: 1,
          });
          if (stoppedRef.current) { detector.close(); return; }
          domainFaceDetectorRef.current = detector;
        }
        const video = videoRef.current;
        if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          throw new Error('Camera frame is not ready for face alignment.');
        }
        const landmarks = detector.detectForVideo(video, performance.now()).faceLandmarks[0];
        if (landmarks?.length) {
          const canvas = document.createElement('canvas');
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const context = canvas.getContext('2d');
          if (context) {
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            capture = {
              imageDataUrl: canvas.toDataURL('image/jpeg', 0.78),
              width: canvas.width,
              height: canvas.height,
              landmarks: landmarks.map(({ x, y }) => ({ x, y })),
            };
          }
        }
        if (!capture) throw new Error('No face was visible for the effect.');
      } catch (error) {
        console.warn('Could not align the local face effect; using its fallback.', error);
        setStatus(`Face alignment unavailable: ${describeStartupError(error)}.`);
      }
      if (!stoppedRef.current) onDomainExpansionTrigger(capture);
      domainTriggerInProgressRef.current = false;
    })();
  };

  const stop = () => {
    stoppedRef.current = true;
    domainTriggerInProgressRef.current = false;
    runningRef.current = false;
    onActiveChange(false);
    onExternalPointerMove?.(null);
    onExternalPinchState?.(false);
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    detectorRef.current?.close();
    detectorRef.current = null;
    focusFaceDetectorRef.current?.close();
    focusFaceDetectorRef.current = null;
    domainFaceDetectorRef.current?.close();
    domainFaceDetectorRef.current = null;
    handDetectorRef.current?.close();
    handDetectorRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    baselineRef.current = null;
    latestNoseRef.current = null;
    dwellTargetRef.current = null;
    dwellFiredRef.current = null;
    pinchActiveRef.current = false;
    pinchCandidateSinceRef.current = null;
    scrollActiveRef.current = false;
    previousScrollYRef.current = null;
    scrollFilterRef.current.reset();
    previousHandSpanRef.current = null;
    zoomModeRef.current = false;
    filterXRef.current.reset();
    filterYRef.current.reset();
    eyesClosedSinceRef.current = null;
    eyesOpenSinceRef.current = null;
    focusPausedRef.current = false;
    lastFocusFrameRef.current = 0;
    if (cursorRef.current) cursorRef.current.style.display = 'none';
    if (isAndroidNative()) {
      HandsFreeOverlay.showCursor({ visible: false }).catch(() => {});
    }
    setStatus('Hands-free pointer stopped. Camera is off.');
  };

  const start = async () => {
    if (runningRef.current || startingRef.current) return;
    startingRef.current = true;
    stoppedRef.current = false;
    let startupStage = 'requesting camera permission';
    setStatus('Requesting camera permission…');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires a secure HTTPS connection in a supported browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 20 } }, audio: false });
      if (stoppedRef.current) { stream.getTracks().forEach(track => track.stop()); startingRef.current = false; return; }
      streamRef.current = stream;
      runningRef.current = true;
      onActiveChange(true);
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream;
      startupStage = 'starting camera preview';
      await video.play();

      startupStage = 'loading MediaPipe JavaScript';
      setStatus('Loading the on-device vision runtime…');
      const visionRuntime = await import('@mediapipe/tasks-vision');
      if (stoppedRef.current) { startingRef.current = false; return; }
      startupStage = 'downloading MediaPipe WebAssembly runtime';
      const vision = await visionRuntime.FilesetResolver.forVisionTasks(visionWasmUrl());
      if (stoppedRef.current) { startingRef.current = false; return; }
      if (faceGateEnabled) {
        if (!faceTemplate) throw new Error('Face check is on but no person is enrolled this session. Enroll the allowed person in Access & Hands-free first.');
        startupStage = 'checking the enrolled face locally';
        setStatus('Face check required before pointer startup. Keep the enrolled face in view…');
        const faceResponse = await fetch(FACE_MODEL_URL, { mode: 'cors', credentials: 'omit' });
        if (!faceResponse.ok) throw new Error(`Face check model download returned HTTP ${faceResponse.status}.`);
        const faceBytes = new Uint8Array(await faceResponse.arrayBuffer());
        const gate = await visionRuntime.FaceLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: faceBytes, delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1 });
        try {
          let matched = false;
          const deadline = performance.now() + 8000;
          while (!stoppedRef.current && performance.now() < deadline && !matched) {
            await new Promise(resolve => requestAnimationFrame(() => resolve(undefined)));
            if (!videoRef.current || videoRef.current.readyState < 2) continue;
            const points = gate.detectForVideo(videoRef.current, performance.now()).faceLandmarks[0];
            const signature = points && faceSignature(points);
            matched = !!signature && faceSignaturesMatch(faceTemplate, signature);
          }
          if (stoppedRef.current) { startingRef.current = false; return; }
          if (!matched) throw new Error('Face check did not match the person enrolled this session. Pointer stayed off; re-enroll or turn off the optional face check.');
          setStatus('Face matched locally. Starting pointer…');
        } finally { gate.close(); }
      }
      if (mode === 'hand') {
        startupStage = 'downloading the hand model';
        setStatus('Downloading hand landmark model from Google…');
        const modelResponse = await fetch(HAND_MODEL_URL, { mode: 'cors', credentials: 'omit' });
        if (!modelResponse.ok) throw new Error(`Hand model download returned HTTP ${modelResponse.status}. Check access to storage.googleapis.com.`);
        const modelBuffer = new Uint8Array(await modelResponse.arrayBuffer());
        if (modelBuffer.byteLength === 0) throw new Error('Hand model download returned an empty file.');
        if (stoppedRef.current) { startingRef.current = false; return; }
        startupStage = 'initializing the local hand model';
        let detector: HandLandmarker;
        let gpuAccelerated = true;
        try {
          detector = await visionRuntime.HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetBuffer: modelBuffer, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 2,
          });
        } catch (gpuError) {
          gpuAccelerated = false;
          console.info('GPU hand tracking is unavailable; using the CPU delegate.', gpuError);
          detector = await visionRuntime.HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetBuffer: modelBuffer, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 2,
          });
        }
        if (stoppedRef.current) { detector.close(); startingRef.current = false; return; }
        handDetectorRef.current = detector;
        if (focusCoachEnabled) {
          try {
            startupStage = 'loading the local eye-focus model';
            setStatus('Loading the optional on-device eye-closure check…');
            const faceResponse = await fetch(FACE_MODEL_URL, { mode: 'cors', credentials: 'omit' });
            if (!faceResponse.ok) throw new Error(`Face model returned HTTP ${faceResponse.status}.`);
            const faceBytes = new Uint8Array(await faceResponse.arrayBuffer());
            const focusDetector = await visionRuntime.FaceLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetBuffer: faceBytes, delegate: 'CPU' },
              runningMode: 'VIDEO', numFaces: 1,
            });
            if (stoppedRef.current) { focusDetector.close(); startingRef.current = false; return; }
            focusFaceDetectorRef.current = focusDetector;
          } catch (error) {
            console.warn('Local eye-focus monitor unavailable.', error);
            onFocusAlert?.('unavailable');
          }
        }
        if (cursorRef.current) cursorRef.current.style.display = 'block';
        pinchActiveRef.current = false;
        pinchCandidateSinceRef.current = null;
        scrollActiveRef.current = false;
        previousScrollYRef.current = null;
        scrollFilterRef.current.reset();
        previousHandSpanRef.current = null;
        zoomModeRef.current = false;
        setStatus('Hand pointer ready. Camera frames are processed on-device.');

        const processHandFrame = (now: number) => {
          if (stoppedRef.current) return;
          frameRef.current = requestAnimationFrame(processHandFrame);
          if (domainTriggerInProgressRef.current) return;
          if (!handDetectorRef.current || !videoRef.current || videoRef.current.readyState < 2 || now - lastFrameRef.current < 75) return;
          lastFrameRef.current = now;
          try {
            const result = handDetectorRef.current.detectForVideo(videoRef.current, now);
            if (focusFaceDetectorRef.current && now - lastFocusFrameRef.current >= 250) {
              lastFocusFrameRef.current = now;
              const faceResult = focusFaceDetectorRef.current.detectForVideo(videoRef.current, now);
              reportEyeState(faceResult.faceLandmarks[0], now);
            }
            if (focusCoachEnabled && focusPausedRef.current) {
              onExternalPointerMove?.(null);
              if (cursorRef.current) cursorRef.current.style.display = 'none';
              setStatus('Focus Mode paused hand controls until both eyes reopen.');
              return;
            }
            const landmarks = result.landmarks[0];
            const secondHand = result.landmarks[1];
            const fingerExtended = (hand: typeof landmarks, tip: number, pip: number, mcp: number) => {
              if (!hand) return false;
              const tipReach = Math.hypot(hand[tip].x - hand[mcp].x, hand[tip].y - hand[mcp].y);
              const jointReach = Math.hypot(hand[pip].x - hand[mcp].x, hand[pip].y - hand[mcp].y);
              return tipReach > jointReach * 1.12;
            };
            const wristSpan = landmarks && secondHand
              ? Math.hypot(landmarks[0].x - secondHand[0].x, landmarks[0].y - secondHand[0].y)
              : 0;
            if (onExternalClapGesture && landmarks && secondHand) {
              const previousSpan = clapPreviousSpanRef.current;
              const previousTime = clapPreviousTimeRef.current;
              if (wristSpan > 0.3) clapArmedRef.current = true;
              else if (clapArmedRef.current && previousSpan !== null
                && previousSpan - wristSpan > 0.12 && now - previousTime <= 600
                && wristSpan < 0.18 && now >= clapCooldownRef.current) {
                clapArmedRef.current = false;
                clapCooldownRef.current = now + 1400;
                onExternalClapGesture();
              }
              clapPreviousSpanRef.current = wristSpan;
              clapPreviousTimeRef.current = now;
            } else {
              clapPreviousSpanRef.current = null;
              clapPreviousTimeRef.current = 0;
              clapArmedRef.current = false;
            }
            const scrollExtensionMargin = scrollActiveRef.current ? 0.006 : 0.018;
            const scrollGesture = scrollEnabled && !!landmarks
              && landmarks[8].y < landmarks[6].y - scrollExtensionMargin
              && landmarks[12].y < landmarks[10].y - scrollExtensionMargin;
            const openPalm = (hand: typeof landmarks) => [
              [8, 6, 5], [12, 10, 9], [16, 14, 13], [20, 18, 17],
            ].every(([tip, pip, mcp]) => fingerExtended(hand, tip, pip, mcp));
            const curledFingers = (hand: typeof landmarks) => [[16, 14], [20, 18]].every(([tip, pip]) =>
              !!hand && Math.hypot(hand[tip].x - hand[0].x, hand[tip].y - hand[0].y)
                < Math.hypot(hand[pip].x - hand[0].x, hand[pip].y - hand[0].y) * 1.12);
            const bothPalmsOpen = !!landmarks && !!secondHand && wristSpan > 0.28 && openPalm(landmarks) && openPalm(secondHand);
            const namastePose = !!landmarks && !!secondHand
              && wristSpan > 0.015 && wristSpan < 0.24
              && openPalm(landmarks) && openPalm(secondHand)
              && [landmarks, secondHand].every(hand => {
                const fingertipsY = (hand[8].y + hand[12].y + hand[16].y + hand[20].y) / 4;
                return hand[9].y < hand[0].y - 0.04 && fingertipsY < hand[0].y - 0.12;
              })
              && Math.hypot(landmarks[8].x - secondHand[8].x, landmarks[8].y - secondHand[8].y) < 0.18;
            if (onFirewallJutsuTrigger && namastePose) {
              namasteSinceRef.current ??= now;
              if (!namasteTriggeredRef.current && now - namasteSinceRef.current >= 1200) {
                namasteTriggeredRef.current = true;
                setStatus('Namaste pose held. Firewall Jutsu activated.');
                onFirewallJutsuTrigger();
              }
            } else {
              namasteSinceRef.current = null;
              namasteTriggeredRef.current = false;
            }
            const bothVSigns = !!landmarks && !!secondHand && wristSpan > 0.32
              && [landmarks, secondHand].every(hand => fingerExtended(hand, 8, 6, 5) && fingerExtended(hand, 12, 10, 9) && curledFingers(hand));
            if (bothVSigns && onOpenGeminiTrigger) {
              geminiPoseSinceRef.current ??= now;
              if (!geminiPoseTriggeredRef.current && now - geminiPoseSinceRef.current >= 1100) {
                geminiPoseTriggeredRef.current = true;
                setStatus('Two V signs recognized. Opening Gemini; camera tracking stays on.');
                onOpenGeminiTrigger();
              }
            } else {
              geminiPoseSinceRef.current = null;
              geminiPoseTriggeredRef.current = false;
            }
            if (onBajrangGunTrigger && landmarks) {
              const wrist = landmarks[0];
              const thumbRaised = landmarks[4].y < landmarks[2].y - 0.045;
              const thumbExtendedFromPalm = Math.hypot(landmarks[4].x - landmarks[9].x, landmarks[4].y - landmarks[9].y)
                > Math.hypot(landmarks[3].x - landmarks[9].x, landmarks[3].y - landmarks[9].y) * 1.08;
              const distinctThumbsUp = thumbRaised && thumbExtendedFromPalm;
              const fistClosed = [[8, 6], [12, 10], [16, 14], [20, 18]].every(([tipIndex, pipIndex]) => {
                const tip = landmarks[tipIndex];
                const pip = landmarks[pipIndex];
                return Math.hypot(tip.x - wrist.x, tip.y - wrist.y) < Math.hypot(pip.x - wrist.x, pip.y - wrist.y) * 1.08;
              });
              const bajrangFist = fistClosed && !distinctThumbsUp;
              if (bajrangFist && !bajrangTriggeredRef.current) {
                if (!bajrangArmedRef.current) {
                  bajrangArmedRef.current = true;
                  setStatus('Closed fist detected. Keep your thumb tucked and trace a full circle with your wrist.');
                }
                const path = bajrangPathRef.current;
                path.push({ x: wrist.x, y: wrist.y, t: now });
                while (path.length && now - path[0].t > 2200) path.shift();
                if (path.length >= 10 && now - path[0].t >= 650) {
                  const center = path.reduce((sum, point) => ({ x: sum.x + point.x / path.length, y: sum.y + point.y / path.length }), { x: 0, y: 0 });
                  const radii = path.map(point => Math.hypot(point.x - center.x, point.y - center.y));
                  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
                  let rotation = 0;
                  for (let i = 1; i < path.length; i++) {
                    const before = Math.atan2(path[i - 1].y - center.y, path[i - 1].x - center.x);
                    const after = Math.atan2(path[i].y - center.y, path[i].x - center.x);
                    let delta = after - before;
                    if (delta > Math.PI) delta -= Math.PI * 2;
                    if (delta < -Math.PI) delta += Math.PI * 2;
                    if (Math.abs(delta) < 1.2) rotation += delta;
                  }
                  if (radius >= 0.035 && radius <= 0.3 && Math.abs(rotation) >= Math.PI * 1.7) {
                    bajrangTriggeredRef.current = true;
                    bajrangPathRef.current = [];
                    setStatus('Bajrang Gun wind-up detected. Launching impact effect.');
                    onBajrangGunTrigger();
                  }
                }
              } else if (!bajrangFist) {
                bajrangPathRef.current = [];
                bajrangTriggeredRef.current = false;
                bajrangArmedRef.current = false;
              }
            } else {
              bajrangPathRef.current = [];
              bajrangTriggeredRef.current = false;
              bajrangArmedRef.current = false;
              namasteSinceRef.current = null;
              namasteTriggeredRef.current = false;
            }
            if (onKamehamehaTrigger && landmarks && secondHand && !bothPalmsOpen) {
              // Bring both wrists together, hold to charge, then thrust them apart.
              // This deliberate two-stage movement avoids firing on a simple pose.
              const wristSpan = Math.hypot(landmarks[0].x - secondHand[0].x, landmarks[0].y - secondHand[0].y);
              if (!beamChargedRef.current && wristSpan < 0.24) {
                beamChargeStartedRef.current ??= now;
                beamChargeSpanRef.current ??= wristSpan;
                if (now - beamChargeStartedRef.current >= 700) {
                  beamChargedRef.current = true;
                  setStatus('Kamehameha charged. Thrust both hands apart to launch.');
                }
              } else if (beamChargedRef.current && wristSpan > Math.max(0.46, (beamChargeSpanRef.current ?? 0.24) + 0.22)) {
                beamChargedRef.current = false;
                beamChargeStartedRef.current = null;
                beamChargeSpanRef.current = null;
                setStatus('Kamehameha launched.');
                onKamehamehaTrigger();
              } else if (!beamChargedRef.current && wristSpan >= 0.24) {
                beamChargeStartedRef.current = null;
                beamChargeSpanRef.current = null;
              }
            } else {
              beamChargeStartedRef.current = null;
              beamChargeSpanRef.current = null;
              beamChargedRef.current = false;
            }
            if (landmarks && onDomainExpansionTrigger) {
              const indexMiddleCrossed = Math.hypot(landmarks[8].x - landmarks[12].x, landmarks[8].y - landmarks[12].y) < 0.055;
              const indexMiddleExtended = landmarks[8].y < landmarks[6].y - 0.025 && landmarks[12].y < landmarks[10].y - 0.025;
              const ringPinkyCurled = [[16, 14], [20, 18]].every(([tip, pip]) => landmarks[tip].y > landmarks[pip].y - 0.005);
              if (!scrollGesture && indexMiddleCrossed && indexMiddleExtended && ringPinkyCurled) {
                domainSignStartedRef.current ||= now;
                if (!domainSignTriggeredRef.current && now - domainSignStartedRef.current >= 1300) {
                  domainSignTriggeredRef.current = true;
                  triggerDomainExpansion();
                  setStatus('Infinity Domain activated by crossed-finger sign.');
                }
              } else { domainSignStartedRef.current = 0; domainSignTriggeredRef.current = false; }
              const extendedIndex = landmarks[8].y < landmarks[6].y - 0.04;
              const otherFingersCurled = [[12, 10], [16, 14], [20, 18]].every(([tip, pip]) => landmarks[tip].y > landmarks[pip].y);
              const dx = landmarks[8].x - landmarks[0].x;
              const dy = landmarks[8].y - landmarks[0].y;
              const angle = Math.atan2(dy, dx);
              if (extendedIndex && otherFingersCurled) {
                if (!twistStartedRef.current) { twistStartedRef.current = now; twistLastAngleRef.current = angle; twistTurnsRef.current = 0; }
                else if (twistLastAngleRef.current !== null) {
                  let delta = angle - twistLastAngleRef.current;
                  if (delta > Math.PI) delta -= Math.PI * 2;
                  if (delta < -Math.PI) delta += Math.PI * 2;
                  if (Math.abs(delta) < 0.65) twistTurnsRef.current += delta;
                  twistLastAngleRef.current = angle;
                  if (!domainTriggeredRef.current && now - twistStartedRef.current > 850 && Math.abs(twistTurnsRef.current) > Math.PI * 1.65) {
                    domainTriggeredRef.current = true;
                    triggerDomainExpansion();
                    setStatus('Infinity Domain activated.');
                  }
                }
              } else { twistStartedRef.current = 0; twistLastAngleRef.current = null; twistTurnsRef.current = 0; domainTriggeredRef.current = false; }
            }
            const indexTip = landmarks?.[8];
            const thumbTip = landmarks?.[4];
            if (!indexTip || !thumbTip) {
              handsMissingSinceRef.current ??= now;
              if (focusAwayReminderEnabled && now - handsMissingSinceRef.current >= 8000 && (lastHandsAwayAlertRef.current === 0 || now - lastHandsAwayAlertRef.current >= 45000)) {
                lastHandsAwayAlertRef.current = now;
                onFocusAwayAlert?.();
              }
              setStatus('No hand detected. Keep one hand visible and adjust lighting or camera position.');
              onExternalPinchState?.(false);
              pinchActiveRef.current = false;
              pinchCandidateSinceRef.current = null;
              circleSearchPathRef.current = [];
              onExternalPointerMove?.(null);
              if (cursorRef.current) cursorRef.current.style.display = 'none';
              return;
            }
            handsMissingSinceRef.current = null;

            const secondIndexTip = result.landmarks[1]?.[8];
            if (zoomEnabled && secondIndexTip) {
              if (!zoomModeRef.current) {
                circleSearchPathRef.current = [];
                onExternalPinchState?.(false);
                onExternalPointerMove?.(null);
                pinchActiveRef.current = false;
                pinchCandidateSinceRef.current = null;
              }
              const span = Math.hypot(indexTip.x - secondIndexTip.x, indexTip.y - secondIndexTip.y);
              if (previousHandSpanRef.current === null) previousHandSpanRef.current = span;
              const spanDelta = span - previousHandSpanRef.current;
              if (Math.abs(spanDelta) >= 0.035) {
                const nextScale = adjustGestureZoom(zoomScaleRef.current, spanDelta);
                previousHandSpanRef.current = span;
                pinchActiveRef.current = false;
                pinchCandidateSinceRef.current = null;
                scrollActiveRef.current = false;
                if (nextScale !== zoomScaleRef.current) {
                  zoomScaleRef.current = nextScale;
                  onZoomChange(nextScale);
                  setStatus(`Two-hand zoom · ${nextScale}%. Move index fingertips apart to zoom in, together to zoom out.`);
                }
              }
              zoomModeRef.current = true;
              const zoomPoint = mapHandPosition({ x: indexTip.x, y: indexTip.y }, window.innerWidth, window.innerHeight);
              if (cursorRef.current) cursorRef.current.style.transform = `translate3d(${zoomPoint.x}px, ${zoomPoint.y}px, 0)`;
              return;
            }
            if (zoomModeRef.current) {
              zoomModeRef.current = false;
              circleSearchPathRef.current = [];
              previousHandSpanRef.current = null;
              setStatus('Two-hand zoom ended. Point with one hand, raise two fingers to scroll, or pinch to select.');
            }

            const mapped = mapHandPosition({ x: indexTip.x, y: indexTip.y }, window.innerWidth, window.innerHeight);
            const point = {
              x: filterXRef.current.filter(mapped.x, now),
              y: filterYRef.current.filter(mapped.y, now),
            };
            // Use the filtered point for the page overlay too; raw landmarks
            // made ink and circle paths much shakier than the visible cursor.
            const normalizedPoint = {
              x: point.x / Math.max(1, window.innerWidth),
              y: point.y / Math.max(1, window.innerHeight),
            };
            onExternalPointerMove?.(normalizedPoint);
            if (cursorRef.current) {
              cursorRef.current.style.display = 'block';
              cursorRef.current.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
            }
            if (isAndroidNative()) {
              HandsFreeOverlay.updateCursor({ x: point.x, y: point.y }).catch(() => {});
            }

            if (scrollGesture) {
              circleSearchPathRef.current = [];
              // Smooth landmark jitter before differencing; otherwise every tiny
              // tracking wobble becomes a visible page nudge.
              const rawScrollY = (landmarks![8].y + landmarks![12].y) / 2;
              const scrollY = scrollFilterRef.current.filter(rawScrollY, now);
              if (previousScrollYRef.current !== null) {
                const delta = calculateHandScrollDelta(previousScrollYRef.current, scrollY, window.innerHeight, scrollSensitivityRef.current);
                if (onExternalScroll) {
                  const normalizedDelta = Math.max(-0.09, Math.min(0.09, (previousScrollYRef.current - scrollY) * scrollSensitivityRef.current));
                  if (Math.abs(normalizedDelta) > 0.0015) onExternalScroll(normalizedDelta);
                } else if (Math.abs(delta) > 1.25) {
                  if (isAndroidNative()) {
                    void HandsFreeOverlay.dispatchScroll({ x: point.x, y: point.y, deltaY: delta }).then(result => {
                      if (!result.dispatched) scrollAtPoint(point.x, point.y, delta);
                    }).catch(() => scrollAtPoint(point.x, point.y, delta));
                  } else scrollAtPoint(point.x, point.y, delta);
                }
              }
              previousScrollYRef.current = scrollY;
              scrollActiveRef.current = true;
              onExternalPinchState?.(false);
              pinchActiveRef.current = false;
              pinchCandidateSinceRef.current = null;
              setStatus('Two-finger scroll active. Move your raised fingers up or down to scroll.');
              return;
            }
            if (scrollActiveRef.current) {
              scrollActiveRef.current = false;
              previousScrollYRef.current = null;
              scrollFilterRef.current.reset();
            }

            if (circleSearchEnabled && onExternalCircle && now >= circleSearchCooldownRef.current) {
              const path = circleSearchPathRef.current;
              path.push({ ...normalizedPoint, t: now });
              // Let slower deliberate loops complete, but discard old movement.
              while (path.length && now - path[0]!.t > 4000) path.shift();
              if (path.length >= 12 && isClosedCirclePath(path)) {
                const center = path.reduce((sum, p) => ({ x: sum.x + p.x / path.length, y: sum.y + p.y / path.length }), { x: 0, y: 0 });
                circleSearchPathRef.current = [];
                circleSearchCooldownRef.current = now + 2500;
                setStatus('Circle recognized. Review the word found at its center before searching.');
                onExternalCircle(center);
              }
            } else circleSearchPathRef.current = [];

            const palmWidth = Math.hypot(landmarks[5].x - landmarks[17].x, landmarks[5].y - landmarks[17].y);
            const pinchCandidate = isPinchGestureWithHysteresis(
              { x: thumbTip.x, y: thumbTip.y },
              { x: indexTip.x, y: indexTip.y },
              palmWidth,
              pinchActiveRef.current,
              pinchPressRatio,
              Math.min(0.48, pinchPressRatio + 0.1),
            );
            if (pinchCandidate) pinchCandidateSinceRef.current ??= now;
            else pinchCandidateSinceRef.current = null;
            const pinching = pinchCandidate && (pinchActiveRef.current
              || now - (pinchCandidateSinceRef.current ?? now) >= 160);
            if (pinching !== pinchActiveRef.current) onExternalPinchState?.(pinching);
            if (pinching && !pinchActiveRef.current && dwellEnabled) {
              if (onExternalSelect) {
                onExternalSelect();
              } else if (isAndroidNative()) {
                HandsFreeOverlay.dispatchClick({ x: point.x, y: point.y }).catch(() => {});
              }
              if (!onExternalSelect) {
                const target = document.elementFromPoint(point.x, point.y)?.closest(FOCUSABLE) || null;
                if (target && !target.closest('[data-head-pointer-ignore="true"]')) {
                  if (target instanceof HTMLElement) target.click();
                  const label = (target.getAttribute('aria-label') || target.textContent || 'control').trim().replace(/\s+/g, ' ').slice(0, 48);
                  setStatus(`Pinch selected ${label}. Release before selecting again.`);
                }
              }
            }
            pinchActiveRef.current = pinching;
            if (!pinching && !bajrangArmedRef.current && !domainTriggerInProgressRef.current) {
              setStatus(dwellEnabled
                ? `Hand pointer active${gpuAccelerated ? ' · GPU accelerated' : ' · CPU mode'}. Point with your index finger; pinch to select.`
                : `Hand pointer active${gpuAccelerated ? ' · GPU accelerated' : ' · CPU mode'}. Selection is off; enable gesture-to-select to use pinch.`);
            }
          } catch (error) {
            console.warn('Local hand tracking frame failed.', error);
          }
        };
        frameRef.current = requestAnimationFrame(processHandFrame);
        startingRef.current = false;
        setStatus(`Hand pointer active${gpuAccelerated ? ' · GPU accelerated' : ' · CPU mode'}. Point with your index finger; pinch thumb and index to select.`);
        return;
      }
      startupStage = 'downloading the face model';
      setStatus('Downloading face model from Google…');
      const modelResponse = await fetch(FACE_MODEL_URL, { mode: 'cors', credentials: 'omit' });
      if (!modelResponse.ok) throw new Error(`Face model download returned HTTP ${modelResponse.status}. Check access to storage.googleapis.com.`);
      const modelBuffer = new Uint8Array(await modelResponse.arrayBuffer());
      if (modelBuffer.byteLength === 0) throw new Error('Face model download returned an empty file.');
      if (stoppedRef.current) { startingRef.current = false; return; }
      startupStage = 'initializing the MediaPipe face model';
      setStatus(`Face model downloaded (${Math.round(modelBuffer.byteLength / 1024)} KB); initializing local tracking…`);
      const faceOptions = (delegate: 'GPU' | 'CPU') => ({
        baseOptions: { modelAssetBuffer: modelBuffer, delegate },
        runningMode: 'VIDEO' as const,
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
      let detector: FaceLandmarker;
      try { detector = await visionRuntime.FaceLandmarker.createFromOptions(vision, faceOptions('GPU')); }
      catch (gpuError) {
        console.info('GPU face tracking is unavailable; using the CPU delegate.', gpuError);
        detector = await visionRuntime.FaceLandmarker.createFromOptions(vision, faceOptions('CPU'));
      }
      if (stoppedRef.current) { detector.close(); startingRef.current = false; return; }
      detectorRef.current = detector;
      if (cursorRef.current) cursorRef.current.style.display = 'block';
      setStatus('Face found? Hold your head comfortably centered to calibrate.');

      const processFrame = (now: number) => {
        if (stoppedRef.current) return;
        frameRef.current = requestAnimationFrame(processFrame);
        if (!detectorRef.current || !videoRef.current || videoRef.current.readyState < 2 || now - lastFrameRef.current < 90) return;
        lastFrameRef.current = now;
        try {
          const result = detectorRef.current.detectForVideo(videoRef.current, now);
          reportEyeState(result.faceLandmarks[0], now);
          const nose = result.faceLandmarks[0]?.[1];
          if (!nose) {
            setStatus('No face detected. Adjust lighting or camera position.');
            onExternalPointerMove?.(null);
            if (cursorRef.current) cursorRef.current.style.display = 'none';
            dwellTargetRef.current = null;
            dwellFiredRef.current = null;
            return;
          }
          latestNoseRef.current = { x: nose.x, y: nose.y };
          if (!baselineRef.current) baselineRef.current = latestNoseRef.current;
          const raw = mapHeadPosition(latestNoseRef.current, baselineRef.current, window.innerWidth, window.innerHeight);
          const point = {
            x: filterXRef.current.filter(raw.x, now),
            y: filterYRef.current.filter(raw.y, now),
          };
          onExternalPointerMove?.({ x: point.x / Math.max(1, window.innerWidth), y: point.y / Math.max(1, window.innerHeight) });
          const cursor = cursorRef.current;
          if (cursor) {
            cursor.style.display = 'block';
            cursor.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
          }
          if (isAndroidNative()) {
            HandsFreeOverlay.updateCursor({ x: point.x, y: point.y }).catch(() => {});
          }
          if (onExternalPointerMove) { dwellTargetRef.current = null; return; }
          if (!dwellEnabled) { dwellTargetRef.current = null; return; }
          const target = document.elementFromPoint(point.x, point.y)?.closest(FOCUSABLE) || null;
          if (!target || target.closest('[data-head-pointer-ignore="true"]')) {
            dwellTargetRef.current = null;
            dwellFiredRef.current = null;
            return;
          }
          if (target !== dwellTargetRef.current) {
            dwellTargetRef.current = target;
            dwellStartedRef.current = now;
            dwellFiredRef.current = null;
          }
          const elapsed = now - dwellStartedRef.current;
          const progress = Math.min(1, elapsed / 1400);
          if (cursor) cursor.style.setProperty('--dwell-progress', String(progress));
          if (elapsed >= 1400 && dwellFiredRef.current !== target) {
            dwellFiredRef.current = target;
            if (isAndroidNative()) {
              HandsFreeOverlay.dispatchClick({ x: point.x, y: point.y }).catch(() => {});
            }
            if (target instanceof HTMLElement) target.click();
            const label = (target.getAttribute('aria-label') || target.textContent || 'control').trim().replace(/\s+/g, ' ').slice(0, 48);
            setStatus(`Selected ${label}. Move your head away to select another control.`);
          }
        } catch (error) {
          console.warn('Local face tracking frame failed.', error);
        }
      };
      frameRef.current = requestAnimationFrame(processFrame);
      startingRef.current = false;
      setStatus('Hands-free pointer active. Move your head; dwell 1.4 seconds to select.');
    } catch (error) {
      console.error('Hands-free pointer startup failed.', { stage: startupStage, error });
      stop();
      startingRef.current = false;
      const errorName = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
      const reason = errorName === 'NotAllowedError' || errorName === 'PermissionDeniedError'
        ? 'Camera access was denied or the permission prompt was dismissed. For the Chrome extension, reopen the hands-free side panel, press Start, and choose Allow on the camera prompt. If no prompt appears, check Chrome camera settings and Windows camera privacy settings.'
        : errorName === 'NotFoundError'
          ? 'No camera was found. Connect or enable a webcam, then try again.'
          : errorName === 'NotReadableError' || errorName === 'TrackStartError'
            ? 'The camera is busy or unavailable. Close other camera apps or tabs and try again.'
            : errorName === 'OverconstrainedError'
              ? 'The camera cannot satisfy the requested video settings. Try another camera.'
              : errorName === 'SecurityError'
                ? 'Camera access is blocked by browser security. Open MindVault over HTTPS and check site permissions.'
                : `Could not start local camera tracking while ${startupStage}: ${describeStartupError(error)}`;
      setStatus(reason);
    }
  };

  const calibrate = () => {
    if (!latestNoseRef.current) { setStatus('A face must be visible before calibration.'); return; }
    baselineRef.current = { ...latestNoseRef.current };
    filterXRef.current.reset();
    filterYRef.current.reset();
    setStatus('Re-centered. Hold a comfortable neutral head position to control the pointer.');
  };

  useImperativeHandle(ref, () => ({ start, stop, calibrate }));

  useEffect(() => () => stop(), []);

  return <>
    <div className={`${active ? 'fixed bottom-4 right-4 z-[90] w-44 rounded-xl border border-cyan-300/40 bg-midnight-950 p-2 shadow-2xl' : 'hidden'}`}>
      <video ref={videoRef} muted playsInline aria-label="Live local camera preview for hands-free pointer" className="h-24 w-full rounded-lg bg-black object-cover [transform:scaleX(-1)]" />
      <p className="mt-1 text-[9px] text-cyan-100">Camera active · {mode === 'hand' ? 'hand landmarks' : 'face landmarks'} processed on this device · not recorded</p>
      <button type="button" onClick={stop} className="mt-2 w-full rounded-lg border border-rose-300/35 px-2 py-1.5 text-[11px] font-semibold text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300">Stop camera and pointer</button>
    </div>
    <div ref={cursorRef} aria-hidden="true" data-head-pointer-ignore="true" className="head-pointer-cursor fixed left-0 top-0 z-[100] hidden h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-cyan-200 bg-cyan-300/25 shadow-[0_0_0_4px_rgba(8,145,178,.25),0_0_22px_rgba(34,211,238,.7)] pointer-events-none" />
  </>;
});

HandsFreeController.displayName = 'HandsFreeController';
