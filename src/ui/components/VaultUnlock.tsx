import React, { useState } from 'react';
import { Lock, KeyRound, Shield, ShieldAlert, CheckCircle2, Copy, Eye, EyeOff } from 'lucide-react';
import { generateRecoveryPhrase } from '../../crypto/recovery';
import type { VaultMetadata } from '../../types';

interface VaultUnlockProps {
  hasExistingVault: boolean;
  metadata: VaultMetadata | null;
  onUnlock: (passphrase: string) => Promise<boolean>;
  onInitialize: (passphrase: string, recoveryPhrase: string) => Promise<void>;
}

export const VaultUnlock: React.FC<VaultUnlockProps> = ({
  hasExistingVault,
  onUnlock,
  onInitialize,
}) => {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(!hasExistingVault);
  const [generatedPhrase, setGeneratedPhrase] = useState<string | null>(null);
  const [hasBackedUpPhrase, setHasBackedUpPhrase] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleStartInitialization = () => {
    const phrase = generateRecoveryPhrase();
    setGeneratedPhrase(phrase);
    setIsInitializing(true);
  };

  const handleCopyPhrase = () => {
    if (generatedPhrase) {
      navigator.clipboard.writeText(generatedPhrase);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isInitializing) {
      if (passphrase.length < 8) {
        setError('Passphrase must be at least 8 characters.');
        return;
      }
      if (passphrase !== confirmPassphrase) {
        setError('Passphrases do not match.');
        return;
      }
      if (!generatedPhrase) {
        setError('Recovery phrase was not generated.');
        return;
      }
      if (!hasBackedUpPhrase) {
        setError('Please confirm you have saved your 12-word recovery phrase.');
        return;
      }

      setIsProcessing(true);
      try {
        await onInitialize(passphrase, generatedPhrase);
      } catch (err: any) {
        setError(err.message || 'Vault initialization failed.');
      } finally {
        setIsProcessing(false);
      }
    } else {
      if (!passphrase) {
        setError('Please enter your vault passphrase.');
        return;
      }

      setIsProcessing(true);
      try {
        const success = await onUnlock(passphrase);
        if (!success) {
          setError('Incorrect passphrase. Cryptographic authentication failed.');
        }
      } catch (err: any) {
        setError(err.message || 'Unlock error.');
      } finally {
        setIsProcessing(false);
      }
    }
  };

  return (
    <div className="vault-auth-stage relative isolate min-h-[80vh] flex items-center justify-center overflow-hidden p-4">
      <div className="vault-auth-atmosphere pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="vault-auth-orb vault-auth-orb-one" />
        <div className="vault-auth-orb vault-auth-orb-two" />
        <div className="vault-auth-grid absolute inset-0" />
        <div className="vault-auth-dots absolute inset-0" />
      </div>
      <div className="vault-auth-brandline absolute left-6 top-6 sm:left-10 sm:top-8" aria-hidden="true">
        <Shield className="h-5 w-5" strokeWidth={1.8} />
        <span>MINDVAULT</span>
      </div>
      <Shield className="vault-auth-watermark absolute left-1/2 top-1/2" strokeWidth={0.8} aria-hidden="true" />
      <div className="vault-auth-motto absolute bottom-7 left-1/2" aria-hidden="true">
        <span>CAPTURE</span><i /> <span>CONNECT</span><i /> <span>REMEMBER</span><i /> <span>REVISIT</span>
      </div>

      <div className="vault-auth-card z-10 max-w-md w-full bg-midnight-900 border border-midnight-800 rounded-2xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        {/* Ambient Top Glow */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-vault-violet via-vault-electric to-vault-violetLight" />

        <div className="flex flex-col items-center text-center mb-6">
          <div className="vault-emblem-wrap mb-4" aria-hidden="true">
            <span className="vault-emblem-orbit vault-emblem-orbit-one" />
            <span className="vault-emblem-orbit vault-emblem-orbit-two" />
            <div className="vault-emblem-core w-14 h-14 rounded-2xl bg-midnight-800 border border-midnight-700 flex items-center justify-center text-vault-violetLight shadow-inner">
              <Lock className="vault-lock-icon w-7 h-7" />
            </div>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isInitializing ? 'Initialize Encrypted Memory Vault' : 'Unlock Your Memory Vault'}
          </h2>
          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            {isInitializing
              ? 'Your memories will be secured using envelope AES-256-GCM encryption with Argon2id key derivation. Plaintext never touches persistent disk.'
              : 'Enter your master passphrase to derive the session Key-Encryption Key and unlock your private memory index.'}
          </p>
        </div>

        {error && (
          <div className="mb-5 p-3 rounded-xl bg-vault-rose/10 border border-vault-rose/30 flex items-start space-x-2 text-vault-rose text-xs">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Master Passphrase
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={passphrase}
                onChange={e => setPassphrase(e.target.value)}
                placeholder="Enter strong passphrase..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-950 border border-midnight-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet focus:ring-1 focus:ring-vault-violet font-mono"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {isInitializing && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Confirm Master Passphrase
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassphrase}
                  onChange={e => setConfirmPassphrase(e.target.value)}
                  placeholder="Re-enter master passphrase..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-midnight-950 border border-midnight-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-vault-violet font-mono"
                  required
                />
              </div>

              {/* Recovery Phrase Box */}
              {generatedPhrase ? (
                <div className="p-3.5 rounded-xl bg-midnight-950 border border-midnight-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-vault-violetLight uppercase tracking-wider flex items-center space-x-1">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>12-Word Offline Recovery Seed</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPhrase}
                      className="text-[11px] text-slate-400 hover:text-white flex items-center space-x-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="p-2.5 rounded-lg bg-midnight-900 border border-midnight-800 font-mono text-xs text-slate-200 select-all leading-relaxed">
                    {generatedPhrase}
                  </div>
                  <label className="flex items-center space-x-2 text-xs text-slate-400 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={hasBackedUpPhrase}
                      onChange={e => setHasBackedUpPhrase(e.target.checked)}
                      className="rounded border-midnight-700 bg-midnight-900 text-vault-violet focus:ring-0"
                    />
                    <span>I have written down or backed up this recovery phrase safely offline.</span>
                  </label>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleStartInitialization}
                  className="w-full py-2 px-3 rounded-xl border border-dashed border-midnight-700 text-xs text-slate-400 hover:text-slate-200 hover:border-slate-500 transition-colors"
                >
                  Generate 12-Word Recovery Seed
                </button>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={isProcessing}
            className="w-full py-3 px-4 rounded-xl font-medium text-sm text-white bg-gradient-to-r from-vault-violet to-vault-electric hover:opacity-90 active:scale-[0.99] transition-all shadow-lg shadow-vault-violet/25 flex items-center justify-center space-x-2 disabled:opacity-50"
          >
            {isProcessing ? (
              <span className="font-mono text-xs">Deriving Argon2id KEK...</span>
            ) : isInitializing ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Initialize Secure Vault</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>Unlock Memory Vault</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-5 text-center text-[11px] text-slate-500">
          {isInitializing ? (
            <button
              onClick={() => setIsInitializing(false)}
              className="hover:text-slate-300 underline"
            >
              Already initialized? Switch to unlock
            </button>
          ) : (
            <button
              onClick={() => {
                handleStartInitialization();
              }}
              className="hover:text-slate-300 underline"
            >
              Need to create a new vault? Click here
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
