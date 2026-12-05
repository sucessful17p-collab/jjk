import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HandsFreeController, type HandsFreeControllerHandle } from '../ui/components/HandsFreeController';
import '../ui/index.css';

interface Tab { id?: number; }
interface LetterPoint { x: number; y: number; }
type LearnedLetterTemplates = Record<string, LetterPoint[][]>;
type CircleCapture = { word: string; excerpt: string; title: string; url: string; scrollY: number };
interface ChromeApi {
  tabs: {
    query(options: { active: true; lastFocusedWindow: true }): Promise<Tab[]>;
    create(options: { url: string; active?: boolean }): Promise<Tab>;
    sendMessage(tabId: number, message: Record<string, unknown>): Promise<unknown>;
    onActivated: { addListener(listener: (info: { tabId: number }) => void): void; removeListener(listener: (info: { tabId: number }) => void): void };
  };
  scripting: {
    executeScript(options: { target: { tabId: number }; files: string[] }): Promise<unknown>;
    insertCSS(options: { target: { tabId: number }; files: string[] }): Promise<unknown>;
  };
  runtime: {
    getURL(path: string): string;
    onMessage: { addListener(listener: (message: unknown, sender: { tab?: { id?: number } }) => void): void; removeListener(listener: (message: unknown, sender: { tab?: { id?: number } }) => void): void };
  };
  storage?: { local?: { get(keys: string[]): Promise<Record<string, unknown>>; set(items: Record<string, unknown>): Promise<void> } };
}
const chromeApi = (globalThis as typeof globalThis & { chrome?: ChromeApi }).chrome;
const PAGE_LAYER_PROTOCOL_VERSION = '2.4.0';

