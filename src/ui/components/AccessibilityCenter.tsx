import React, { useState, useEffect } from 'react';
import { Accessibility, Camera, Contrast, MousePointer2, RotateCcw, Type, Hand, Smartphone, ExternalLink, CheckCircle2, AlertCircle } from 'lucide-react';
import { FirewallJutsu } from './FirewallJutsu';
import { isAndroidNative } from '../../platform/nativeAI';
import { HandsFreeOverlay, checkSystemWideCapabilities } from '../../platform/handsFreeOverlay';

export interface AccessibilityPreferences {
  textScale: 'standard' | 'large' | 'largest';
  highContrast: boolean;
  reduceMotion: boolean;
  dwellEnabled: boolean;
  pointerMode: 'face' | 'hand';
  scrollGestureEnabled: boolean;
  scrollSensitivity: number;
  zoomGestureEnabled: boolean;
  screenZoom: number;
}

interface Props {
  preferences: AccessibilityPreferences;
  onPreferencesChange: (next: AccessibilityPreferences) => void;
  headPointerActive: boolean;
  headPointerStatus: string;
  headPointerMode: 'face' | 'hand';
  onPointerModeChange: (mode: 'face' | 'hand') => void;
  onStartPointer: () => void;
  onStopPointer: () => void;
  onCalibratePointer: () => void;
  onJutsuTriggered: () => void;
}

