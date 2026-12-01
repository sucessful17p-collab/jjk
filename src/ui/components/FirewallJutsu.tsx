import React, { useEffect, useRef, useState } from 'react';
import { Flame, Hand, Wind } from 'lucide-react';
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import type { FaceEffectCapture } from './HandsFreeController';

const FACE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const HOLD_MS = 900;
const TEMPLATE_LANDMARKS = [0, 5, 6, 8, 9, 10, 12, 13, 14, 16, 17, 18, 20];
interface JutsuCalibration { namaste?: number[]; twoFingers?: number[]; breathRms?: number; mouthPucker?: number }
type Stage = 'namaste-1' | 'two-fingers' | 'namaste-2' | 'blow';
const STAGE_COPY: Record<Stage, string> = {
  'namaste-1': 'Step 1 of 4 · Hold your hands together in Namaste',
  'two-fingers': 'Step 2 of 4 · Show the two-index-finger pose from your reference',
  'namaste-2': 'Step 3 of 4 · Return to Namaste and hold',
  blow: 'Step 4 of 4 · Purse your lips and blow toward the microphone',
};

function distance(a?: { x: number; y: number }, b?: { x: number; y: number }): number {
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;
}

export function classifyFirewallPose(handSets: { x: number; y: number; z: number }[][]): 'namaste' | 'two-fingers' | null {
  if (handSets.length < 2) return null;
  const [a, b] = handSets;
  const indexNear = distance(a[8], b[8]) < 0.15;
  const wristsNear = distance(a[0], b[0]) < 0.68;
  if (!indexNear || !wristsNear) return null;
  const indexExtended = (hand: typeof a) => hand[8].y < hand[6].y - 0.015;
  const fingersExtended = (hand: typeof a) => [8, 12, 16, 20].every((tip, i) => hand[tip].y < hand[[6, 10, 14, 18][i]].y - 0.012);
  const otherFingersCurled = (hand: typeof a) => [12, 16, 20].every((tip, i) => hand[tip].y > hand[[10, 14, 18][i]].y - 0.005);
  if (fingersExtended(a) && fingersExtended(b)) return 'namaste';
  if (indexExtended(a) && indexExtended(b) && otherFingersCurled(a) && otherFingersCurled(b)) return 'two-fingers';
  return null;
}

export function captureJutsuPoseTemplate(handSets: { x: number; y: number; z: number }[][]): number[] | null {
  if (handSets.length < 2) return null;
  const hands = [...handSets].sort((a, b) => a[0].x - b[0].x).slice(0, 2);
  const span = Math.max(distance(hands[0][0], hands[1][0]), 0.08);
  const centerX = (hands[0][0].x + hands[1][0].x) / 2;
  const centerY = (hands[0][0].y + hands[1][0].y) / 2;
  return hands.flatMap(hand => TEMPLATE_LANDMARKS.flatMap(i => [(hand[i].x - centerX) / span, (hand[i].y - centerY) / span]));
}

export function matchesJutsuPoseTemplate(handSets: { x: number; y: number; z: number }[][], template?: number[]): boolean {
  const current = captureJutsuPoseTemplate(handSets);
  if (!current || !template || current.length !== template.length) return false;
  const rootMeanSquareError = Math.sqrt(current.reduce((sum, point, i) => sum + (point - template[i]) ** 2, 0) / current.length);
  return rootMeanSquareError < 0.18;
}

function loadJutsuCalibration(): JutsuCalibration {
  try {
    const value = JSON.parse(localStorage.getItem('mindvault-jutsu-calibration') || '{}') as JutsuCalibration;
    const valid = (points?: number[]) => Array.isArray(points) && points.length === 52 && points.every(Number.isFinite);
    return {
      ...(valid(value.namaste) ? { namaste: value.namaste } : {}),
      ...(valid(value.twoFingers) ? { twoFingers: value.twoFingers } : {}),
      ...(typeof value.breathRms === 'number' && Number.isFinite(value.breathRms) ? { breathRms: value.breathRms } : {}),
      ...(typeof value.mouthPucker === 'number' && Number.isFinite(value.mouthPucker) ? { mouthPucker: value.mouthPucker } : {}),
    };
  } catch { return {}; }
}

