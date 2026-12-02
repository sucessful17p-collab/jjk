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
  const [status, setStatus] = useState('Connect this tab, then start the camera. Video is processed locally.');
  const [openingCameraHelper, setOpeningCameraHelper] = useState(false);
  const autoConnectAttempted = useRef(false);

  const send = useCallback((message: Record<string, unknown>) => {
    const tabId = targetTab.current;
    if (!tabId || !chromeApi) return;
    void chromeApi.tabs.sendMessage(tabId, message).catch(() => {
      setConnected(false);
      targetTab.current = null;
      setStatus('This page is no longer connected. Connect the active tab again.');
    });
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
      }
    };
    chromeApi.tabs.onActivated.addListener(changed);
    return () => chromeApi.tabs.onActivated.removeListener(changed);
  }, []);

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
        <label className="rounded-lg border border-midnight-700 p-2 text-xs"><input type="radio" name="mode" checked={mode === 'hand'} onChange={() => setMode('hand')}/> <span className="ml-1">Hand pointer</span></label>
        <label className="rounded-lg border border-midnight-700 p-2 text-xs"><input type="radio" name="mode" checked={mode === 'face'} onChange={() => setMode('face')}/> <span className="ml-1">Face pointer</span></label>
      </fieldset>
      <label className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={selectionEnabled} onChange={event => setSelectionEnabled(event.target.checked)}/>Enable pinch / dwell selection</label>
      <button type="button" disabled={!connected || active} onClick={() => controller.current?.start()} className="w-full rounded-lg bg-vault-electric px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{active ? 'Camera pointer running' : 'Start camera pointer'}</button>
      {active && <button type="button" onClick={() => controller.current?.stop()} className="w-full rounded-lg border border-rose-300/40 px-3 py-2 text-sm text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200">Stop camera and pointer</button>}
      {cameraPromptDismissed && <button type="button" onClick={() => void openCameraPermissionHelper()} disabled={openingCameraHelper} className="w-full rounded-lg border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm font-semibold text-amber-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200">{openingCameraHelper ? 'Opening permission helper…' : 'Grant camera permission once'}</button>}
      <p role="status" aria-live="polite" className="min-h-9 text-xs text-slate-400">{status}</p>
    </section>
    {mode === 'hand' && <section className="space-y-2 rounded-xl border border-midnight-700 bg-midnight-900 p-3" aria-labelledby="gesture-effects-title">
      <h2 id="gesture-effects-title" className="text-sm font-semibold text-slate-100">Gesture effects · hand mode</h2>
      <ul className="space-y-1 text-xs leading-5 text-slate-400">
        <li><strong className="text-orange-200">Firewall Jutsu:</strong> hold a thumbs-up for 1.2 seconds; enter 1234 to close the visual.</li>
        <li><strong className="text-cyan-200">Infinity:</strong> hold crossed index and middle fingers, or trace a full circle with one raised index finger.</li>
        <li><strong className="text-violet-200">Kamehameha:</strong> hold both hands close, then thrust them apart.</li>
        <li><strong className="text-amber-200">Gum-Gum Bajrang Gun:</strong> keep a closed fist and trace a full circle.</li>
      </ul>
      <p className="text-[11px] leading-4 text-slate-500">Effects appear over the connected webpage. Camera frames stay in this extension panel and are not sent into the page.</p>
    </section>}
    <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-[11px] leading-5 text-amber-100">Camera permission is requested only when you start. Frames stay in the side panel and are processed on-device; only cursor, scroll, and selection actions are sent to the connected page. Switching tabs disconnects the old page; choose Connect active tab to attach the new one. Some protected browser pages cannot be injected.</p>
    <HandsFreeController ref={controller} active={active} dwellEnabled={selectionEnabled} mode={mode} scrollEnabled scrollSensitivity={2.5} zoomEnabled={false} zoomScale={100} onZoomChange={() => {}} onStatus={setStatus} onActiveChange={setActive} onExternalPointerMove={movePointer} onExternalScroll={scrollPage} onExternalSelect={selectAtPointer}
      onFirewallJutsuTrigger={() => { send({ type: 'MV_EFFECT', effect: 'firewall' }); controller.current?.stop(); setStatus('Firewall Jutsu visual activated on the connected page. Enter 1234 to dismiss it.'); }}
      onDomainExpansionTrigger={() => { send({ type: 'MV_EFFECT', effect: 'infinity' }); controller.current?.stop(); setStatus('Infinity effect activated on the connected page.'); }}
      onKamehamehaTrigger={() => { send({ type: 'MV_EFFECT', effect: 'kamehameha' }); controller.current?.stop(); setStatus('Kamehameha effect activated on the connected page.'); }}
      onBajrangGunTrigger={() => { send({ type: 'MV_EFFECT', effect: 'bajrang-gun' }); controller.current?.stop(); setStatus('Gum-Gum Bajrang Gun effect activated on the connected page.'); }}
      captureFaceForDomain={false}/>
  </main>;
};

const root = document.getElementById('root');
if (root) createRoot(root).render(<SidePanel/>);
