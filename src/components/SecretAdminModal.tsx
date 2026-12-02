import React, { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';

export const ADMIN_SECRET_PASSCODE = '2109';

interface SecretAdminModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAdminPanel: () => void;
}

export const SecretAdminModal: React.FC<SecretAdminModalProps> = ({
  open,
  onClose,
  onOpenAdminPanel,
}) => {
  const [code, setCode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCode('');
      setUnlocked(false);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim() === ADMIN_SECRET_PASSCODE) {
      setError(null);
      setUnlocked(true);
    } else {
      setError('Invalid 4-digit code.');
      setCode('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-access-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#020617]/80 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm rounded-2xl bg-[#131A2A] text-[#F8FAFC] tactile-card overflow-hidden">
        <div className="px-5 py-4 bg-[#0B0F19] border-b border-[#334155] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {unlocked ? (
              <ShieldCheck className="w-4 h-4 text-[#BEF264]" />
            ) : (
              <KeyRound className="w-4 h-4 text-[#BEF264]" />
            )}
            <h2 id="secret-access-title" className="font-display font-extrabold text-sm">
              {unlocked ? 'Access Granted' : 'Restricted Access'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close access prompt"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!unlocked ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5 text-center">
                <div className="w-11 h-11 mx-auto rounded-xl bg-[#0B0F19] border border-[#334155] flex items-center justify-center text-[#BEF264]">
                  <Lock className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#F8FAFC]">Enter 4-Digit Access Code</p>
              </div>

              <div>
                <label htmlFor="secret-code-input" className="sr-only">
                  4-digit code
                </label>
                <input
                  id="secret-code-input"
                  data-testid="secret-code-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  maxLength={4}
                  placeholder="• • • •"
                  value={code}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setCode(digits);
                    if (error) setError(null);
                  }}
                  className="w-full px-4 py-3 rounded-xl border-[1.5px] border-[#475569] bg-[#0B0F19] font-mono-num text-2xl font-extrabold tracking-[0.5em] text-center text-[#BEF264] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-bold text-red-400 text-center">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={code.length < 4}
                className="w-full tactile-btn py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Verify Code
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-center">
              <div className="w-12 h-12 mx-auto rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="font-display font-extrabold text-base text-white">
                  Passcode Verified
                </p>
                <p className="text-xs text-slate-400">
                  Continue below to open the Admin Panel.
                </p>
              </div>

              <button
                type="button"
                data-testid="open-admin-panel-btn"
                onClick={onOpenAdminPanel}
                className="w-full tactile-btn py-3 px-4 rounded-xl bg-[#BEF264] text-[#111827] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Open Admin Panel
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