export function FirewallJutsuOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pin === '1234') onUnlock();
    else { setError('That code did not match. Try again.'); setPin(''); }
  };
  return <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-[#090b17] p-5" role="dialog" aria-modal="true" aria-labelledby="firewall-title">
    <div className="jutsu-flash" aria-hidden="true" />
    <div className="jutsu-flames" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <span key={index} style={{ '--left': `${(index * 37) % 100}%`, '--tilt': `${(index % 7) * 5 - 15}deg`, animationDelay: `${-((index % 9) * 0.21)}s`, animationDuration: `${1.45 + (index % 5) * 0.24}s` } as React.CSSProperties}/>)}</div>
    <div className="jutsu-embers" aria-hidden="true">{Array.from({ length: 34 }, (_, index) => <i key={index} style={{ left: `${(index * 53) % 100}%`, animationDelay: `${-((index % 12) * 0.27)}s`, animationDuration: `${1.8 + (index % 6) * 0.35}s` }}/>)}</div>
    <div className="relative z-10 w-full max-w-md rounded-3xl border border-orange-300/30 bg-slate-950/90 p-7 text-center shadow-2xl shadow-orange-500/20 backdrop-blur-xl">
      <Flame className="mx-auto h-12 w-12 text-orange-300" aria-hidden="true"/>
      <p className="mt-3 font-mono text-xs uppercase tracking-[0.35em] text-orange-200">Firewall Jutsu</p>
      <h2 id="firewall-title" className="mt-2 text-2xl font-black text-white">SCREEN SEALED</h2>
      <p className="mt-2 text-sm text-slate-300">Enter the jutsu code to dismiss the visual screen.</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <label htmlFor="jutsu-pin" className="sr-only">Jutsu code</label>
        <input id="jutsu-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={4} pattern="[0-9]{4}" value={pin} onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full rounded-xl border border-orange-300/30 bg-slate-900 px-4 py-3 text-center font-mono text-xl tracking-[0.6em] text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300" placeholder="••••" autoFocus required />
        <button className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-3 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200">Open screen</button>
        {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      </form>
      <p className="mt-4 border-t border-white/10 pt-3 text-xs leading-5 text-amber-100/80">This is a playful screen overlay only. Code 1234 is not secure and does not lock or encrypt your vault. Use MindVault’s real vault lock for privacy.</p>
    </div>
  </div>;
}

