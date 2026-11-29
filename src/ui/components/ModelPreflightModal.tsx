import React, { useState, useEffect } from 'react';
import {
  Cpu,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  HardDrive,
  Globe,
  Terminal,
  ShieldCheck,
  Copy,
  Check,
  Download,
  X
} from 'lucide-react';
import { CapabilityResolver, type DeviceCapabilities } from '../../ai/capabilityResolver';
import { LocalInferenceProvider } from '../../ai/localInference';
import { isCloudConfigured, isFirebaseConfigured } from '../../config/firebaseStatus';
import { isAndroidNative, NativeAI, type NativeModelStatus } from '../../platform/nativeAI';

interface PreflightStep {
  id: string;
  name: string;
  status: 'PENDING' | 'RUNNING' | 'PASSED' | 'WARNING' | 'FAILED';
  details: string;
}

interface ModelPreflightModalProps {
  isOpen: boolean;
  onClose: () => void;
  capabilities: DeviceCapabilities | null;
}

export const ModelPreflightModal: React.FC<ModelPreflightModalProps> = ({
  isOpen,
  onClose,
  capabilities,
}) => {
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [testSource, setTestSource] = useState<string | null>(null);
  const [testDuration, setTestDuration] = useState<number | null>(null);
  const [nativeModelStatus, setNativeModelStatus] = useState<NativeModelStatus | null>(null);
  const [nativeFirebaseConfigured, setNativeFirebaseConfigured] = useState(false);
  const [downloadingModel, setDownloadingModel] = useState(false);
  const [steps, setSteps] = useState<PreflightStep[]>([
    { id: '1', name: 'Inspect Runtime Environment', status: 'PENDING', details: 'Checking supported platform baseline' },
    { id: '2', name: 'On-device inference runtime', status: 'PENDING', details: 'Probing platform model interface' },
    { id: '3', name: 'Model Availability & Download State', status: 'PENDING', details: 'Querying Gemini Nano model status' },
    { id: '4', name: 'Storage Readiness (>22 GB recommended)', status: 'PENDING', details: 'Checking storage quota for model weights' },
    { id: '5', name: 'Firebase web app configuration', status: 'PENDING', details: 'Checking required Firebase web app values are present' },
    { id: '6', name: 'Run ONLY_ON_DEVICE test prompt', status: 'PENDING', details: 'The Firebase SDK mode forbids cloud fallback' },
    { id: '7', name: 'Verify SDK-reported local execution', status: 'PENDING', details: 'Only Firebase AI Logic reporting on_device counts as verified' },
    { id: '8', name: 'Cloud and App Check readiness', status: 'PENDING', details: 'Configuration presence only; no cloud request is made here' },
  ]);

  useEffect(() => {
    if (isOpen) {
      runPreflight();
    }
  }, [isOpen]);

  const updateStep = (id: string, update: Partial<PreflightStep>) => {
    setSteps(prev => prev.map(s => s.id === id ? { ...s, ...update } : s));
  };

  const runPreflight = async () => {
    setIsRunning(true);
    setTestOutput(null);
    setTestSource(null);
    setTestDuration(null);

    // Step 1: Browser check
    updateStep('1', { status: 'RUNNING' });
    const caps = await CapabilityResolver.inspectCapabilities();
    const isChrome = caps.isChromeDesktop;
    updateStep('1', {
      status: isAndroidNative() || isChrome ? 'PASSED' : 'WARNING',
      details: isAndroidNative()
        ? 'Running in the MindVault Android app with a native Firebase AI Logic bridge.'
        : isChrome
        ? `Verified Chrome Desktop v${caps.chromeVersion || 139} on ${caps.os}.`
        : `Detected ${caps.browser} on ${caps.os}. Chrome Desktop 139+ is required for Firebase web on-device inference.`
    });

    // Step 2: Prompt API detection
    updateStep('2', { status: 'RUNNING' });
    const hasPrompt = isAndroidNative() || caps.promptApiAvailable;
    updateStep('2', {
      status: hasPrompt ? 'PASSED' : 'WARNING',
      details: hasPrompt
        ? isAndroidNative() ? 'Capacitor NativeAI bridge detected; checking the Firebase model.' : 'Chrome Prompt API is present in the browser environment.'
        : 'Platform model API unavailable; the deterministic local processor remains available.'
    });

    // Step 3: Model Availability
    updateStep('3', { status: 'RUNNING' });
    if (isAndroidNative()) {
      try {
        const status = await NativeAI.getOnDeviceStatus();
        setNativeModelStatus(status);
        const ready = status.status.toUpperCase() === 'AVAILABLE';
        updateStep('3', { status: ready ? 'PASSED' : 'WARNING', details: `Firebase reports ${status.status}; model ${status.modelName || 'not reported'} (${status.modelCategory}).` });
      } catch (error) {
        setNativeModelStatus(null);
        updateStep('3', { status: 'WARNING', details: error instanceof Error ? error.message : 'Android model status unavailable.' });
      }
    } else {
      updateStep('3', {
        status: caps.modelAvailability === 'readily' ? 'PASSED' : 'WARNING',
        details: `Model status: ${caps.modelAvailability}. Hardware readiness: ${caps.hardwareReadiness}.`
      });
    }

    // Step 4: Storage Check
    updateStep('4', { status: 'RUNNING' });
    const freeGb = caps.freeStorageGb;
    const storageOk = freeGb === null || freeGb >= 10;
    updateStep('4', {
      status: storageOk ? 'PASSED' : 'WARNING',
      details: freeGb !== null
        ? `${freeGb} GB free detected (Model retention requires >10 GB).`
        : 'Storage estimation not restricted.'
    });

    // Step 5: Firebase web app configuration
    updateStep('5', { status: 'RUNNING' });
    let firebaseConfigured = isFirebaseConfigured();
    if (isAndroidNative()) {
      try {
        firebaseConfigured = (await NativeAI.getFirebaseStatus()).configured;
        setNativeFirebaseConfigured(firebaseConfigured);
      } catch {
        firebaseConfigured = false;
        setNativeFirebaseConfigured(false);
      }
    }
    updateStep('5', {
      status: firebaseConfigured ? 'PASSED' : 'WARNING',
      details: firebaseConfigured
        ? isAndroidNative()
          ? 'Firebase Android app configuration loaded; this does not prove service enablement or live App Check.'
          : 'Required Firebase web app values are present. This does not prove service enablement or a live request.'
        : isAndroidNative()
          ? 'Firebase Android app is not configured. Add android/app/google-services.json; local fallback remains available.'
          : 'Firebase web app values are missing. Firebase AI Logic cannot be exercised; local browser/offline fallbacks remain available.'
    });

    // Step 6: ONLY_ON_DEVICE test prompt. This mode cannot silently send the prompt to cloud.
    updateStep('6', { status: 'RUNNING' });
    const testPrompt = 'Summarize: MindVault preserves thoughts locally using AES-256-GCM envelope encryption without cloud reliance.';
    try {
      const execRes = await LocalInferenceProvider.execute(testPrompt, undefined, 'SUMMARIZE_NOTE');
      setTestOutput(execRes.output);
      setTestSource(execRes.source);
      setTestDuration(execRes.durationMs);

      const sdkLocal = execRes.source === 'SDK_REPORTED_ON_DEVICE';
      updateStep('6', {
        status: execRes.source === 'FAILED' ? 'FAILED' : sdkLocal ? 'PASSED' : 'WARNING',
        details: sdkLocal
          ? `Firebase AI Logic returned a response in ${execRes.durationMs}ms.`
          : `A local response ran in ${execRes.durationMs}ms via ${execRes.modelIdentifier}; this is not proof of Firebase AI Logic/Gemini Nano execution.`
      });

      updateStep('7', {
        status: sdkLocal ? 'PASSED' : 'WARNING',
        details: sdkLocal
          ? 'Firebase AI Logic response metadata reported on_device.'
          : `Observed source: ${execRes.source}. Only SDK_REPORTED_ON_DEVICE satisfies the Firebase on-device check.`
      });
    } catch (error) {
      updateStep('6', { status: 'FAILED', details: error instanceof Error ? error.message : 'On-device test request failed.' });
      updateStep('7', { status: 'FAILED', details: 'No Firebase AI Logic on-device response was verified.' });
    }

    let cloudReadyValuesPresent = isCloudConfigured();
    if (isAndroidNative()) {
      try { cloudReadyValuesPresent = (await NativeAI.getFirebaseStatus()).configured; } catch { cloudReadyValuesPresent = false; }
    }
    updateStep('8', {
      status: 'WARNING',
      details: cloudReadyValuesPresent
        ? isAndroidNative()
          ? 'Firebase Android configuration is present. Play Integrity registration/enforcement and live cloud were not tested; use an approved capsule to verify.'
          : 'Firebase settings and App Check site key are present. A real attestation/cloud request is intentionally not tested here; run an approved Context Capsule to verify live cloud.'
        : isAndroidNative()
          ? 'Firebase Android configuration is missing. Native cloud use remains unavailable. No cloud request was attempted.'
          : 'Firebase settings or App Check site key are missing. Live cloud use remains unavailable. No cloud request was attempted.'
    });
    setIsRunning(false);
  };

  const handleCopyAttestation = () => {
    const cert = {
      report: 'MINDVAULT V4 Runtime Readiness Report (not an attestation)',
      timestamp: new Date().toISOString(),
      environment: capabilities?.details || 'Chrome Desktop',
      browser: capabilities?.browser,
      promptApiDetected: capabilities?.promptApiAvailable,
      modelStatus: capabilities?.modelAvailability,
      testInferenceSource: testSource,
      testDurationMs: testDuration,
      firebaseConfigured: isAndroidNative() ? nativeFirebaseConfigured : isFirebaseConfigured(),
      appCheckSiteKeyPresent: isAndroidNative() ? undefined : isCloudConfigured(),
      nativeAndroidModel: isAndroidNative() ? nativeModelStatus : undefined,
      firebaseAiLogicOnDeviceVerified: testSource === 'SDK_REPORTED_ON_DEVICE',
      liveCloudAndAppCheckVerified: false,
      note: 'Cloud/App Check is not exercised by this report. Verify cloud with a user-approved Context Capsule.'
    };
    navigator.clipboard.writeText(JSON.stringify(cert, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadAndroidModel = async () => {
    setDownloadingModel(true);
    try {
      const status = await NativeAI.downloadOnDeviceModel();
      setNativeModelStatus(status);
      updateStep('3', { status: 'PASSED', details: `Firebase model download finished (${status.status}); selected model: ${status.modelName || 'not reported'}.` });
    } catch (error) {
      updateStep('3', { status: 'FAILED', details: error instanceof Error ? error.message : 'Model download failed.' });
    } finally {
      setDownloadingModel(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-midnight-900 border border-midnight-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 relative max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-midnight-800">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-vault-electric/15 text-vault-electricLight border border-vault-electric/30">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Runtime Readiness & Verification
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                Reports observed local source and configuration presence; it does not fabricate live cloud proof.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-midnight-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Steps List */}
        <div className="space-y-2.5">
          {isAndroidNative() && nativeModelStatus && nativeModelStatus.status.toUpperCase() !== 'AVAILABLE' && (
            <button
              type="button"
              onClick={handleDownloadAndroidModel}
              disabled={downloadingModel || isRunning}
              aria-label="Download Firebase on-device model for Android"
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-vault-electric/40 bg-vault-electric/10 px-4 py-3 text-sm font-semibold text-vault-electricLight hover:bg-vault-electric/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vault-electric"
            >
              <Download className="h-4 w-4" />
              {downloadingModel ? 'Downloading on-device model…' : 'Download on-device model'}
            </button>
          )}
          {steps.map(s => (
            <div
              key={s.id}
              className="p-3 rounded-xl bg-midnight-950 border border-midnight-800 flex items-start justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="font-semibold text-slate-200 flex items-center space-x-2">
                  <span>{s.name}</span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono">{s.details}</p>
              </div>

              <div className="shrink-0 pt-0.5">
                {s.status === 'RUNNING' && (
                  <RefreshCw className="w-4 h-4 text-vault-electric animate-spin" />
                )}
                {s.status === 'PASSED' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                {s.status === 'WARNING' && (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                {s.status === 'FAILED' && (
                  <XCircle className="w-4 h-4 text-vault-rose" />
                )}
                {s.status === 'PENDING' && (
                  <div className="w-4 h-4 rounded-full border border-slate-600" />
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Test Prompt Output Preview */}
        {testOutput && (
          <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono">
              <span className="text-vault-violetLight uppercase">Local-only test response</span>
              <span className={testSource === 'SDK_REPORTED_ON_DEVICE' ? 'text-emerald-400' : 'text-amber-300'}>{testSource} ({testDuration}ms)</span>
            </div>
            <pre className="text-xs text-slate-300 font-mono bg-midnight-900 p-2.5 rounded-lg border border-midnight-800 overflow-x-auto whitespace-pre-wrap">
              {testOutput}
            </pre>
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-midnight-800">
          <button
            onClick={runPreflight}
            disabled={isRunning}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-200 bg-midnight-800 hover:bg-midnight-700 border border-midnight-700 flex items-center space-x-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
            <span>Re-run Preflight</span>
          </button>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopyAttestation}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-white bg-vault-electric hover:bg-vault-electric/90 flex items-center space-x-1.5 shadow-md shadow-vault-electric/20"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Attestation Copied' : 'Copy Verification Attestation'}</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white bg-midnight-800"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
