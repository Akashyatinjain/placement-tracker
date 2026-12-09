'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, ShieldAlert } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function TwoFactorInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isStepUp = searchParams.get('stepup') === '1';

  const [code, setCode] = useState('');
  const [useBackup, setUseBackup] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleVerify(e) {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    try {
      if (isStepUp) {
        const res = await fetch('/api/v1/auth/mfa/step-up', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: code.trim(), isBackupCode: useBackup }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          toast.error(json?.error?.message || 'Verification failed');
          return;
        }
      } else if (useBackup) {
        const res = await authClient.twoFactor.verifyBackupCode({ code: code.trim() });
        if (res?.error) {
          toast.error(res.error.message || 'Invalid backup code');
          return;
        }
      } else {
        const res = await authClient.twoFactor.verifyTotp({ code: code.trim() });
        if (res?.error) {
          toast.error(res.error.message || 'Invalid authenticator code');
          return;
        }
      }

      toast.success('Two-factor authentication verified');
      router.push(sanitizeRedirectPath(searchParams.get('next')));
      router.refresh();
    } catch {
      toast.error('Unable to verify code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight">Two-Factor Verification</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {useBackup
              ? 'Enter one of your single-use recovery codes.'
              : 'Enter the 6-digit code from your authenticator app.'}
          </p>
        </div>
      </div>

      <form onSubmit={handleVerify} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="mfa-code">{useBackup ? 'Recovery Code' : '6-digit TOTP Code'}</Label>
          <Input
            id="mfa-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={useBackup ? 'xxxx-xxxx' : '000000'}
            autoFocus
            className="font-mono tracking-widest"
          />
        </div>

        <Button type="submit" className="w-full" disabled={loading || code.trim().length < 6}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Verify & Continue
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          setUseBackup((v) => !v);
          setCode('');
        }}
        className="w-full text-center text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
      >
        {useBackup ? 'Use authenticator TOTP code instead' : 'Lost access to your authenticator? Use a recovery code'}
      </button>
    </div>
  );
}

export default function TwoFactorPage() {
  return (
    <Suspense fallback={<div className="py-6 text-center text-sm text-slate-500">Loading verification...</div>}>
      <TwoFactorInner />
    </Suspense>
  );
}
