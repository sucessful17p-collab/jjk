import React, { useEffect, useRef, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';

/** Reads a reviewed Gemini answer using the device's built-in speech voice. */
export const AnswerAudioControls: React.FC<{ text: string }> = ({ text }) => {
  const [speaking, setSpeaking] = useState(false);
  const [status, setStatus] = useState('');
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  function stop() {
    if (supported) window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setSpeaking(false);
    setStatus('Speech stopped.');
  }

  useEffect(() => () => {
    if (utteranceRef.current && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [text]);

  function speak() {
    if (!supported || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || navigator.language;
    utterance.onstart = () => { setSpeaking(true); setStatus('Reading the answer aloud on this device.'); };
    utterance.onend = () => { utteranceRef.current = null; setSpeaking(false); setStatus('Finished reading the answer.'); };
    utterance.onerror = () => { utteranceRef.current = null; setSpeaking(false); setStatus('Device speech playback could not finish.'); };
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }

  return <div className="flex flex-wrap items-center gap-2">
    {!speaking ? <button type="button" disabled={!supported} onClick={speak} className="inline-flex items-center gap-2 rounded-lg border border-cyan-200/30 px-3 py-2 text-xs font-medium text-cyan-100 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"><Volume2 size={15} aria-hidden="true"/>Read answer aloud</button> : <button type="button" onClick={stop} className="inline-flex items-center gap-2 rounded-lg border border-rose-200/30 px-3 py-2 text-xs font-medium text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200"><Square size={14} aria-hidden="true"/>Stop speaking</button>}
    <span role="status" aria-live="polite" className="text-xs text-slate-400">{status || (supported ? 'Uses a voice installed on this device; audio is not uploaded.' : 'This browser does not offer speech playback.')}</span>
  </div>;
};