export const AccessibilityCenter: React.FC<Props> = ({ preferences, onPreferencesChange, headPointerActive, headPointerStatus, headPointerMode, onPointerModeChange, onStartPointer, onStopPointer, onCalibratePointer, onJutsuTriggered }) => {
  const [androidCaps, setAndroidCaps] = useState({ isNative: false, accessibilityEnabled: false, overlayGranted: false });

  const refreshAndroidCaps = async () => {
    const caps = await checkSystemWideCapabilities();
    setAndroidCaps(caps);
  };

  useEffect(() => {
    void refreshAndroidCaps();
  }, []);

  const update = (partial: Partial<AccessibilityPreferences>) => onPreferencesChange({ ...preferences, ...partial });
  return <div className="space-y-5" aria-labelledby="accessibility-title">
    <section className="rounded-2xl border border-vault-electric/25 bg-midnight-900 p-5 shadow-xl">
      <div className="flex items-center gap-2 text-vault-electricLight"><Accessibility className="h-5 w-5"/><h2 id="accessibility-title" className="text-base font-semibold text-white">Access & Hands-free</h2></div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">Adjust MindVault for your vision, motion, and input needs. These settings are stored in this browser. Keyboard navigation remains available: use Tab or Shift+Tab to move, then Enter or Space to activate.</p>
    </section>

    <section className="grid gap-4 md:grid-cols-2" aria-label="Display and motion options">
      <fieldset className="rounded-2xl border border-midnight-800 bg-midnight-900 p-5">
        <legend className="px-1 text-sm font-semibold text-white"><Type className="mr-2 inline h-4 w-4 text-vault-violetLight"/>Text size</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {([['standard', 'Standard'], ['large', 'Large'], ['largest', 'Largest']] as const).map(([value, label]) => <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-midnight-700 p-3 text-xs text-slate-200 focus-within:ring-2 focus-within:ring-vault-violet"><input type="radio" name="accessibility-text-scale" value={value} checked={preferences.textScale === value} onChange={() => update({ textScale: value })}/>{label}</label>)}
        </div>
      </fieldset>
      <fieldset className="space-y-3 rounded-2xl border border-midnight-800 bg-midnight-900 p-5">
        <legend className="px-1 text-sm font-semibold text-white"><Contrast className="mr-2 inline h-4 w-4 text-vault-violetLight"/>Comfort settings</legend>
        <label className="flex items-start gap-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.highContrast} onChange={event => update({ highContrast: event.target.checked })} className="mt-0.5"/><span>High contrast<span className="mt-0.5 block text-[11px] text-slate-400">Strengthen text and control boundaries.</span></span></label>
        <label className="flex items-start gap-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.reduceMotion} onChange={event => update({ reduceMotion: event.target.checked })} className="mt-0.5"/><span>Reduce animations<span className="mt-0.5 block text-[11px] text-slate-400">Limit transitions, animated effects, and smooth scrolling.</span></span></label>
      </fieldset>
    </section>

    <section className="head-pointer-section rounded-2xl border border-cyan-300/20 bg-midnight-900 p-5 shadow-xl" aria-labelledby="head-pointer-title">
      <div className="flex flex-wrap items-center gap-2 text-cyan-100"><MousePointer2 className="h-4 w-4"/><h3 id="head-pointer-title" className="text-sm font-semibold">Optional hands-free screen control</h3><span className="ml-auto rounded-full border border-cyan-300/25 px-2 py-1 text-[10px]">MediaPipe · on-device</span></div>
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-300">Choose face or hand tracking, then move the pointer with your head or index finger. Face mode selects by holding still over a control; hand mode selects with a thumb-and-index pinch, scrolls with two raised fingers, and zooms when two index fingertips move apart or together. No face identity or hand identity is created, and camera frames are not uploaded or recorded. The first start downloads the MediaPipe runtime and selected model; camera access begins only after you press Start and approve the browser prompt. Use HTTPS or localhost.</p>
      <fieldset className="mt-4" disabled={headPointerActive}>
        <legend className="mb-2 text-xs font-semibold text-slate-200">Choose pointer control</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-midnight-700 bg-midnight-950 p-3 text-xs text-slate-200 has-[:checked]:border-cyan-300/60 has-[:checked]:bg-cyan-300/10 focus-within:ring-2 focus-within:ring-cyan-200">
            <input type="radio" name="hands-free-mode" value="face" checked={preferences.pointerMode === 'face'} onChange={() => onPointerModeChange('face')} className="mt-0.5" />
            <span><span className="flex items-center gap-1.5 font-semibold"><MousePointer2 className="h-3.5 w-3.5"/>Face pointer</span><span className="mt-1 block text-[11px] text-slate-400">Move your head; dwell over a control to select.</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-midnight-700 bg-midnight-950 p-3 text-xs text-slate-200 has-[:checked]:border-cyan-300/60 has-[:checked]:bg-cyan-300/10 focus-within:ring-2 focus-within:ring-cyan-200">
            <input type="radio" name="hands-free-mode" value="hand" checked={preferences.pointerMode === 'hand'} onChange={() => onPointerModeChange('hand')} className="mt-0.5" />
            <span><span className="flex items-center gap-1.5 font-semibold"><Hand className="h-3.5 w-3.5"/>Hand pointer</span><span className="mt-1 block text-[11px] text-slate-400">Point with your index finger; pinch thumb and index to select.</span></span>
          </label>
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!headPointerActive ? <button type="button" onClick={onStartPointer} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"><Camera className="h-4 w-4"/>Start {preferences.pointerMode === 'hand' ? 'hand' : 'face'} pointer</button> : <>
          <button type="button" onClick={onStopPointer} className="inline-flex items-center gap-2 rounded-xl border border-rose-300/30 px-4 py-2.5 text-xs font-semibold text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200">Stop camera and pointer</button>
          <button type="button" onClick={onCalibratePointer} className="inline-flex items-center gap-2 rounded-xl border border-midnight-700 px-4 py-2.5 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"><RotateCcw className="h-3.5 w-3.5"/>Re-center pointer</button>
        </>}
        <span role="status" aria-live="polite" className="text-xs text-slate-300">{headPointerStatus}</span>
      </div>
      <label className="mt-4 flex items-start gap-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.dwellEnabled} disabled={!headPointerActive} onChange={event => update({ dwellEnabled: event.target.checked })} className="mt-0.5"/><span>{preferences.pointerMode === 'hand' ? 'Enable pinch-to-select' : 'Enable dwell-to-select'}<span className="mt-0.5 block text-[11px] text-slate-400">When off, the pointer moves but will not activate controls.</span></span></label>
      {preferences.pointerMode === 'hand' && <fieldset className="mt-3 grid gap-2 sm:grid-cols-2" aria-label="Hand gesture options">
        <label className="flex items-start gap-3 rounded-lg border border-midnight-800 bg-midnight-950/60 p-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.scrollGestureEnabled} onChange={event => update({ scrollGestureEnabled: event.target.checked })} className="mt-0.5"/><span>Two-finger scroll<span className="mt-0.5 block text-[11px] text-slate-400">Raise index and middle fingers; move your hand up to move the page down, or down to move it up.</span></span></label>
        <label className="flex items-start gap-3 rounded-lg border border-midnight-800 bg-midnight-950/60 p-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.zoomGestureEnabled} onChange={event => update({ zoomGestureEnabled: event.target.checked })} className="mt-0.5"/><span>Two-hand zoom<span className="mt-0.5 block text-[11px] text-slate-400">Show both hands and move your index fingertips apart to zoom in or together to zoom out.</span></span></label>
      </fieldset>}
      {preferences.pointerMode === 'hand' && preferences.scrollGestureEnabled && <div className="mt-3 rounded-xl border border-midnight-800 bg-midnight-950/60 p-3">
        <label className="flex items-center justify-between gap-3 text-xs text-slate-200" htmlFor="hand-scroll-sensitivity"><span>Scroll speed</span><span className="font-mono text-cyan-100">{preferences.scrollSensitivity.toFixed(2)}×</span></label>
        <input id="hand-scroll-sensitivity" type="range" min="1" max="4" step="0.25" value={preferences.scrollSensitivity} onChange={event => update({ scrollSensitivity: Number(event.target.value) })} className="mt-2 w-full accent-cyan-300" aria-label="Hand scroll speed" />
        <p className="mt-1 text-[11px] text-slate-400">A steadier two-finger filter reduces jitter; increase speed if you need less hand movement.</p>
      </div>}
      <label className="mt-4 block text-xs text-slate-200" htmlFor="mindvault-screen-zoom">Screen zoom <span className="ml-2 font-mono text-vault-electricLight">{preferences.screenZoom}%</span></label>
      <input id="mindvault-screen-zoom" type="range" min="80" max="150" step="5" value={preferences.screenZoom} onChange={event => update({ screenZoom: Number(event.target.value) })} className="mt-2 w-full accent-cyan-300" aria-label="Screen zoom level" />
      <p className="mt-1 text-[11px] text-slate-400">{headPointerMode === 'hand' ? 'Two-hand zoom adjusts this app’s page scale; use the slider to reset or fine-tune it.' : 'Adjust page scale for easier reading.'}</p>
      <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-[11px] leading-relaxed text-amber-100">This is an optional access aid, not a medical or assistive-device replacement. Hand size, movement, lighting, and camera placement vary; if tracking feels tiring or inaccurate, stop it and use the keyboard or another assistive technology.</p>
    </section>

    {isAndroidNative() && (
      <section className="rounded-2xl border border-vault-electric/30 bg-midnight-900 p-5 shadow-xl" aria-labelledby="android-system-wide-title">
        <div className="flex items-center gap-2 text-vault-electricLight">
          <Smartphone className="h-5 w-5" />
          <h3 id="android-system-wide-title" className="text-sm font-semibold text-white">System-Wide Android Pointer (Any App)</h3>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Control any app on your Android phone using the floating hands-free cursor and gesture clicks. This requires enabling the MindVault Accessibility Service and Display Over Other Apps permission in Android system settings.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-xl border border-midnight-800 bg-midnight-950 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Accessibility Service</span>
              {androidCaps.accessibilityEnabled ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono"><CheckCircle2 className="h-3.5 w-3.5" />Active</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-mono"><AlertCircle className="h-3.5 w-3.5" />Inactive</span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">Allows dispatching taps and gestures across any app on your phone.</p>
            <button
              type="button"
              onClick={() => {
                HandsFreeOverlay.openAccessibilitySettings();
                setTimeout(refreshAndroidCaps, 1500);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-vault-electric/30 bg-vault-electric/10 px-3 py-1.5 text-xs text-vault-electricLight hover:bg-vault-electric/20"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Configure in Android Settings</span>
            </button>
          </div>

          <div className="rounded-xl border border-midnight-800 bg-midnight-950 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-200">Display Over Other Apps</span>
              {androidCaps.overlayGranted ? (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-mono"><CheckCircle2 className="h-3.5 w-3.5" />Granted</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-amber-400 font-mono"><AlertCircle className="h-3.5 w-3.5" />Not granted</span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">Allows the pointer to float above all other open apps.</p>
            <button
              type="button"
              onClick={() => {
                HandsFreeOverlay.requestOverlayPermission();
                setTimeout(refreshAndroidCaps, 1500);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-vault-electric/30 bg-vault-electric/10 px-3 py-1.5 text-xs text-vault-electricLight hover:bg-vault-electric/20"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Grant Overlay Permission</span>
            </button>
          </div>
        </div>
      </section>
    )}

    <FirewallJutsu onTriggered={onJutsuTriggered} disabled={headPointerActive} />
  </div>;
};