export function InfinityDomainOverlay({ onDismiss, portrait = null }: { onDismiss: () => void; portrait?: FaceEffectCapture | null }) {
  useEffect(() => { const timer = window.setTimeout(onDismiss, 7600); return () => window.clearTimeout(timer); }, [onDismiss]);
  const points = portrait?.landmarks;
  const eyeLeft = points?.[33];
  const eyeRight = points?.[263];
  const eyeCenterY = points ? (points[159].y + points[145].y + points[386].y + points[374].y) / 4 * (portrait?.height ?? 1) : 0;
  const imageEyeLeft = eyeLeft && portrait ? { x: eyeLeft.x * portrait.width, y: eyeLeft.y * portrait.height } : null;
  const imageEyeRight = eyeRight && portrait ? { x: eyeRight.x * portrait.width, y: eyeRight.y * portrait.height } : null;
  const eyeWidth = imageEyeLeft && imageEyeRight ? Math.hypot(imageEyeRight.x - imageEyeLeft.x, imageEyeRight.y - imageEyeLeft.y) : 0;
  const eyeCenterX = imageEyeLeft && imageEyeRight ? (imageEyeLeft.x + imageEyeRight.x) / 2 : 0;
  const eyeAngle = imageEyeLeft && imageEyeRight ? Math.atan2(imageEyeRight.y - imageEyeLeft.y, imageEyeRight.x - imageEyeLeft.x) * 180 / Math.PI : 0;
  const forehead = points?.[10];
  const hairTop = forehead && portrait ? forehead.y * portrait.height - eyeWidth * 0.62 : 0;
  const hairBottom = eyeCenterY - eyeWidth * 0.26;
  const hairLeft = eyeCenterX - eyeWidth * 1.08;
  const hairRight = eyeCenterX + eyeWidth * 1.08;
  const hairPath = `M ${hairLeft} ${hairBottom} L ${hairLeft - eyeWidth * 0.05} ${hairTop + eyeWidth * 0.35} L ${eyeCenterX - eyeWidth * 0.76} ${hairTop + eyeWidth * 0.26} L ${eyeCenterX - eyeWidth * 0.57} ${hairTop} L ${eyeCenterX - eyeWidth * 0.22} ${hairTop + eyeWidth * 0.23} L ${eyeCenterX} ${hairTop - eyeWidth * 0.16} L ${eyeCenterX + eyeWidth * 0.23} ${hairTop + eyeWidth * 0.2} L ${eyeCenterX + eyeWidth * 0.62} ${hairTop - eyeWidth * 0.03} L ${eyeCenterX + eyeWidth * 0.65} ${hairTop + eyeWidth * 0.3} L ${hairRight + eyeWidth * 0.04} ${hairTop + eyeWidth * 0.35} L ${hairRight} ${hairBottom} L ${eyeCenterX + eyeWidth * 0.55} ${hairBottom - eyeWidth * 0.3} L ${eyeCenterX + eyeWidth * 0.22} ${hairBottom + eyeWidth * 0.06} L ${eyeCenterX} ${hairBottom - eyeWidth * 0.25} L ${eyeCenterX - eyeWidth * 0.3} ${hairBottom + eyeWidth * 0.04} Z`;
  const showPortrait = !!portrait && !!imageEyeLeft && !!imageEyeRight && !!forehead && !!points?.[386] && !!points?.[374];
  return <><div className="infinity-wave infinity-wave--transform" aria-hidden="true"/><div className={`infinity-domain infinity-domain--transform${showPortrait ? ' infinity-domain--portrait' : ''}`} role="status" aria-live="assertive" aria-label="Blindfold wraps over your detected face, hair turns white, then Infinity Domain appears">
    <div className="infinity-domain__beam" aria-hidden="true" />
    {showPortrait && portrait ? <div className="infinity-domain__portrait-stage" aria-hidden="true">
      <img src={portrait.imageDataUrl} alt="" />
      <svg viewBox={`0 0 ${portrait.width} ${portrait.height}`} preserveAspectRatio="xMidYMid meet">
        <path className="infinity-domain__portrait-hair" d={hairPath} />
        <g className="infinity-domain__portrait-band" transform={`rotate(${eyeAngle} ${eyeCenterX} ${eyeCenterY})`}>
          <path d={`M ${eyeCenterX - eyeWidth * 1.55} ${eyeCenterY - eyeWidth * .13} Q ${eyeCenterX} ${eyeCenterY - eyeWidth * .2} ${eyeCenterX + eyeWidth * 1.55} ${eyeCenterY - eyeWidth * .13} L ${eyeCenterX + eyeWidth * 1.55} ${eyeCenterY + eyeWidth * .18} Q ${eyeCenterX} ${eyeCenterY + eyeWidth * .25} ${eyeCenterX - eyeWidth * 1.55} ${eyeCenterY + eyeWidth * .18} Z`} />
          <path className="infinity-domain__portrait-tail" d={`M ${eyeCenterX - eyeWidth * 1.45} ${eyeCenterY} L ${eyeCenterX - eyeWidth * 2.25} ${eyeCenterY + eyeWidth * .42} L ${eyeCenterX - eyeWidth * 2.05} ${eyeCenterY + eyeWidth * .58} L ${eyeCenterX - eyeWidth * 1.3} ${eyeCenterY + eyeWidth * .18} Z`} />
          <path className="infinity-domain__portrait-tail" d={`M ${eyeCenterX + eyeWidth * 1.45} ${eyeCenterY} L ${eyeCenterX + eyeWidth * 2.25} ${eyeCenterY + eyeWidth * .42} L ${eyeCenterX + eyeWidth * 2.05} ${eyeCenterY + eyeWidth * .58} L ${eyeCenterX + eyeWidth * 1.3} ${eyeCenterY + eyeWidth * .18} Z`} />
        </g>
      </svg>
    </div> : <div className="infinity-domain__avatar" aria-hidden="true"><div className="infinity-domain__face"/><div className="infinity-domain__hair"/></div>}
    {!showPortrait && <div className="infinity-domain__blindfold" aria-hidden="true"><span/><span/></div>}
    <div className="infinity-domain__rings" aria-hidden="true"><i/><i/><i/><i/></div>
    <div className="infinity-domain__core" aria-hidden="true">∞</div>
    <p className="infinity-domain__label">INFINITY DOMAIN</p>
    <p className="infinity-domain__hint">A moment of infinite stillness</p>
  </div></>;
}

