import React, { useEffect, useRef, useState } from 'react';
import { Camera, CircleStop, LoaderCircle, ShieldCheck } from 'lucide-react';
import { ModelClient, type LoadedModel } from '../../ai/asl/ml/model-client';
import { TrackerClient } from '../../ai/asl/ml/tracker-client';
import { Recognizer, type RecognitionResult } from '../../ai/asl/ml/recognizer';

/** Locally recognizes isolated ASL vocabulary. Camera frames never leave this tab. */
export const LiveASLQuery: React.FC<{ onQueryChange: (query: string) => void }> = ({ onQueryChange }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackerRef = useRef<TrackerClient | null>(null);
  const modelRef = useRef<LoadedModel | null>(null);
  const recognizerRef = useRef<Recognizer | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Camera is off. Start live recognition when ready.');
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [strictGate, setStrictGate] = useState(true);
  const strictGateRef = useRef(true);
  const [error, setError] = useState('');

  useEffect(() => { onQueryChange(query); }, [query, onQueryChange]);

  function release() {
    trackerRef.current?.dispose(); trackerRef.current = null;
    modelRef.current?.client.dispose(); modelRef.current = null;
    recognizerRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      trackerRef.current?.dispose(); trackerRef.current = null;
      modelRef.current?.client.dispose(); modelRef.current = null;
      streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      setActive(false);
      setStatus('Camera stopped because the page was hidden. Start again when ready.');
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => {
      document.removeEventListener('visibilitychange', pauseWhenHidden);
      trackerRef.current?.dispose();
      modelRef.current?.client.dispose();
      streamRef.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  async function start() {
    setBusy(true); setError(''); setStatus('Loading the on-device ASL model…');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !('Worker' in window)) throw new Error('Live recognition needs a recent browser on HTTPS or localhost.');
      const model = await ModelClient.load();
      modelRef.current = model;
      setStatus('Model ready. Requesting camera permission…');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) throw new Error('Camera preview is unavailable.');
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setStatus('Starting local hand and body tracking…');
      const tracker = await TrackerClient.create(model.meta.featureSet);
      trackerRef.current = tracker;
      const recognizer = new Recognizer(model.meta, model.labels, input => model.client.infer(input), event => {
        if (event.type === 'result') {
          setResult(event.result);
          if (event.result.decision.kind === 'sign') {
            const [best, runnerUp] = event.result.decision.top;
            const margin = (best?.probability ?? 0) - (runnerUp?.probability ?? 0);
            if (strictGateRef.current && ((best?.probability ?? 0) < 0.8 || margin < 0.2)) {
              setStatus('Strict mode held this low-margin guess out of your query. Repeat it clearly or turn strict mode off.');
            } else {
              const label = model.labels[best?.index ?? -1];
              if (label) setQuery(previous => `${previous}${previous && !previous.endsWith(' ') ? ' ' : ''}${label.label}`);
              setStatus('Sign recognized locally. Review or edit the text before sharing.');
            }
          } else setStatus('Not sure. Hold the sign clearly in view and try again.');
        } else if (event.type === 'status') {
          setStatus(event.status === 'ok' ? 'Tracking hands and body locally. Sign naturally, one word at a time.' : event.status === 'partial' ? 'Move hands and upper body into view.' : event.status === 'crowded' ? 'Keep one signer in the camera frame.' : 'Waiting for a clear sign.');
        } else if (event.type === 'error') setError(`Local recognition stopped: ${event.message}`);
      });
      recognizerRef.current = recognizer;
      tracker.start(videoRef.current, frame => recognizer.push(frame));
      setActive(true); setStatus('Tracking hands and body locally. Sign naturally, one word at a time.');
    } catch (e) {
      release();
      setError(e instanceof Error ? e.message : 'Could not start local ASL recognition.');
      setStatus('Recognition is off.');
    } finally { setBusy(false); }
  }

  return <section aria-labelledby="live-asl-title" className="space-y-4 rounded-2xl border border-vault-electric/25 bg-gradient-to-br from-midnight-900 to-midnight-850 p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 id="live-asl-title" className="text-lg font-semibold text-white">Live ASL query</h2><p className="mt-1 text-sm text-slate-400">Signs are recognized on this device and build editable text as you go.</p></div><span className="rounded-full border border-emerald-300/25 bg-emerald-300/5 px-3 py-1.5 text-xs text-emerald-100">250 isolated ASL signs · on-device</span></div>
    <label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={strictGate} onChange={event => { strictGateRef.current = event.target.checked; setStrictGate(event.target.checked); }} className="mt-0.5 accent-cyan-300"/><span>Strict query gate · require a strong top guess and clear margin. This can reduce false text but may reject valid signs; it does not guarantee a particular accuracy.</span></label>
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-2"><video ref={videoRef} playsInline muted className="aspect-video w-full rounded-xl bg-black object-contain" aria-label="Camera preview used for local sign recognition"/><p role="status" aria-live="polite" className="min-h-5 text-xs text-slate-300">{status}</p><div className="flex gap-2">{active ? <button onClick={() => { release(); setStatus('Camera is off.'); }} className="inline-flex items-center gap-2 rounded-lg border border-rose-300/40 px-3 py-2 text-sm text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><CircleStop size={16}/>Stop local recognition</button> : <button disabled={busy} onClick={() => void start()} className="inline-flex items-center gap-2 rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <Camera size={16}/>} {busy ? 'Starting…' : 'Start live recognition'}</button>}</div></div>
      <div className="space-y-3"><label htmlFor="live-asl-query" className="block text-sm font-medium text-slate-200">Your query · editable</label><textarea id="live-asl-query" value={query} onChange={e => setQuery(e.target.value)} rows={5} maxLength={2000} placeholder="Recognized signs appear here. You can correct or complete the sentence." className="w-full rounded-xl border border-midnight-700 bg-midnight-950 p-3 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric"/><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-slate-400">{query.length}/2000 characters · no automatic upload</p><button onClick={() => { setQuery(''); setResult(null); }} disabled={!query} className="rounded-md border border-midnight-700 px-2.5 py-1.5 text-xs text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Clear query</button></div>
        {result && <div className="rounded-lg border border-midnight-700 bg-midnight-950/60 p-3"><p className="text-xs font-medium text-slate-200">{result.decision.kind === 'sign' ? 'Recognized sign' : 'Not sure — suggestions only'}</p><ul className="mt-2 space-y-1">{result.decision.top.map(guess => { const label = modelRef.current?.labels[guess.index]; return label ? <li key={guess.index} className="flex justify-between gap-3 text-xs text-slate-300"><span>{label.label}</span><span>{Math.round(guess.probability * 100)}%</span></li> : null; })}</ul></div>}
      </div>
    </div>
    <p className="flex items-start gap-2 rounded-lg border border-cyan-200/15 bg-cyan-200/5 p-3 text-xs leading-5 text-slate-300"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-cyan-200" aria-hidden="true"/>Camera frames and recognition stay on-device. This model classifies isolated ASL signs; it does not translate full ASL grammar, fingerspelling, ISL, or BSL and can be wrong. Review the query with the signer. Gemini is only used after you prepare and approve a separate capsule below.</p>
    <details className="text-xs text-slate-400"><summary className="w-fit cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Model source and evaluation</summary><p className="mt-2 max-w-3xl leading-5">Adapted from <a className="text-cyan-200 underline" href="https://github.com/shashank11yadav/GestureSign" target="_blank" rel="noreferrer">GestureSign</a>, trained on the <a className="text-cyan-200 underline" href="https://www.kaggle.com/competitions/asl-signs/data" target="_blank" rel="noreferrer">ASL Signs dataset</a>. Upstream reports 72.1% top-1 and 85.3% top-3 on its held-out signer split; these are research-set results and are not a guarantee for this user or setting.</p></details>
    {error && <p role="alert" className="rounded-lg border border-rose-300/25 bg-rose-300/5 p-3 text-sm text-rose-100">{error}</p>}
  </section>;
};
