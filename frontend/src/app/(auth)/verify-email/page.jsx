'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { CheckCircle2, Mail } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  async function resendVerification(e) {
    e.preventDefault();
    if (!email) return;
    const res = await authClient.sendVerificationEmail({
      email,
      callbackURL: '/dashboard',
    });
    if (res?.error) {
      toast.error(res.error.message || 'Could not send verification email');
      return;
    }
    setSent(true);
    toast.success('Verification email dispatched');
  }

  return (
    <div className="space-y-5 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
        {sent ? <CheckCircle2 className="h-6 w-6 text-emerald-600" /> : <Mail className="h-6 w-6" />}
      </div>
      <div>
        <h1 className="font-display text-2xl font-bold">Verify your email</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Need a fresh single-use verification link? Enter your account email below.
        </p>
      </div>
      <form onSubmit={resendVerification} className="space-y-3 text-left">
        <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@college.edu" />
        <Button type="submit" className="w-full">Send Verification Link</Button>
      </form>
      <Link href="/sign-in" className="block text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
        Back to Sign in
      </Link>
    </div>
  );
}
