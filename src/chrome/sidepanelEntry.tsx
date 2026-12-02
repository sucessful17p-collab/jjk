import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HandsFreeController, type HandsFreeControllerHandle } from '../ui/components/HandsFreeController';
import '../ui/index.css';

interface Tab { id?: number; }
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
  runtime: { getURL(path: string): string };
}
const chromeApi = (globalThis as typeof globalThis & { chrome?: ChromeApi }).chrome;

const SidePanel: React.FC = () => {
  const controller = useRef<HandsFreeControllerHandle>(null);
  const targetTab = useRef<number | null>(null);
  const [mode, setMode] = useState<'face' | 'hand'>('hand');
  const [selectionEnabled, setSelectionEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [active, setActive] = useState(false);
  const [focusCoachEnabled, setFocusCoachEnabled] = useState(false);
  const [spokenReminderEnabled, setSpokenReminderEnabled] = useState(false);
  const [focusCoachAlert, setFocusCoachAlert] = useState('');
  const [status, setStatus] = useState('Connect this tab, then start the camera. Video is processed locally.');
  const [openingCameraHelper, setOpeningCameraHelper] = useState(false);
  const autoConnectAttempted = useRef(false);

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
      await chromeApi.tabs.sendMessage(tab.id, { type: 'MV_CONFIGURE', mode, selectionEnabled });
      setConnected(true);
      setStatus('Connected to this tab. Start the camera to place the pointer over the page.');
    } catch {
      setConnected(false);
      targetTab.current = null;
      setStatus('Chrome blocks overlays on some pages (such as chrome://, the Chrome Web Store, and some PDFs). Open a regular website and connect again.');
    }
  }, [mode, selectionEnabled]);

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
    if (connected) send({ type: 'MV_CONFIGURE', mode, selectionEnabled });
  }, [connected, mode, selectionEnabled, send]);

  useEffect(() => () => {
    if (targetTab.current && chromeApi) void chromeApi.tabs.sendMessage(targetTab.current, { type: 'MV_STOP' }).catch(() => {});
  }, []);

  const movePointer = useCallback((point: { x: number; y: number } | null) => {
    send({ type: 'MV_POINTER', point, mode, selectionEnabled });
  }, [mode, selectionEnabled, send]);
  const scrollPage = useCallback((normalizedDelta: number) => {
    send({ type: 'MV_SCROLL', normalizedDelta });
  }, [send]);
  const selectAtPointer = useCallback(() => send({ type: 'MV_SELECT' }), [send]);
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
    <header><p className="text-[10px] font-semibold tracking-[.2em] text-cyan-200">MINDVAULT · CHROME ACCESS</p><h1 className="mt-1 text-xl font-bold">Hands-free page layer</h1><p className="mt-2 text-xs leading-5 text-slate-400">This side panel stays open beside your current page. The pointer, pinch selection, and two-finger scrolling are applied directly to that page. Chrome’s own UI and other desktop apps are outside extension access.</p></header>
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
      <p className="text-[11px] leading-4 text-slate-500">When enabled, local face landmarks pause hand-pointer actions after both eyes stay closed for about 0.7 seconds; pointing resumes after they reopen. A reminder appears after 1.5 seconds and when you switch tabs. Frames stay on this device. It cannot determine intent or detect a separate phone.</p>
      {focusCoachAlert && <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-300/30 bg-amber-300/10 p-2" role="status" aria-live="polite"><p className="text-xs leading-5 text-amber-100">{focusCoachAlert}</p><button type="button" onClick={() => setFocusCoachAlert('')} aria-label="Dismiss focus reminder" className="rounded px-1 text-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">×</button></div>}
    </section>}
    {mode === 'hand' && <section className="space-y-2 rounded-xl border border-midnight-700 bg-midnight-900 p-3" aria-labelledby="gesture-effects-title">
      <h2 id="gesture-effects-title" className="text-sm font-semibold text-slate-100">Gesture effects · hand mode</h2>
      <ul className="space-y-1 text-xs leading-5 text-slate-400">
        <li><strong className="text-orange-200">Firewall Jutsu:</strong> hold a thumbs-up for 1.2 seconds; enter 1234 to close the visual.</li>
        <li><strong className="text-cyan-200">Infinity:</strong> hold crossed index and middle fingers, trace a circle with one index finger, or hold both open palms apart.</li>
        <li><strong className="text-cyan-100">Scroll down during Infinity:</strong> keep both palms open and move them upward slowly; scrolling continues under the effect.</li>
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
    <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-[11px] leading-5 text-amber-100">Camera permission is requested only when you start. Frames stay in the side panel and are processed on-device; only cursor, scroll, and selection actions are sent to the connected page. Switching tabs disconnects the old page; choose Connect active tab to attach the new one. Some protected browser pages cannot be injected.</p>
    <HandsFreeController ref={controller} active={active} dwellEnabled={selectionEnabled} mode={mode} scrollEnabled scrollSensitivity={2.5} zoomEnabled={false} zoomScale={100} onZoomChange={() => {}} onStatus={setStatus} onActiveChange={setActive} onExternalPointerMove={movePointer} onExternalScroll={scrollPage} onExternalSelect={selectAtPointer}
      onFirewallJutsuTrigger={() => { void triggerEffect('firewall'); }}
      onDomainExpansionTrigger={() => { void triggerEffect('infinity'); }}
      onKamehamehaTrigger={() => { void triggerEffect('kamehameha'); }}
      onBajrangGunTrigger={() => { void triggerEffect('bajrang-gun'); }}
      onOpenGeminiTrigger={() => { void openGemini(); }}
      focusCoachEnabled={mode === 'hand' && focusCoachEnabled}
      onFocusAlert={handleFocusAlert}
      captureFaceForDomain={false}/>
  </main>;
};

const root = document.getElementById('root');
if (root) createRoot(root).render(<SidePanel/>);
