import React, { useEffect, useRef, useState } from 'react';
import { Flame, Hand, Wind } from 'lucide-react';
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';

const FACE_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const HOLD_MS = 900;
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

export function FirewallJutsuOverlay({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (pin === '1234') onUnlock();
    else { setError('That code did not match. Try again.'); setPin(''); }
  };
  return <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-hidden bg-[#090b17] p-5" role="dialog" aria-modal="true" aria-labelledby="firewall-title">
    <div className="jutsu-flames" aria-hidden="true"><span/><span/><span/><span/><span/></div>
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

export const FirewallJutsu: React.FC<{ onTriggered: () => void }> = ({ onTriggered }) => {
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
  const triggeredRef = useRef(false);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<Stage>('namaste-1');
  const [status, setStatus] = useState('Camera and microphone are off. Nothing is being detected.');
  const [error, setError] = useState('');

  const stop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    handsRef.current?.close(); handsRef.current = null;
    faceRef.current?.close(); faceRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    void audioContextRef.current?.close(); audioContextRef.current = null; analyserRef.current = null;
    setRunning(false);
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
        const face = faceRef.current.detectForVideo(videoRef.current, now);
        const currentStage = stageRef.current;
        let condition = false;
        if (currentStage === 'namaste-1' || currentStage === 'namaste-2') condition = classifyFirewallPose(hands.landmarks) === 'namaste';
        else if (currentStage === 'two-fingers') condition = classifyFirewallPose(hands.landmarks) === 'two-fingers';
        else {
          const pucker = face.faceBlendshapes?.[0]?.categories.find(item => item.categoryName === 'mouthPucker')?.score || 0;
          analyser.getByteTimeDomainData(sample);
          let sum = 0; for (const point of sample) { const centered = (point - 128) / 128; sum += centered * centered; }
          const rms = Math.sqrt(sum / sample.length);
          condition = pucker > 0.35 && rms > 0.035;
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

  return <>
    <main className="mx-auto max-w-4xl space-y-5" aria-labelledby="jutsu-heading">
      <header className="rounded-2xl border border-orange-300/15 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-5 sm:p-7">
        <div className="flex items-center gap-3"><Flame className="h-8 w-8 text-orange-300" aria-hidden="true"/><div><h1 id="jutsu-heading" className="text-xl font-bold text-white">Firewall Jutsu</h1><p className="text-sm text-slate-400">An optional, on-device gesture ritual with a fire-screen effect</p></div></div>
        <p className="mt-4 text-sm leading-6 text-slate-300">Hold Namaste → show the two-index-finger pose → Namaste again → purse your lips and blow. Each hand pose must be held briefly; the final step uses the camera and microphone locally. No frames or audio are recorded or uploaded.</p>
        <p className="mt-2 text-xs text-amber-200">The 1234 code only dismisses the playful screen effect. It is not a security feature and does not protect vault data. Use the real vault lock for that.</p>
      </header>
      <div className="grid gap-5 md:grid-cols-[1.2fr_0.8fr]">
        <div className="space-y-3 rounded-2xl border border-slate-700 bg-slate-950 p-4">
          <video ref={videoRef} muted playsInline className="aspect-video w-full rounded-xl bg-black object-contain" aria-label="Local camera preview for gesture recognition"/>
          <p role="status" aria-live="polite" className="text-sm text-slate-300">{status}</p>
          {!running ? <button onClick={() => void start()} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200"><Hand size={17}/>Start local tracking</button> : <button onClick={stop} className="rounded-xl border border-slate-600 px-4 py-2.5 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200">Stop camera and microphone</button>}
        </div>
        <ol className="space-y-2 rounded-2xl border border-slate-700 bg-slate-950 p-4 text-sm">
          {(['namaste-1', 'two-fingers', 'namaste-2', 'blow'] as Stage[]).map((item, index) => <li key={item} aria-current={stage === item ? 'step' : undefined} className={`flex gap-3 rounded-xl p-3 ${stage === item ? 'bg-orange-400/10 text-orange-100 ring-1 ring-orange-300/30' : 'text-slate-400'}`}><span className="font-mono">0{index + 1}</span><span>{item === 'namaste-1' ? 'Namaste pose' : item === 'two-fingers' ? 'Two index fingers together' : item === 'namaste-2' ? 'Namaste again' : 'Pursed-lip blow'}</span></li>)}
          <li className="mt-3 flex items-center gap-2 border-t border-slate-800 pt-4 text-xs text-slate-400"><Wind size={15} aria-hidden="true"/>Breath detection is approximate and depends on mic placement and ambient noise.</li>
        </ol>
      </div>
      {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{error}</p>}
    </main>
  </>;
};