export function KamehamehaOverlay({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => { const timer = window.setTimeout(onDismiss, 3200); return () => window.clearTimeout(timer); }, [onDismiss]);
  return <div className="kamehameha" role="status" aria-live="assertive" aria-label="Kamehameha energy beam visual effect">
    <div className="kamehameha__flash" aria-hidden="true" />
    <div className="kamehameha__orb" aria-hidden="true"><i/><i/><i/></div>
    <div className="kamehameha__beam" aria-hidden="true"><i/><i/></div>
    <div className="kamehameha__impact" aria-hidden="true" />
    <p className="kamehameha__label">KAMEHAMEHA</p>
    <p className="kamehameha__caption">Two-hand charge · thrust to launch</p>
  </div>;
}

export function BajrangGunOverlay({ onDismiss }: { onDismiss: () => void }) {
  useEffect(() => { const timer = window.setTimeout(onDismiss, 3900); return () => window.clearTimeout(timer); }, [onDismiss]);
  return <div className="bajrang-gun" role="status" aria-live="assertive" aria-label="Gomu Gomu no Bajrang Gun punch animation">
    <div className="bajrang-gun__storm" aria-hidden="true" />
    <div className="bajrang-gun__shockwave" aria-hidden="true"><i/><i/><i/></div>
    <div className="bajrang-gun__impact" aria-hidden="true" />
    <svg className="bajrang-gun__fist" viewBox="0 0 400 320" role="img" aria-label="A giant glowing, stylized fist punching forward">
      <defs>
        <linearGradient id="bajrang-fist-fill" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fffbe1"/><stop offset=".38" stopColor="#ffd56a"/><stop offset=".76" stopColor="#ff9b2f"/><stop offset="1" stopColor="#c94125"/></linearGradient>
        <radialGradient id="bajrang-fist-glow"><stop stopColor="#fff9d9" stopOpacity=".9"/><stop offset="1" stopColor="#ff8a27" stopOpacity="0"/></radialGradient>
      </defs>
      <ellipse cx="218" cy="178" rx="190" ry="146" fill="url(#bajrang-fist-glow)"/>
      <g stroke="#6a2419" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round">
        <path fill="#f5a03b" d="M22 193 133 170l48 77-120 41-42-39z"/>
        <path fill="url(#bajrang-fist-fill)" d="M69 211 155 185l18-56q5-17 21-15l13 2 4-48q2-20 21-19 20 1 19 21l-2 50 16-54q6-18 25-12 19 7 11 26l-17 52 27-39q11-15 27-5 16 11 5 28l-24 39 24-21q15-12 28 1 13 15-1 29l-46 48q-23 23-57 29l-81 14-86 34z"/>
        <path fill="none" stroke="#fff3c1" strokeWidth="6" d="m204 119 40 6m-35 16 49 8m-17-31 42 9m-22 16 39 7m-49 23 62 9"/>
        <path fill="none" stroke="#a84a24" strokeWidth="5" d="m107 220 48-15m-31 46 45-18"/>
      </g>
    </svg>
    <p className="bajrang-gun__title">GOMU GOMU NO</p>
    <h2 className="bajrang-gun__name">BAJRANG GUN</h2>
    <p className="bajrang-gun__caption">Arm-circle wind-up · impact!</p>
  </div>;
}