const SidePanel: React.FC = () => {
  const controller = useRef<HandsFreeControllerHandle>(null);
  const targetTab = useRef<number | null>(null);
  const [mode, setMode] = useState<'face' | 'hand'>('hand');
  const [selectionEnabled, setSelectionEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [active, setActive] = useState(false);
  const [focusCoachEnabled, setFocusCoachEnabled] = useState(false);
  const [spokenReminderEnabled, setSpokenReminderEnabled] = useState(false);
  const [handsAwayBeepEnabled, setHandsAwayBeepEnabled] = useState(false);
  const [focusCoachAlert, setFocusCoachAlert] = useState('');
  const [drawMode, setDrawMode] = useState(false);
  const [drawTool, setDrawTool] = useState<'freehand' | 'line' | 'rectangle' | 'ellipse' | 'arrow'>('freehand');
  const [drawColor, setDrawColor] = useState('#41e5dc');
  const [drawWidth, setDrawWidth] = useState(4);
  const [smartInk, setSmartInk] = useState(false);
  const [letterRecognition, setLetterRecognition] = useState(false);
  const [trainedLetters, setTrainedLetters] = useState<LearnedLetterTemplates>({});
  const [trainingLetter, setTrainingLetter] = useState<string | null>(null);
  const [calibrationLetter, setCalibrationLetter] = useState('A');
  const [pinchPressRatio, setPinchPressRatio] = useState(0.23);
  const [circleSearchEnabled, setCircleSearchEnabled] = useState(false);
  const [circleAction, setCircleAction] = useState<'save' | 'search'>('save');
  const [searchWord, setSearchWord] = useState('');
  const [pendingCircleCapture, setPendingCircleCapture] = useState<CircleCapture | null>(null);
  const [status, setStatus] = useState('Connect this tab, then start the camera. Video is processed locally.');
  const [openingCameraHelper, setOpeningCameraHelper] = useState(false);
  const autoConnectAttempted = useRef(false);
  const drawingPinchRef = useRef(false);
  const trainingLetterRef = useRef<string | null>(null);
  const trainedLettersRef = useRef<LearnedLetterTemplates>({});
  const beepAudioContext = useRef<AudioContext | null>(null);
  const pendingCircleRef = useRef<CircleCapture | null>(null);

  useEffect(() => () => {
    if (beepAudioContext.current) void beepAudioContext.current.close();
    beepAudioContext.current = null;
  }, []);

  useEffect(() => {
    if (!chromeApi) return;
    const localStorage = chromeApi.storage?.local;
    if (!localStorage) {
      setStatus('Letter samples need the latest extension permission. Reload MindVault from the extension-build folder to save them; pointer controls remain available.');
      return;
    }
    void localStorage.get(['mindvault-handwriting-templates-v1']).then(saved => {
      const raw = saved['mindvault-handwriting-templates-v1'];
      if (!raw || typeof raw !== 'object') return;
      const valid: LearnedLetterTemplates = {};
      for (const [letter, samples] of Object.entries(raw)) {
        if (!/^[A-Z]$/.test(letter) || !Array.isArray(samples)) continue;
        const accepted = samples.filter((sample): sample is LetterPoint[] => Array.isArray(sample)
          && sample.length >= 16 && sample.length <= 64
          && sample.every(point => !!point && typeof point === 'object'
            && Number.isFinite((point as LetterPoint).x) && Number.isFinite((point as LetterPoint).y)
            && (point as LetterPoint).x >= 0 && (point as LetterPoint).x <= 1
            && (point as LetterPoint).y >= 0 && (point as LetterPoint).y <= 1)).slice(0, 3);
        if (accepted.length) valid[letter] = accepted;
      }
      trainedLettersRef.current = valid;
      setTrainedLetters(valid);
    }).catch(() => setStatus('Saved letter samples could not be loaded from this extension profile.'));
  }, []);

  useEffect(() => {
    if (!chromeApi) return;
    const receiveLetterSample = (message: unknown, sender: { tab?: { id?: number } }) => {
      if (!message || typeof message !== 'object' || !('type' in message)) return;
      if (message.type === 'MV_LETTER_TRAINING_REJECTED' && targetTab.current === sender.tab?.id) {
        trainingLetterRef.current = null;
        setTrainingLetter(null);
        setStatus('Sample was too short to learn. Arm it again and draw the letter slowly in one continuous pinch stroke.');
        return;
      }
      if (message.type !== 'MV_LETTER_TRAINING_SAMPLE' || !('letter' in message) || typeof message.letter !== 'string' || !/^[A-Z]$/.test(message.letter)
        || !('points' in message) || !Array.isArray(message.points)
        || targetTab.current !== sender.tab?.id) return;
      const points = message.points.filter((point): point is LetterPoint => !!point && typeof point === 'object'
        && 'x' in point && 'y' in point && Number.isFinite(point.x) && Number.isFinite(point.y)
        && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1);
      if (points.length < 16 || points.length > 64 || trainingLetterRef.current !== message.letter) return;
      const next = { ...trainedLettersRef.current, [message.letter]: [...(trainedLettersRef.current[message.letter] || []), points].slice(-3) };
      trainedLettersRef.current = next;
      trainingLetterRef.current = null;
      setTrainingLetter(null);
      setTrainedLetters(next);
      setStatus(`Saved a local handwriting sample for ${message.letter}. Draw a few more samples for better matching.`);
      const localStorage = chromeApi.storage?.local;
      if (localStorage) void localStorage.set({ 'mindvault-handwriting-templates-v1': next }).catch(() => setStatus('Sample was used for this session, but could not be saved to extension storage.'));
      else setStatus(`Sample for ${message.letter} is active for this session, but this extension install cannot save it. Reload the latest extension to enable local saving.`);
    };
    chromeApi.runtime.onMessage.addListener(receiveLetterSample);
    return () => chromeApi.runtime.onMessage.removeListener(receiveLetterSample);
  }, []);

  const speakFocusReminder = useCallback(() => {
    if (!spokenReminderEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setFocusCoachAlert('Speech is unavailable in this browser. Your visual focus reminder is still active.');
      return;
    }
    try {
      const reminder = new SpeechSynthesisUtterance('Wake up, fool!');
      reminder.volume = 1;
      reminder.rate = 1;
      reminder.pitch = 1;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(reminder);
    } catch {
      setFocusCoachAlert('The spoken reminder could not start. Check your device volume; the visual reminder is still active.');
    }
  }, [spokenReminderEnabled]);

  const notifyTabChange = useCallback(() => {
    setFocusCoachAlert('You switched tabs. Take a moment, then return when you’re ready.');
    speakFocusReminder();
  }, [speakFocusReminder]);

  const handleFocusAlert = useCallback((reason: 'eyes-closed' | 'unavailable' | 'resumed') => {
    if (reason === 'eyes-closed') {
      setFocusCoachAlert('Your eyes appear closed. Hand pointing is paused. Take a break, then reopen your eyes to resume.');
      speakFocusReminder();
      return;
    }
    setFocusCoachAlert(reason === 'resumed'
      ? 'Eyes reopened. Hand pointing has resumed.'
      : 'The local eye check could not start. Check your connection and model access; the pointer can still run.');
  }, [speakFocusReminder]);

  const send = useCallback(async (message: Record<string, unknown>): Promise<boolean> => {
    const tabId = targetTab.current;
    if (!tabId || !chromeApi) return false;
    try {
      await chromeApi.tabs.sendMessage(tabId, message);
      return true;
    } catch {
      setConnected(false);
      targetTab.current = null;
      setStatus('This page is no longer connected. Connect the active tab again.');
      return false;
    }
  }, []);

  const connectActiveTab = useCallback(async () => {
    if (!chromeApi) return;
    try {
      const [tab] = await chromeApi.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id) throw new Error('Could not identify the active Chrome tab.');
      await chromeApi.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content-overlay.css'] });
      await chromeApi.scripting.executeScript({ target: { tabId: tab.id }, files: ['content-overlay.js'] });
      targetTab.current = tab.id;
      const response = await chromeApi.tabs.sendMessage(tab.id, { type: 'MV_CONFIGURE', mode, selectionEnabled, drawEnabled: drawMode, drawTool, drawColor, drawWidth, smartInk, letterRecognition, learnedLetterTemplates: trainedLetters, circleSearchEnabled });
      if (!response || typeof response !== 'object' || !('ready' in response) || response.ready !== true || !('protocolVersion' in response) || response.protocolVersion !== PAGE_LAYER_PROTOCOL_VERSION) {
        targetTab.current = null;
        setConnected(false);
        setStatus('This tab has a stale MindVault page layer. Reload the webpage, then choose Connect to active tab again.');
        return;
      }
      setConnected(true);
      setStatus('Page layer is connected and ready. Choose a tool, then start the camera pointer.');
    } catch {
      setConnected(false);
      targetTab.current = null;
      setStatus('The page layer did not respond. Reload a regular website and reconnect; Chrome blocks extension layers on chrome://, the Web Store, and some PDFs.');
    }
  }, [mode, selectionEnabled, drawMode, drawTool, drawColor, drawWidth, smartInk, letterRecognition, trainedLetters, circleSearchEnabled]);

  useEffect(() => {
    if (autoConnectAttempted.current) return;
    autoConnectAttempted.current = true;
    void connectActiveTab();
  }, [connectActiveTab]);

  useEffect(() => {
    if (!chromeApi) return;
    const changed = (info: { tabId: number }) => {
      if (targetTab.current !== info.tabId) {
        if (targetTab.current) void chromeApi.tabs.sendMessage(targetTab.current, { type: 'MV_STOP' }).catch(() => {});
        targetTab.current = null;
        setConnected(false);
        setStatus('Tab changed. Connect the active tab to move the pointer there.');
        if (focusCoachEnabled && active) notifyTabChange();
      }
    };
    chromeApi.tabs.onActivated.addListener(changed);
    return () => chromeApi.tabs.onActivated.removeListener(changed);
  }, [active, focusCoachEnabled, notifyTabChange]);

  useEffect(() => {
    if (connected) send({ type: 'MV_CONFIGURE', mode, selectionEnabled, drawEnabled: drawMode, drawTool, drawColor, drawWidth, smartInk, letterRecognition, learnedLetterTemplates: trainedLetters, circleSearchEnabled });
  }, [connected, mode, selectionEnabled, drawMode, drawTool, drawColor, drawWidth, smartInk, letterRecognition, trainedLetters, circleSearchEnabled, send]);

  useEffect(() => () => {
    if (targetTab.current && chromeApi) void chromeApi.tabs.sendMessage(targetTab.current, { type: 'MV_STOP' }).catch(() => {});
  }, []);

  const movePointer = useCallback((point: { x: number; y: number } | null) => {
    send({ type: 'MV_POINTER', point, mode, selectionEnabled });
  }, [mode, selectionEnabled, send]);
  const scrollPage = useCallback((normalizedDelta: number) => {
    send({ type: 'MV_SCROLL', normalizedDelta });
  }, [send]);
  const selectAtPointer = useCallback(() => drawMode ? Promise.resolve(false) : send({ type: 'MV_SELECT' }), [drawMode, send]);
  const updateDrawState = useCallback((pinching: boolean) => {
    if (drawMode && drawingPinchRef.current !== pinching) {
      drawingPinchRef.current = pinching;
      void send({ type: 'MV_DRAW_STATE', active: pinching, tool: drawTool });
      setStatus(pinching
        ? (drawTool === 'freehand' ? 'Pen down. Move your index finger to write.' : `${drawTool[0]!.toUpperCase()}${drawTool.slice(1)} tool: move to size it, then release to place it.`)
        : 'Pen lifted. Pinch and move to continue.');
    }
  }, [drawMode, drawTool, send]);
  const armLetterSample = useCallback(async () => {
    if (!connected) return;
    if (!drawMode || drawTool !== 'freehand' || !smartInk || !letterRecognition) {
      setStatus('Turn on Freehand drawing, Smart Ink, and Correct letters A–Z before recording a sample.');
      return;
    }
    trainingLetterRef.current = calibrationLetter;
    const sent = await send({ type: 'MV_ARM_LETTER_SAMPLE', letter: calibrationLetter });
    if (sent) {
      setTrainingLetter(calibrationLetter);
      setStatus(`Ready to learn ${calibrationLetter}. Pinch, draw it in one continuous stroke, then release.`);
    } else {
      trainingLetterRef.current = null;
      setTrainingLetter(null);
    }
  }, [calibrationLetter, connected, drawMode, drawTool, letterRecognition, send, smartInk]);
  const clearLetterSamples = useCallback(async () => {
    const empty: LearnedLetterTemplates = {};
    trainedLettersRef.current = empty;
    setTrainedLetters(empty);
    trainingLetterRef.current = null;
    setTrainingLetter(null);
    const localStorage = chromeApi?.storage?.local;
    if (localStorage) await localStorage.set({ 'mindvault-handwriting-templates-v1': empty }).catch(() => setStatus('Could not clear saved letter samples.'));
    setStatus('Personal letter samples cleared from this extension profile.');
  }, []);
  const searchWordAtCircle = useCallback(async (point: { x: number; y: number }) => {
    const tabId = targetTab.current;
    if (!tabId || !chromeApi) return;
    try {
      const result = await chromeApi.tabs.sendMessage(tabId, { type: 'MV_SEARCH_WORD', point });
      const candidate = result && typeof result === 'object' && 'word' in result ? result as { word?: unknown; excerpt?: unknown; title?: unknown; url?: unknown; scrollY?: unknown } : null;
      if (candidate && typeof candidate.word === 'string' && candidate.word.trim()) {
        const word = candidate.word.trim().slice(0, 100);
        if (circleAction === 'save') {
          const capture: CircleCapture = {
            word,
            excerpt: typeof candidate.excerpt === 'string' && candidate.excerpt.trim() ? candidate.excerpt.trim().slice(0, 800) : word,
            title: typeof candidate.title === 'string' ? candidate.title.slice(0, 300) : 'Saved webpage',
            url: typeof candidate.url === 'string' ? candidate.url : '',
            scrollY: Number.isFinite(candidate.scrollY) ? Number(candidate.scrollY) : 0,
          };
          pendingCircleRef.current = capture;
          setPendingCircleCapture(capture);
          setStatus(`Circle staged “${word}”. Bring both hands together quickly like a clap to save it and set a reading checkpoint.`);
        } else {
          setSearchWord(word);
          setStatus(`Circle found “${word.slice(0, 48)}”. Review it, then choose Search.`);
        }
      } else setStatus('No word found inside that circle. Try tracing around one word on a regular webpage.');
    } catch {
      setStatus('Could not read text under that circle. Reconnect the active page and try again.');
    }
  }, [circleAction]);
  const confirmCircleCapture = useCallback(async () => {
    const capture = pendingCircleRef.current;
    if (!capture || !chromeApi?.storage?.local) return;
    try {
      const parsedUrl = new URL(capture.url);
      if (!['https:', 'http:'].includes(parsedUrl.protocol)) throw new Error('This page cannot be saved as a web source.');
      const local = chromeApi.storage.local;
      const sourceKey = 'mindvault-source-trail-v1';
      const checkpointKey = 'mindvault-reading-checkpoints-v1';
      const parkingKey = 'mindvault-distraction-parking-v1';
      const saved = await local.get([sourceKey, checkpointKey, parkingKey]);
      const sources = Array.isArray(saved[sourceKey]) ? saved[sourceKey] as Array<Record<string, unknown>> : [];
      const checkpoints = Array.isArray(saved[checkpointKey]) ? saved[checkpointKey] as Array<Record<string, unknown>> : [];
      const parkedThoughts = Array.isArray(saved[parkingKey]) ? saved[parkingKey] as Array<Record<string, unknown>> : [];
      const id = globalThis.crypto.randomUUID();
      const savedAt = Date.now();
      const reason = 'Saved from a circled passage and clap gesture.';
      await local.set({
        [sourceKey]: [...sources, { id, title: capture.title, url: parsedUrl.href, excerpt: capture.excerpt, reason, capturedAt: savedAt }].slice(-200),
        [checkpointKey]: [...checkpoints, { id, title: capture.title, url: parsedUrl.href, scrollY: Math.max(0, capture.scrollY), selection: capture.excerpt, note: `Circle + clap · ${capture.word}`, savedAt }].slice(-100),
        [parkingKey]: [...parkedThoughts, { id, text: capture.excerpt, sourceTitle: capture.title, sourceUrl: parsedUrl.href, savedAt, done: false }].slice(-100),
      });
      try {
        await navigator.clipboard.writeText(JSON.stringify({ kind: 'mindvault-web-capture', version: 1, sourceTitle: capture.title, sourceUrl: parsedUrl.href, excerpt: capture.excerpt, excerptTruncated: false, capturedAt: savedAt, reason, captureSignal: 'highlighted_selection' }));
      } catch { /* Local extension records remain saved if the clipboard is unavailable. */ }
      pendingCircleRef.current = null;
      setPendingCircleCapture(null);
      setStatus(`Saved “${capture.word}” to the parking lot, source trail, and reading checkpoints.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not save the circled passage.');
    }
  }, []);
  const searchCircledWord = useCallback(async () => {
    if (!chromeApi || !searchWord) return;
    try {
      await chromeApi.tabs.create({ url: `https://www.google.com/search?q=${encodeURIComponent(searchWord)}`, active: true });
      setStatus(`Opened a search for “${searchWord}”.`);
      setSearchWord('');
    } catch {
      setStatus('Could not open search. Check your connection and try again.');
    }
  }, [searchWord]);
  const beepForHandsAway = useCallback(() => {
    setFocusCoachAlert('No hand is visible for a while. This can be a focus change, but the camera cannot tell whether you are touching a phone.');
    try {
      const context = beepAudioContext.current;
      if (!context) return;
      const play = () => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = 880;
        gain.gain.value = 0.18;
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.16);
      };
      if (context.state === 'suspended') void context.resume().then(play).catch(() => {});
      else play();
    } catch { /* The visual reminder still appears when browser audio is blocked. */ }
  }, []);
  const triggerEffect = useCallback(async (effect: 'firewall' | 'infinity' | 'kamehameha' | 'bajrang-gun') => {
    const delivered = await send({ type: 'MV_EFFECT', effect });
    if (!delivered) {
      setStatus('Could not display the effect. Reconnect this regular website tab, then try again.');
      return;
    }
    setStatus(`${effect === 'bajrang-gun' ? 'Gum-Gum Bajrang Gun' : effect === 'kamehameha' ? 'Kamehameha' : effect === 'infinity' ? 'Infinity Domain' : 'Firewall Jutsu'} is playing over the page. Camera tracking remains on.`);
  }, [send]);
  const openGemini = useCallback(async () => {
    if (!chromeApi) return;
    try {
      await chromeApi.tabs.create({ url: 'https://gemini.google.com/app', active: true });
      setStatus('Gemini opened in a new tab. Camera tracking stays on; reconnect the active tab if you want its controls there.');
    } catch {
      setStatus('Could not open Gemini. Check your connection and try again.');
    }
  }, []);
  const cameraPromptDismissed = /camera access was denied|permission prompt was dismissed/i.test(status);
  const openCameraPermissionHelper = async () => {
    if (!chromeApi || openingCameraHelper) return;
    setOpeningCameraHelper(true);
    try {
      await chromeApi.tabs.create({ url: chromeApi.runtime.getURL('camera-permission.html'), active: true });
      setStatus('A one-time camera permission helper opened. Choose Allow there, then close it and reconnect this page.');
    } catch {
      setStatus('Could not open the camera permission helper. Check Chrome camera settings and extension permissions.');
    } finally { setOpeningCameraHelper(false); }
  };

  return <main className="min-h-screen space-y-4 bg-midnight-950 p-4 text-slate-100">
    <header><p className="text-[10px] font-semibold tracking-[.2em] text-cyan-200">MINDVAULT · CHROME ACCESS</p><h1 className="mt-1 text-xl font-bold">Hands-free page layer</h1><p className="mt-2 text-xs leading-5 text-slate-400">This side panel controls the connected webpage: move the pointer, pinch to select or draw, scroll with two fingers, or circle a word to prepare a confirmed Google search. Camera frames stay in this panel; the connected page receives only the local pointer and tool actions you make. Chrome’s own UI and other desktop apps are outside extension access.</p></header>
    <section className="space-y-3 rounded-xl border border-midnight-700 bg-midnight-900 p-3">
      <button type="button" onClick={() => void connectActiveTab()} className="w-full rounded-lg border border-cyan-300/40 bg-cyan-300/10 px-3 py-2 text-sm font-semibold text-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">{connected ? 'Reconnect active tab' : 'Connect to active tab'}</button>
      <fieldset className="grid grid-cols-2 gap-2" aria-label="Pointer tracking mode">
        <label className="rounded-lg border border-midnight-700 p-2 text-xs"><input type="radio" name="mode" checked={mode === 'hand'} disabled={active} onChange={() => setMode('hand')}/> <span className="ml-1">Hand pointer</span></label>
        <label className="rounded-lg border border-midnight-700 p-2 text-xs"><input type="radio" name="mode" checked={mode === 'face'} disabled={active} onChange={() => setMode('face')}/> <span className="ml-1">Face pointer</span></label>
      </fieldset>
      <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={selectionEnabled} onChange={event => setSelectionEnabled(event.target.checked)}/>Enable pinch / dwell selection</label>
      <button type="button" disabled={!connected || active} onClick={() => controller.current?.start()} className="w-full rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{active ? 'Camera pointer running' : 'Start camera pointer'}</button>
      <button type="button" onClick={() => void openGemini()} className="w-full rounded-lg border border-violet-300/40 bg-violet-300/10 px-3 py-2 text-sm font-semibold text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200">Open Gemini in a new tab</button>
      {active && <button type="button" onClick={() => controller.current?.stop()} className="w-full rounded-lg border border-rose-300/40 px-3 py-2 text-sm text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200">Stop camera and pointer</button>}
      {cameraPromptDismissed && <button type="button" onClick={() => void openCameraPermissionHelper()} disabled={openingCameraHelper} className="w-full rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm font-semibold text-amber-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">{openingCameraHelper ? 'Opening permission helper…' : 'Grant camera permission once'}</button>}
      <p role="status" aria-live="polite" className="min-h-9 text-xs text-slate-400">{status}</p>
    </section>
    {mode === 'hand' && <section className="space-y-2 rounded-xl border border-midnight-700 bg-midnight-900 p-3" aria-labelledby="focus-coach-title">
      <h2 id="focus-coach-title" className="text-sm font-semibold text-slate-100">Focus Coach · local only</h2>
      <label className="flex items-start gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={focusCoachEnabled} disabled={active} onChange={event => { setFocusCoachEnabled(event.target.checked); setFocusCoachAlert(''); }}/>
        <span>I consent to Focus Mode with hand pointing</span>
      </label>
      <label className="flex items-start gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={spokenReminderEnabled} disabled={active || !focusCoachEnabled} onChange={event => setSpokenReminderEnabled(event.target.checked)}/>
        <span>Speak “Wake up, fool!” for focus alerts</span>
      </label>
      <p className="pl-5 text-[11px] leading-4 text-slate-500">Optional local browser speech at maximum requested volume. Your device and browser volume control actual loudness. Turn this on only if audible reminders are okay around you.</p>
      <label className="flex items-start gap-2 text-xs text-slate-300">
        <input type="checkbox" checked={handsAwayBeepEnabled} disabled={active || !focusCoachEnabled} onChange={event => {
          const enabled = event.target.checked;
          setHandsAwayBeepEnabled(enabled);
          if (enabled && !beepAudioContext.current && typeof window.AudioContext !== 'undefined') {
            beepAudioContext.current = new window.AudioContext();
            void beepAudioContext.current.resume().catch(() => {});
          } else if (!enabled && beepAudioContext.current) {
            void beepAudioContext.current.close();
            beepAudioContext.current = null;
          }
        }}/>
        <span>Beep if no hand is visible for 8 seconds</span>
      </label>
      <p className="pl-5 text-[11px] leading-4 text-slate-500">Local focus cue only. It cannot detect phone contact; hands may be out of view for other reasons.</p>
      <p className="text-[11px] leading-4 text-slate-500">When enabled, local face landmarks pause hand-pointer actions after both eyes stay closed for about 0.7 seconds; pointing resumes after they reopen. A reminder appears after 1.5 seconds and when you switch tabs. Frames stay on this device. It cannot determine intent or detect a separate phone.</p>
      {focusCoachAlert && <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-300/30 bg-amber-300/10 p-2" role="status" aria-live="polite"><p className="text-xs leading-5 text-amber-100">{focusCoachAlert}</p><button type="button" onClick={() => setFocusCoachAlert('')} aria-label="Dismiss focus reminder" className="rounded px-1 text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">×</button></div>}
    </section>}
    {mode === 'hand' && <section className="space-y-2 rounded-xl border border-midnight-700 bg-midnight-900 p-3" aria-labelledby="page-tools-title">
      <h2 id="page-tools-title" className="text-sm font-semibold text-slate-100">Hand pointer page tools</h2>
      <label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={drawMode} disabled={active} onChange={event => { setDrawMode(event.target.checked); if (event.target.checked) setCircleSearchEnabled(false); setSearchWord(''); }}/><span>Write on page · pinch and drag</span></label>
      <p className="pl-5 text-[11px] leading-4 text-slate-500">Selecting this opens a transparent layer on the connected page. Start the camera, pinch to put the pen down, then move; release to lift it. Filtered cursor coordinates keep ink aligned with the pointer.</p>
      {drawMode && <fieldset className="ml-5 flex flex-wrap gap-3 text-xs text-slate-300" aria-label="Drawing tool">
        <label className="flex items-center gap-1.5"><input type="radio" name="drawing-tool" checked={drawTool === 'freehand'} disabled={active} onChange={() => setDrawTool('freehand')}/> Freehand</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="drawing-tool" checked={drawTool === 'line'} disabled={active} onChange={() => setDrawTool('line')}/> Line</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="drawing-tool" checked={drawTool === 'rectangle'} disabled={active} onChange={() => setDrawTool('rectangle')}/> Rectangle</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="drawing-tool" checked={drawTool === 'ellipse'} disabled={active} onChange={() => setDrawTool('ellipse')}/> Ellipse</label>
        <label className="flex items-center gap-1.5"><input type="radio" name="drawing-tool" checked={drawTool === 'arrow'} disabled={active} onChange={() => setDrawTool('arrow')}/> Arrow</label>
      </fieldset>}
      {drawMode && drawTool !== 'freehand' && <p className="pl-5 text-[11px] leading-4 text-slate-500">Pinch at the start, move to size the {drawTool}, then release to place it. You can draw horizontal or vertical lines and mark diagrams.</p>}
      {drawMode && <div className="ml-5 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
        <label className="flex items-center gap-1.5">Ink
          <select aria-label="Pen color" value={drawColor} disabled={active} onChange={event => setDrawColor(event.currentTarget.value)} className="rounded border border-midnight-700 bg-midnight-950 px-2 py-1 text-slate-200">
            <option value="#41e5dc">Cyan</option><option value="#ffd166">Yellow</option><option value="#ff6b8a">Pink</option><option value="#ffffff">White</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5">Width
          <input type="range" min="2" max="10" step="1" value={drawWidth} disabled={active} onChange={event => setDrawWidth(event.currentTarget.valueAsNumber)} aria-label="Pen width" className="w-20 accent-cyan-300"/>
          <span aria-live="polite">{drawWidth}px</span>
        </label>
      </div>}
      {drawMode && drawTool === 'freehand' && <label className="ml-5 flex items-start gap-2 text-[11px] leading-4 text-slate-300">
        <input type="checkbox" checked={smartInk} disabled={active} onChange={event => setSmartInk(event.currentTarget.checked)} className="mt-0.5"/>
        <span><strong>Smart Ink</strong> · straighten likely lines and clean up circles/rectangles. Unclear strokes stay freehand.</span>
      </label>}
      {drawMode && drawTool === 'freehand' && smartInk && <label className="ml-9 flex items-start gap-2 text-[11px] leading-4 text-slate-300">
        <input type="checkbox" checked={letterRecognition} disabled={active} onChange={event => setLetterRecognition(event.currentTarget.checked)} className="mt-0.5"/>
        <span><strong>Correct letters A–Z</strong> · local best-match across the uppercase alphabet. Draw each letter in one continuous pinch stroke; only confident matches become clean text, and other strokes remain ink. This is not cursive or multi-stroke recognition.</span>
      </label>}
      {drawMode && drawTool === 'freehand' && smartInk && letterRecognition && <div className="ml-9 space-y-1.5 rounded-lg border border-midnight-700 p-2">
        <p className="text-[11px] font-medium text-slate-200">Teach it your handwriting</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-[11px] text-slate-400" htmlFor="letter-sample-target">Sample letter</label>
          <select id="letter-sample-target" aria-label="Letter to train" value={calibrationLetter} onChange={event => setCalibrationLetter(event.currentTarget.value)} className="rounded border border-midnight-700 bg-midnight-950 px-2 py-1 text-xs text-slate-200">
            {'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter => <option key={letter} value={letter}>{letter}</option>)}
          </select>
          <button type="button" disabled={!connected} onClick={() => void armLetterSample()} className="rounded border border-cyan-300/30 bg-cyan-300/10 px-2 py-1 text-[11px] text-cyan-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">{trainingLetter ? `Armed for ${trainingLetter} · draw now` : 'Record next stroke'}</button>
          <button type="button" disabled={!Object.keys(trainedLetters).length || active} onClick={() => void clearLetterSamples()} className="rounded border border-midnight-700 px-2 py-1 text-[11px] text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">Clear samples</button>
        </div>
        <p className="text-[10px] leading-4 text-slate-500" aria-live="polite">{trainedLetters[calibrationLetter]?.length || 0} examples for {calibrationLetter} · {Object.values(trainedLetters).reduce((sum, samples) => sum + samples.length, 0)} total. {trainingLetter ? `Now pinch-draw ${trainingLetter} in one continuous stroke and release to save it.` : 'Arm a letter, pinch-draw it in one continuous stroke, and release.'} Samples stay in this browser; camera video is not stored or sent.</p>
      </div>}
      {drawMode && <label className="ml-5 block space-y-1 text-[11px] text-slate-400" htmlFor="page-pen-pinch-sensitivity">
        <span>Pinch sensitivity · increase if pen-down misses; decrease if it triggers too easily</span>
        <input id="page-pen-pinch-sensitivity" type="range" min="0.14" max="0.36" step="0.01" value={pinchPressRatio} disabled={active} onChange={event => setPinchPressRatio(event.currentTarget.valueAsNumber)} className="block w-full accent-cyan-300" aria-valuetext={`${Math.round((pinchPressRatio - 0.14) / 0.22 * 100)} percent sensitive`}/>
      </label>}
      {drawMode && <button type="button" disabled={!connected} onClick={() => void send({ type: 'MV_DRAW_CLEAR' })} className="rounded-lg border border-midnight-700 px-3 py-1.5 text-xs text-slate-300 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric">Clear page drawing</button>}
      <label className="flex items-start gap-2 text-xs text-slate-300"><input type="checkbox" checked={circleSearchEnabled} disabled={active} onChange={event => { setCircleSearchEnabled(event.target.checked); if (event.target.checked) setDrawMode(false); setSearchWord(''); pendingCircleRef.current = null; setPendingCircleCapture(null); }}/><span>Circle text for quick action</span></label>
      {circleSearchEnabled && <label className="ml-5 flex items-center gap-2 text-xs text-slate-300">After circle
        <select aria-label="Action after circling text" value={circleAction} onChange={event => setCircleAction(event.target.value as 'save' | 'search')} className="rounded border border-midnight-700 bg-midnight-950 px-2 py-1 text-slate-200">
          <option value="save">Clap to save source + checkpoint</option><option value="search">Review, then Google search</option>
        </select>
      </label>}
      <p className="pl-5 text-[11px] leading-4 text-slate-500">Trace a full loop around a word on an ordinary webpage. In save mode, MindVault stages the sentence around its center; bring both hands quickly together like a clap to save it to the local source trail and create a return checkpoint. No audio is recorded. Images, canvas, and some custom viewers cannot be read.</p>
      {pendingCircleCapture && <div className="space-y-2 rounded-lg border border-cyan-300/25 bg-cyan-300/5 p-2" role="status"><p className="text-xs font-semibold text-cyan-100">Ready to save “{pendingCircleCapture.word}”</p><p className="text-[11px] text-slate-300">{pendingCircleCapture.excerpt}</p><button type="button" onClick={() => { pendingCircleRef.current = null; setPendingCircleCapture(null); setStatus('Circle capture cancelled.'); }} className="rounded px-2 py-1 text-xs text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">Cancel capture</button></div>}
      {searchWord && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-2" role="status"><span className="text-xs text-cyan-100">Search “{searchWord}”?</span><button type="button" onClick={() => void searchCircledWord()} className="rounded bg-cyan-300/15 px-2 py-1 text-xs font-semibold text-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">Search</button><button type="button" onClick={() => setSearchWord('')} className="rounded px-2 py-1 text-xs text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">Dismiss</button></div>}
    </section>}
    {mode === 'hand' && <section className="space-y-2 rounded-xl border border-midnight-700 bg-midnight-900 p-3" aria-labelledby="gesture-effects-title">
      <h2 id="gesture-effects-title" className="text-sm font-semibold text-slate-100">Gesture effects · hand mode</h2>
      <ul className="space-y-1 text-xs leading-5 text-slate-400">
        <li><strong className="text-orange-200">Firewall Jutsu:</strong> press both palms together upright in Namaste and hold for 1.2 seconds; enter 1234 to close the visual.</li>
        <li><strong className="text-cyan-200">Infinity:</strong> hold crossed index and middle fingers for 1.3 seconds, or trace a deliberate circle with one index finger. Open palms alone will not activate it.</li>
        <li><strong className="text-cyan-100">Scroll:</strong> raise index and middle fingers on one hand and move them up or down; this scroll gesture will not activate Infinity.</li>
        <li><strong className="text-violet-200">Kamehameha:</strong> hold both hands close, then thrust them apart.</li>
        <li><strong className="text-violet-100">Open Gemini:</strong> hold a V sign with both hands for 1.1 seconds, or use the button above.</li>
        <li><strong className="text-amber-200">Gum-Gum Bajrang Gun:</strong> keep a closed fist and trace a full circle.</li>
      </ul>
      <div className="grid grid-cols-2 gap-2 pt-1" aria-label="Preview full-screen effects">
        <button type="button" disabled={!connected} onClick={() => void triggerEffect('firewall')} className="rounded-lg border border-orange-300/40 bg-orange-300/10 px-2 py-2 text-xs font-semibold text-orange-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-200">Preview Firewall</button>
        <button type="button" disabled={!connected} onClick={() => void triggerEffect('infinity')} className="rounded-lg border border-cyan-300/40 bg-cyan-300/10 px-2 py-2 text-xs font-semibold text-cyan-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200">Preview Infinity</button>
        <button type="button" disabled={!connected} onClick={() => void triggerEffect('kamehameha')} className="rounded-lg border border-violet-300/40 bg-violet-300/10 px-2 py-2 text-xs font-semibold text-violet-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200">Preview Kamehameha</button>
        <button type="button" disabled={!connected} onClick={() => void triggerEffect('bajrang-gun')} className="rounded-lg border border-amber-300/40 bg-amber-300/10 px-2 py-2 text-xs font-semibold text-amber-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">Preview Bajrang Gun</button>
      </div>
      <p className="text-[11px] leading-4 text-slate-500">Effects appear over the connected webpage. Camera frames stay in this extension panel and are not sent into the page.</p>
    </section>}
    <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-[11px] leading-5 text-amber-100">Camera permission is requested only when you start. Frames stay in the side panel and are processed on-device. The connected page receives pointer, scroll, selection, and drawing actions; circle search reads one ordinary page-text word at the detected center and opens Google only after you confirm. Switching tabs disconnects the old page; connect the new one. Some protected browser pages cannot be injected.</p>
    <HandsFreeController ref={controller} active={active} dwellEnabled={selectionEnabled} mode={mode} scrollEnabled scrollSensitivity={2.5} zoomEnabled={false} zoomScale={100} onZoomChange={() => {}} onStatus={setStatus} onActiveChange={setActive} onExternalPointerMove={movePointer} onExternalScroll={scrollPage} onExternalSelect={selectAtPointer}
      onFirewallJutsuTrigger={() => { void triggerEffect('firewall'); }}
      onDomainExpansionTrigger={() => { void triggerEffect('infinity'); }}
      onKamehamehaTrigger={() => { void triggerEffect('kamehameha'); }}
      onBajrangGunTrigger={() => { void triggerEffect('bajrang-gun'); }}
      onOpenGeminiTrigger={() => { void openGemini(); }}
      focusCoachEnabled={mode === 'hand' && focusCoachEnabled}
      onFocusAlert={handleFocusAlert}
      focusAwayReminderEnabled={mode === 'hand' && focusCoachEnabled && handsAwayBeepEnabled}
      onFocusAwayAlert={beepForHandsAway}
      onExternalPinchState={updateDrawState}
      circleSearchEnabled={mode === 'hand' && circleSearchEnabled}
      onExternalCircle={searchWordAtCircle}
      onExternalClapGesture={() => { if (pendingCircleRef.current) void confirmCircleCapture(); }}
      pinchPressRatio={pinchPressRatio}
      captureFaceForDomain={false}/>
  </main>;
};

const root = document.getElementById('root');
if (root) createRoot(root).render(<SidePanel/>);
