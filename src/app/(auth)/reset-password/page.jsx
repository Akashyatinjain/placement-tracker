'use client';

import { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!token) {
      toast.error('Missing or invalid reset token');
      return;
    }
    if (password.length < 8 || password !== confirm) {
      toast.error('Passwords must match and be at least 8 characters');
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (res?.error) {
        toast.error(res.error.message || 'Reset link expired or invalid');
        return;
      }
      toast.success('Password updated and previous sessions revoked. Please sign in.');
      router.push('/sign-in');
    } catch {
      toast.error('Failed to reset password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Choose a new password</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          All active sessions will be invalidated after resetting your password.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="new-pw">New Password</Label>
          <Input id="new-pw" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="conf-pw">Confirm New Password</Label>
          <Input id="conf-pw" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Update Password
        </Button>
      </form>

      <p className="text-center text-sm text-slate-500">
        <Link href="/sign-in" className="text-indigo-600 hover:underline">Return to Sign in</Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="py-6 text-center text-sm text-slate-500">Loading...</div>}>
      <ResetPasswordInner />
    </Suspense>
  );
}