export const FirewallJutsu: React.FC<{ onTriggered: () => void; disabled?: boolean }> = ({ onTriggered, disabled = false }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const handsRef = useRef<HandLandmarker | null>(null);
  const faceRef = useRef<FaceLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const stageRef = useRef<Stage>('namaste-1');
  const stageSinceRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const latestHandsRef = useRef<{ x: number; y: number; z: number }[][]>([]);
  const poseSamplesRef = useRef<number[][]>([]);
  const latestPuckerRef = useRef(0);
  const triggeredRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [handsReady, setHandsReady] = useState(false);
  const [stage, setStage] = useState<Stage>('namaste-1');
  const [status, setStatus] = useState('Camera and microphone are off. Nothing is being detected.');
  const [error, setError] = useState('');
  const [calibration, setCalibration] = useState<JutsuCalibration>(loadJutsuCalibration);
  const calibrationRef = useRef(calibration);

  useEffect(() => { calibrationRef.current = calibration; try { localStorage.setItem('mindvault-jutsu-calibration', JSON.stringify(calibration)); } catch { /* calibration remains active for this session */ } }, [calibration]);

  const stop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    handsRef.current?.close(); handsRef.current = null;
    faceRef.current?.close(); faceRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    void audioContextRef.current?.close(); audioContextRef.current = null; analyserRef.current = null;
    setRunning(false);
    setHandsReady(false);
    if (!triggeredRef.current) setStatus('Tracking stopped. Camera and microphone are off.');
  };

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    handsRef.current?.close(); faceRef.current?.close();
    streamRef.current?.getTracks().forEach(track => track.stop());
    void audioContextRef.current?.close();
  }, []);

  const advance = (next: Stage, message: string) => {
    stageRef.current = next; stageSinceRef.current = null; setStage(next); setStatus(message);
  };

  async function start() {
    setError(''); triggeredRef.current = false; advance('namaste-1', STAGE_COPY['namaste-1']);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) throw new Error('Camera tracking requires a supported browser over HTTPS or localhost.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }, audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview is unavailable.');
      video.srcObject = stream; await video.play();
      const audioTrack = stream.getAudioTracks()[0];
      if (!audioTrack) throw new Error('Microphone permission is required to detect the final breath gesture.');
      const audioContext = new AudioContext(); audioContextRef.current = audioContext;
      await audioContext.resume();
      const source = audioContext.createMediaStreamSource(new MediaStream([audioTrack]));
      const analyser = audioContext.createAnalyser(); analyser.fftSize = 512; source.connect(analyser); analyserRef.current = analyser;
      setStatus('Loading MediaPipe hand and face models on this device…');
      const visionRuntime = await import('@mediapipe/tasks-vision');
      const vision = await visionRuntime.FilesetResolver.forVisionTasks(WASM_URL);
      const [handResponse, faceResponse] = await Promise.all([fetch(HAND_MODEL_URL, { mode: 'cors', credentials: 'omit' }), fetch(FACE_MODEL_URL, { mode: 'cors', credentials: 'omit' })]);
      if (!handResponse.ok || !faceResponse.ok) throw new Error('Could not download the local MediaPipe models. Check connection and try again.');
      const [handBytes, faceBytes] = await Promise.all([handResponse.arrayBuffer(), faceResponse.arrayBuffer()]);
      const [handDetector, faceDetector] = await Promise.all([
        visionRuntime.HandLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: new Uint8Array(handBytes), delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 }),
        visionRuntime.FaceLandmarker.createFromOptions(vision, { baseOptions: { modelAssetBuffer: new Uint8Array(faceBytes), delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true }),
      ]);
      handsRef.current = handDetector; faceRef.current = faceDetector; setRunning(true);
      const sample = new Uint8Array(analyser.fftSize);
      const process = (now: number) => {
        rafRef.current = requestAnimationFrame(process);
        if (!handsRef.current || !faceRef.current || !videoRef.current || videoRef.current.readyState < 2 || now - lastFrameRef.current < 100) return;
        lastFrameRef.current = now;
        const hands = handsRef.current.detectForVideo(videoRef.current, now);
        latestHandsRef.current = hands.landmarks;
        setHandsReady(hands.landmarks.length >= 2);
        const sampleVector = captureJutsuPoseTemplate(hands.landmarks);
        if (sampleVector) poseSamplesRef.current = [...poseSamplesRef.current.slice(-5), sampleVector];
        else poseSamplesRef.current = [];
        const face = faceRef.current.detectForVideo(videoRef.current, now);
        latestPuckerRef.current = face.faceBlendshapes?.[0]?.categories.find(item => item.categoryName === 'mouthPucker')?.score || 0;
        const currentStage = stageRef.current;
        let condition = false;
        if (currentStage === 'namaste-1' || currentStage === 'namaste-2') condition = calibrationRef.current.namaste
          ? matchesJutsuPoseTemplate(hands.landmarks, calibrationRef.current.namaste)
          : classifyFirewallPose(hands.landmarks) === 'namaste';
        else if (currentStage === 'two-fingers') condition = calibrationRef.current.twoFingers
          ? matchesJutsuPoseTemplate(hands.landmarks, calibrationRef.current.twoFingers)
          : classifyFirewallPose(hands.landmarks) === 'two-fingers';
        else {
          analyser.getByteTimeDomainData(sample);
          let sum = 0; for (const point of sample) { const centered = (point - 128) / 128; sum += centered * centered; }
          const rms = Math.sqrt(sum / sample.length);
          condition = latestPuckerRef.current > (calibrationRef.current.mouthPucker ?? 0.35)
            && rms > (calibrationRef.current.breathRms ?? 0.035);
        }
        if (!condition) { stageSinceRef.current = null; return; }
        if (stageSinceRef.current === null) { stageSinceRef.current = now; return; }
        if (now - stageSinceRef.current < HOLD_MS) return;
        if (currentStage === 'namaste-1') advance('two-fingers', STAGE_COPY['two-fingers']);
        else if (currentStage === 'two-fingers') advance('namaste-2', STAGE_COPY['namaste-2']);
        else if (currentStage === 'namaste-2') advance('blow', STAGE_COPY.blow);
        else {
          triggeredRef.current = true; stop(); onTriggered();
        }
      };
      rafRef.current = requestAnimationFrame(process);
      setStatus(STAGE_COPY['namaste-1']);
    } catch (e) {
      stop(); setError(e instanceof Error ? e.message : 'Could not start local gesture tracking.');
    }
  }

  function savePoseTemplate(key: 'namaste' | 'twoFingers') {
    const samples = poseSamplesRef.current;
    if (!samples.length) return;
    const average = samples[0].map((_, i) => samples.reduce((sum, sample) => sum + sample[i], 0) / samples.length);
    setCalibration(previous => ({ ...previous, [key]: average }));
    setStatus(`${key === 'namaste' ? 'Namaste' : 'Two-index'} pose calibrated from ${samples.length} recent camera frames.`);
  }

  async function calibrateBreath() {
    const analyser = analyserRef.current;
    if (!running || !analyser) return;
    setError(''); setStatus('Blow steadily toward the microphone for 2 seconds to calibrate breath and lip-pucker thresholds…');
    const sample = new Uint8Array(analyser.fftSize);
    let peakRms = 0; let peakPucker = 0;
    const startedAt = performance.now();
    while (performance.now() - startedAt < 2200) {
      analyser.getByteTimeDomainData(sample);
      let sum = 0; for (const point of sample) { const centered = (point - 128) / 128; sum += centered * centered; }
      peakRms = Math.max(peakRms, Math.sqrt(sum / sample.length));
      peakPucker = Math.max(peakPucker, latestPuckerRef.current);
      await new Promise(resolve => window.setTimeout(resolve, 80));
    }
    if (peakRms < 0.02 || peakPucker < 0.12) {
      setError('Breath calibration was too quiet or lip pucker was not visible. Move closer to the mic, face the camera, and try again.');
      setStatus('Breath calibration needs a stronger sample.'); return;
    }
    setCalibration(previous => ({ ...previous, breathRms: Math.max(0.012, peakRms * 0.48), mouthPucker: Math.max(0.12, peakPucker * 0.5) }));
    setStatus('Breath and lip-pucker thresholds calibrated and saved on this device.');
  }

  return <>
    <section className="space-y-5 rounded-2xl border border-orange-300/15 bg-midnight-900 p-5" aria-labelledby="jutsu-heading">
      <header className="rounded-2xl border border-orange-300/15 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 sm:p-7">
        <div className="flex items-center gap-3"><Flame className="h-8 w-8 text-orange-300" aria-hidden="true"/><div><h1 id="jutsu-heading" className="text-xl font-bold text-white">Firewall Jutsu</h1><p className="text-sm text-slate-400">An optional, on-device gesture ritual with a fire-screen effect</p></div></div>
        <p className="mt-4 text-sm leading-6 text-slate-300">Hold Namaste → show the two-index-finger pose → Namaste again → purse your lips and blow. Each hand pose must be held briefly; the final step uses the camera and microphone locally. No frames or audio are recorded or uploaded. You can calibrate your own two hand poses below to help account for camera angle and hand shape.</p>
        <p className="mt-2 text-xs text-amber-200">The 1234 code only dismisses the playful screen effect. It is not a security feature and does not protect vault data. Use the real vault lock for that.</p>
      </header>
      <div className="grid gap-5 md:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950 p-4">
          <video ref={videoRef} muted playsInline className="aspect-video w-full rounded-xl bg-black object-contain" aria-label="Local camera preview for gesture recognition"/>
          <p role="status" aria-live="polite" className="text-sm text-slate-300">{status}</p>
          {!running ? <button disabled={disabled} title={disabled ? 'Stop the hands-free pointer camera first.' : undefined} onClick={() => void start()} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-40"><Hand size={17}/>Start local tracking</button> : <button onClick={stop} className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200">Stop camera and microphone</button>}
          {disabled && <p className="text-xs text-amber-200">Stop the active face/hand pointer before starting gesture calibration. Only one camera flow runs at a time.</p>}
        </div>
        <ol className="space-y-2 rounded-2xl border border-slate-700 bg-slate-950 p-4 text-sm">
          {(['namaste-1', 'two-fingers', 'namaste-2', 'blow'] as Stage[]).map((item, index) => <li key={item} aria-current={stage === item ? 'step' : undefined} className={`flex gap-3 rounded-xl p-3 ${stage === item ? 'bg-orange-400/10 text-orange-100 ring-1 ring-orange-300/30' : 'text-slate-400'}`}><span className="font-mono">0{index + 1}</span><span>{item === 'namaste-1' ? 'Namaste pose' : item === 'two-fingers' ? 'Two index fingers together' : item === 'namaste-2' ? 'Namaste again' : 'Pursed-lip blow'}</span></li>)}
          <li className="mt-3 flex items-center gap-2 border-t border-slate-800 pt-4 text-xs text-slate-400"><Wind size={15} aria-hidden="true"/>Breath detection is approximate and depends on mic placement and ambient noise.</li>
        </ol>
      </div>
      <div className="rounded-xl border border-orange-300/20 bg-slate-950/70 p-4">
        <h3 className="text-sm font-semibold text-white">Calibrate your hand poses</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Start local tracking, hold one pose in the preview, and save it. Repeat for the two-index pose. This stores only normalized landmark numbers in this browser; it does not upload video or retrain MediaPipe.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!running || !handsReady} onClick={() => savePoseTemplate('namaste')} className="rounded-lg border border-orange-300/30 px-3 py-2 text-xs text-orange-100 disabled:opacity-40">{calibration.namaste ? 'Relearn Namaste' : 'Save current Namaste pose'}</button>
          <button type="button" disabled={!running || !handsReady} onClick={() => savePoseTemplate('twoFingers')} className="rounded-lg border border-orange-300/30 px-3 py-2 text-xs text-orange-100 disabled:opacity-40">{calibration.twoFingers ? 'Relearn two-index pose' : 'Save current two-index pose'}</button>
          <button type="button" disabled={!running} onClick={() => void calibrateBreath()} className="rounded-lg border border-cyan-300/30 px-3 py-2 text-xs text-cyan-100 disabled:opacity-40">{calibration.breathRms ? 'Relearn breath signal' : 'Calibrate breath signal'}</button>
          {(calibration.namaste || calibration.twoFingers) && <button type="button" onClick={() => setCalibration({})} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">Clear calibration</button>}
        </div>
        <p className="mt-2 text-[11px] text-slate-400">Saved locally: {calibration.namaste ? 'Namaste' : 'no Namaste template'} · {calibration.twoFingers ? 'two-index pose' : 'no two-index template'} · {calibration.breathRms ? 'breath calibrated' : 'default breath threshold'}</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{error}</p>}
    </section>
  </>;
};
