'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Loader2, MailCheck } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { useTurnstile } from '@/components/shared/turnstile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const turnstile = useTurnstile();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!turnstile.ready) return;
    setLoading(true);
    try {
      const result = await authClient.requestPasswordReset({
        email,
        redirectTo: '/reset-password',
      }, turnstile.requestOptions);
      if (result.error) {
        toast.error(result.error.message || 'Unable to process reset request');
        return;
      }
      setSent(true);
      toast.success('If an account exists for that email, a reset link was dispatched.');
    } catch {
      toast.error('Unable to process reset request right now');
    } finally {
      turnstile.reset();
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Reset password</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Enter your email to receive an expiring, single-use reset link.
        </p>
      </div>

      {sent ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0" />
            <p>If an account matches <strong>{email}</strong>, a reset link has been sent.</p>
          </div>
          <Button variant="outline" className="w-full" asChild>
            <Link href="/sign-in">Back to Sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reset-email">Email address</Label>
            <Input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@college.edu"
            />
          </div>
          {turnstile.widget}
          <Button type="submit" className="w-full" disabled={loading || !turnstile.ready}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Send Reset Link
          </Button>
          <p className="text-center text-sm text-slate-600 dark:text-slate-400">
            <Link href="/sign-in" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
