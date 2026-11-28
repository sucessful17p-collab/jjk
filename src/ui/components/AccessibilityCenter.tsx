import React from 'react';
import { Accessibility, Camera, Contrast, MousePointer2, RotateCcw, Type } from 'lucide-react';

export interface AccessibilityPreferences {
  textScale: 'standard' | 'large' | 'largest';
  highContrast: boolean;
  reduceMotion: boolean;
  dwellEnabled: boolean;
}

interface Props {
  preferences: AccessibilityPreferences;
  onPreferencesChange: (next: AccessibilityPreferences) => void;
  headPointerActive: boolean;
  headPointerStatus: string;
  onStartPointer: () => void;
  onStopPointer: () => void;
  onCalibratePointer: () => void;
}

export const AccessibilityCenter: React.FC<Props> = ({ preferences, onPreferencesChange, headPointerActive, headPointerStatus, onStartPointer, onStopPointer, onCalibratePointer }) => {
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
      <div className="flex flex-wrap items-center gap-2 text-cyan-100"><MousePointer2 className="h-4 w-4"/><h3 id="head-pointer-title" className="text-sm font-semibold">Optional head pointer</h3><span className="ml-auto rounded-full border border-cyan-300/25 px-2 py-1 text-[10px]">MediaPipe Face Landmarker · on-device</span></div>
      <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-300">Move your head to move a pointer. Hold it over a control for 1.4 seconds to select. No face identity is created and no camera frames are uploaded or recorded. The first start downloads the MediaPipe vision runtime and model from Google-hosted endpoints; camera access begins only after you press Start and approve the browser prompt. Use HTTPS or localhost.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!headPointerActive ? <button type="button" onClick={onStartPointer} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/30 bg-cyan-300/10 px-4 py-2.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-300/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"><Camera className="h-4 w-4"/>Start head pointer</button> : <>
          <button type="button" onClick={onStopPointer} className="inline-flex items-center gap-2 rounded-xl border border-rose-300/30 px-4 py-2.5 text-xs font-semibold text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200">Stop camera and pointer</button>
          <button type="button" onClick={onCalibratePointer} className="inline-flex items-center gap-2 rounded-xl border border-midnight-700 px-4 py-2.5 text-xs text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"><RotateCcw className="h-3.5 w-3.5"/>Re-center pointer</button>
        </>}
        <span role="status" aria-live="polite" className="text-xs text-slate-300">{headPointerStatus}</span>
      </div>
      <label className="mt-4 flex items-start gap-3 text-xs text-slate-200"><input type="checkbox" checked={preferences.dwellEnabled} disabled={!headPointerActive} onChange={event => update({ dwellEnabled: event.target.checked })} className="mt-0.5"/><span>Enable dwell-to-select<span className="mt-0.5 block text-[11px] text-slate-400">When off, the pointer moves but will not activate controls.</span></span></label>
      <p className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-[11px] leading-relaxed text-amber-100">This is an optional access aid, not a medical or assistive-device replacement. Head movement and camera placement vary; if tracking feels tiring or inaccurate, stop it and use the keyboard or another assistive technology.</p>
    </section>
  </div>;
};
