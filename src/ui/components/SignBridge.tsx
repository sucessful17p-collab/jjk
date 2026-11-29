import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Globe2, MessageSquareText, ShieldCheck, Square, Video } from 'lucide-react';
import { CapsuleGuard } from '../../capsule/capsuleGuard';
import { CapsuleBuilder } from '../../capsule/capsuleBuilder';
import { sha256 } from '../../crypto/hashing';
import { isCloudConfigured } from '../../config/firebase';
import { interpretSignClip, searchFromApprovedText, type SignInterpretation, type WebAnswer } from '../../ai/signBridge';
import type { ContextCapsule } from '../../types';
import { LiveASLQuery } from './LiveASLQuery';
import { AnswerAudioControls } from './AnswerAudioControls';

const LANGUAGES = ['American Sign Language (ASL)', 'Indian Sign Language (ISL)', 'British Sign Language (BSL)', 'Other / unsure'];
const MAX_CLIP_BYTES = 12 * 1024 * 1024;

export const SignBridge: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const clipUrlRef = useRef('');
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
  const [clipUrl, setClipUrl] = useState('');
  const [capsule, setCapsule] = useState<ContextCapsule | null>(null);
  const [interpretation, setInterpretation] = useState<SignInterpretation | null>(null);
  const [transcript, setTranscript] = useState('');
  const [questionCapsule, setQuestionCapsule] = useState<ContextCapsule | null>(null);
  const [searchAnswer, setSearchAnswer] = useState<WebAnswer | null>(null);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Camera is off. No video is recorded until you press Start camera.');

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (clipUrlRef.current) URL.revokeObjectURL(clipUrlRef.current);
  }, []);

  async function startCamera() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Camera recording is not supported in this browser. Use a recent browser over HTTPS.');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 20 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setStatus('Camera on. Record a short, well-lit sign; audio is not requested.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Camera could not start.'); }
  }

  function stopCamera() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setRecording(false);
    setStatus('Camera is off.');
  }

  function startRecording() {
    setError('');
    if (!streamRef.current) { setError('Start the camera first.'); return; }
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { setError('This browser cannot record a supported WebM clip.'); return; }
    chunksRef.current = [];
    try {
      const recorder = new MediaRecorder(streamRef.current, { mimeType, videoBitsPerSecond: 700_000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const next = new Blob(chunksRef.current, { type: mimeType });
        if (next.size > MAX_CLIP_BYTES) { setError('Clip exceeded 15 MB and was discarded. Record a shorter clip.'); return; }
        if (!next.size) { setError('No video was captured. Try again.'); return; }
        setClip(next);
        if (clipUrlRef.current) URL.revokeObjectURL(clipUrlRef.current);
        clipUrlRef.current = URL.createObjectURL(next);
        setClipUrl(clipUrlRef.current);
        setCapsule(null); setInterpretation(null); setTranscript(''); setQuestionCapsule(null); setSearchAnswer(null);
        setCloudConsent(false);
        setStatus('Clip captured locally. Review it before approving any cloud processing.');
      };
      recorder.start(250);
      setRecording(true);
      timerRef.current = window.setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); setRecording(false); }, 10_000);
      setStatus('Recording locally for up to 10 seconds. Press Stop recording when ready.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Recording could not start.'); }
  }

  async function prepareClipCapsule() {
    if (!clip) return;
    setBusy(true); setError('');
    try {
      const digest = await sha256(new Uint8Array(await clip.arrayBuffer()));
      const purpose = `Interpret ${language} sign-language clip; ephemeral video SHA-256 ${digest}`;
      const payloadDigest = await CapsuleBuilder.computePayloadDigest(purpose, [], [], digest);
      setCapsule({ id: `sign_${Date.now()}`, purpose, selectedMemoryIds: [], selectedExcerpts: [], excludedMemoryIds: [], payloadDigest, attachmentDigest: digest, status: 'awaiting_approval' });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not prepare the approval capsule.'); }
    finally { setBusy(false); }
  }

  async function approveAndInterpret() {
    if (!clip || !capsule || busy || !cloudConsent) return;
    setBusy(true); setError('');
    try {
      const approved = await CapsuleGuard.approveCapsule(capsule, capsule.selectedExcerpts, capsule.selectedMemoryIds);
      const interpretationResult = await interpretSignClip(clip, language, approved);
      setCapsule({ ...approved, status: 'sent' });
      setInterpretation(interpretationResult);
      setTranscript(interpretationResult.transcript);
      setQuestion(interpretationResult.transcript);
    } catch (e) { setError(e instanceof Error ? e.message : 'Interpretation did not complete.'); }
    finally { setBusy(false); }
  }

  async function prepareQuestionCapsule() {
    const trimmed = question.trim();
    if (!trimmed) return;
    setBusy(true); setError('');
    try {
      const purpose = 'User-approved web search question derived from a reviewed sign interpretation';
      const payloadDigest = await CapsuleBuilder.computePayloadDigest(purpose, [trimmed], []);
      setQuestionCapsule({ id: `search_${Date.now()}`, purpose, selectedMemoryIds: [], selectedExcerpts: [trimmed], excludedMemoryIds: [], payloadDigest, status: 'awaiting_approval' });
      setSearchAnswer(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not prepare the search approval.'); }
    finally { setBusy(false); }
  }

  async function approveAndSearch() {
    if (!questionCapsule || busy) return;
    setBusy(true); setError('');
    try {
      const approved = await CapsuleGuard.approveCapsule(questionCapsule, questionCapsule.selectedExcerpts, []);
      const answer = await searchFromApprovedText(question, approved);
      setQuestionCapsule({ ...approved, status: 'sent' }); setSearchAnswer(answer);
    } catch (e) { setError(e instanceof Error ? e.message : 'Search did not complete.'); }
    finally { setBusy(false); }
  }

  const cloudUnavailable = !isCloudConfigured() || !navigator.onLine || !import.meta.env.VITE_RECAPTCHA_SITE_KEY;
  const updateLiveQuery = useCallback((value: string) => {
    setQuestion(value);
    setQuestionCapsule(null);
    setSearchAnswer(null);
  }, []);
  return <section className="mx-auto max-w-4xl space-y-5" aria-labelledby="sign-bridge-title">
    <header className="rounded-2xl border border-vault-electric/20 bg-gradient-to-br from-midnight-900 to-midnight-850 p-5 sm:p-7">
      <div className="flex items-center gap-3"><div className="rounded-xl bg-vault-electric/15 p-3 text-vault-electricLight"><MessageSquareText aria-hidden="true"/></div><div><h1 id="sign-bridge-title" className="text-xl font-bold text-white">Sign Bridge</h1><p className="text-sm text-slate-400">On-device ASL words and user-approved AI search</p></div></div>
      <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">Sign words to build an editable query on-device, or record a short clip for experimental interpretation. Review the text and explicitly approve a separate capsule before Gemini search. Gemini’s text answer can be read aloud with your device’s voice; generating a signed video response is not supported. Sign Bridge is not a certified sign-language translator and can miss grammar, context, regional signs, and motion.</p>
      <p className="mt-3 flex items-center gap-2 text-xs text-emerald-200"><ShieldCheck size={15} aria-hidden="true"/>The live recognizer processes camera frames locally and requests no audio. Clip recording and cloud processing require separate actions and consent.</p>
    </header>

    <LiveASLQuery onQueryChange={updateLiveQuery}/>
    {!interpretation && <div className="space-y-3 rounded-2xl border border-midnight-700 bg-midnight-900 p-4 sm:p-5">
      <div><h2 className="font-semibold text-white">Review and ask Gemini</h2><p className="mt-1 text-xs text-slate-400">The recognized text is editable. Nothing is sent until you review and approve this exact search capsule.</p></div>
      <textarea aria-label="Review and edit the sign query before sending to Gemini" rows={3} maxLength={2000} value={question} onChange={e => { setQuestion(e.target.value); setQuestionCapsule(null); setSearchAnswer(null); }} className="w-full rounded-xl border border-midnight-700 bg-midnight-850 p-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric" placeholder="Your signed query will appear here."/>
      {!questionCapsule ? <button disabled={busy || cloudUnavailable || !question.trim()} onClick={() => void prepareQuestionCapsule()} className="inline-flex items-center gap-2 rounded-lg border border-vault-electric/40 px-3 py-2 text-sm text-vault-electricLight disabled:opacity-50"><Globe2 size={16}/>Review search capsule</button> : <div className="space-y-2 rounded-lg border border-vault-electric/20 p-3"><p className="text-xs text-slate-300">Exact outgoing text: “{questionCapsule.selectedExcerpts[0]}”</p><p className="break-all font-mono text-[10px] text-slate-500">SHA-256 · {questionCapsule.payloadDigest}</p><button disabled={busy || cloudUnavailable || questionCapsule.status !== 'awaiting_approval'} onClick={() => void approveAndSearch()} className="rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Searching…' : 'Approve capsule and ask Gemini'}</button></div>}
      {searchAnswer && <div className="space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3"><p className="text-xs text-vault-electricLight">{searchAnswer.source} · {searchAnswer.durationMs} ms · Firebase AI Logic + Google Search grounding</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{searchAnswer.text}</p><AnswerAudioControls text={searchAnswer.text}/>{searchAnswer.sources.length ? <ul className="list-inside list-disc space-y-1 text-xs">{searchAnswer.sources.map(source => <li key={source.uri}><a className="text-cyan-200 underline" href={source.uri} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul> : <p className="text-xs text-amber-100">No grounded source links were returned for this answer.</p>}</div>}
      {cloudUnavailable && <p role="status" className="text-xs text-amber-200">Gemini search is disabled until the app is online with Firebase web configuration and an App Check site key. Firebase must also accept this site's registered App Check attestation.</p>}
    </div>}

    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-3 rounded-2xl border border-midnight-700 bg-midnight-900 p-4">
        <label className="block text-sm font-medium text-slate-200" htmlFor="sign-language">Sign language</label>
        <select id="sign-language" value={language} onChange={e => setLanguage(e.target.value)} className="w-full rounded-xl border border-midnight-700 bg-midnight-850 px-3 py-2.5 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">{LANGUAGES.map(item => <option key={item}>{item}</option>)}</select>
        <video ref={videoRef} className="aspect-video w-full rounded-xl bg-black object-contain" playsInline muted aria-label="Local camera preview and captured sign clip" />
        <p className="text-xs text-slate-400" role="status" aria-live="polite">{status}</p>
        <div className="flex flex-wrap gap-2">
          {!streamRef.current ? <button onClick={() => void startCamera()} className="inline-flex items-center gap-2 rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Camera size={16}/>Start camera</button> : <>
            {!recording ? <button onClick={startRecording} className="inline-flex items-center gap-2 rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Video size={16}/>Record up to 10s</button> : <button onClick={() => { if (timerRef.current !== null) window.clearTimeout(timerRef.current); recorderRef.current?.stop(); setRecording(false); }} className="inline-flex items-center gap-2 rounded-lg border border-rose-400/50 px-3 py-2 text-sm text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"><Square size={14}/>Stop recording</button>}
            <button onClick={stopCamera} className="rounded-lg border border-midnight-700 px-3 py-2 text-sm text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Turn camera off</button>
          </>}
        </div>
        {clip && <div className="space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3"><video src={clipUrl} controls playsInline className="aspect-video w-full rounded-lg bg-black" aria-label="Review captured clip before cloud approval"/><p className="text-xs text-slate-300">Local clip · {(clip.size / 1024).toFixed(0)} KB · expires when you leave this page or replace the clip.</p>
          {!capsule ? <button disabled={busy || cloudUnavailable} onClick={() => void prepareClipCapsule()} className="rounded-lg border border-vault-electric/40 px-3 py-2 text-sm text-vault-electricLight disabled:opacity-50">Prepare digest-locked approval</button> : <p className="text-xs text-slate-300">Approval capsule locks SHA-256 <code className="break-all">{capsule.attachmentDigest}</code>. The clip will be sent to Firebase AI Logic only after approval.</p>}
          {capsule && <label className="flex items-start gap-2 text-xs leading-5 text-slate-300"><input type="checkbox" checked={cloudConsent} onChange={e => setCloudConsent(e.target.checked)} className="mt-1 accent-cyan-400"/><span>I have the signer’s consent and confirm this clip does not contain credentials, health details, or private journal content. I understand the reviewed clip will be sent to Firebase AI Logic for interpretation.</span></label>}
          {capsule && <button disabled={busy || !cloudConsent || capsule.status !== 'awaiting_approval' || cloudUnavailable} onClick={() => void approveAndInterpret()} className="rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Interpreting…' : 'Approve this clip and interpret'}</button>}
        </div>}
        {cloudUnavailable && <p className="text-xs text-amber-200">Cloud interpretation needs an online connection, real Firebase project configuration, and registered App Check attestation.</p>}
      </div>

      <div className="space-y-4 rounded-2xl border border-midnight-700 bg-midnight-900 p-4">
        <div><h2 className="font-semibold text-white">Review the interpretation</h2><p className="mt-1 text-xs text-slate-400">Check names, places, negation, and intent with the signer before acting.</p></div>
        {interpretation ? <><p className="text-xs text-vault-electricLight">{interpretation.source} · {interpretation.durationMs} ms · model confidence {interpretation.confidence}</p><p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-xs text-amber-100">{interpretation.uncertainty}</p><label htmlFor="sign-transcript" className="block text-sm text-slate-300">Editable interpretation</label><textarea id="sign-transcript" rows={4} value={transcript} onChange={e => { setTranscript(e.target.value); setQuestion(e.target.value); setQuestionCapsule(null); setSearchAnswer(null); }} className="w-full rounded-xl border border-midnight-700 bg-midnight-850 p-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric"/><div className="border-t border-midnight-700 pt-4"><h3 className="font-medium text-white">Search with AI</h3><p className="mt-1 text-xs text-slate-400">Review or rewrite the question. Search is a separate cloud request and consent.</p><textarea aria-label="Review and edit question before web search" rows={3} value={question} onChange={e => { setQuestion(e.target.value); setQuestionCapsule(null); setSearchAnswer(null); }} className="mt-3 w-full rounded-xl border border-midnight-700 bg-midnight-850 p-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric"/>
          {!questionCapsule ? <button disabled={busy || cloudUnavailable || !question.trim()} onClick={() => void prepareQuestionCapsule()} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-vault-electric/40 px-3 py-2 text-sm text-vault-electricLight disabled:opacity-50"><Globe2 size={16}/>Review search capsule</button> : <div className="mt-2 space-y-2 rounded-lg border border-vault-electric/20 p-3"><p className="text-xs text-slate-300">Exact outgoing search question: “{questionCapsule.selectedExcerpts[0]}”</p><button disabled={busy || cloudUnavailable || questionCapsule.status !== 'awaiting_approval'} onClick={() => void approveAndSearch()} className="rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Searching…' : 'Approve question and search'}</button></div>}</div>
        </> : <p className="rounded-lg border border-dashed border-midnight-700 p-4 text-sm text-slate-400">The transcript appears here after you review and approve a clip. Until then, nothing leaves your device.</p>}
        {searchAnswer && <div className="space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3"><p className="text-xs text-vault-electricLight">{searchAnswer.source} · {searchAnswer.durationMs} ms · Firebase AI Logic + Google Search grounding</p><p className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{searchAnswer.text}</p><AnswerAudioControls text={searchAnswer.text}/>{searchAnswer.sources.length > 0 ? <ul className="list-inside list-disc space-y-1 text-xs">{searchAnswer.sources.map(source => <li key={source.uri}><a className="text-cyan-200 underline" href={source.uri} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul> : <p className="text-xs text-amber-100">No grounded source links were returned for this answer.</p>}{searchAnswer.searchSuggestionsHtml && <iframe title="Google Search grounding suggestions" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" srcDoc={searchAnswer.searchSuggestionsHtml} className="h-24 w-full rounded-lg border border-midnight-700 bg-white"/>}</div>}
      </div>
    </div>
    {error && <div role="alert" className="rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-100">{error}</div>}
  </section>;
};
