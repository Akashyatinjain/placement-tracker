'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { signUpSchema } from '@/lib/email-auth';
import { useTurnstile } from '@/components/shared/turnstile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SignUpForm({ submitError }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const turnstile = useTurnstile();

  const form = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  async function onSubmit(values) {
    if (!turnstile.ready) return;
    setSubmitting(true);
    try {
      const res = await authClient.signUp.email({
        name: values.name,
        email: values.email,
        password: values.password,
        callbackURL: '/onboarding',
      }, turnstile.requestOptions);
      if (res?.error) {
        toast.error(res.error.message || 'Unable to create account');
        return;
      }
      if (res.data?.token) {
        toast.success('Account created! Let us customize your career workspace.');
        router.push('/onboarding');
      } else {
        toast.success('Check your inbox for a verification link.');
        router.push('/verify-email');
      }
    } catch {
      toast.error('Registration failed. Please try again.');
    } finally {
      turnstile.reset();
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Create your account</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Start tracking applications, DSA prep, and resumes securely.
        </p>
      </div>

      <form action="/api/auth/form/sign-up" method="post" onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {submitError && <p role="alert" className="text-sm text-rose-600">{submitError}</p>}
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" autoComplete="name" placeholder="Aarav Sharma" {...form.register('name')} />
          {form.formState.errors.name ? (
            <p className="text-xs text-rose-600">{form.formState.errors.name.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email address</Label>
          <Input id="email" type="email" autoComplete="email" placeholder="you@college.edu" {...form.register('email')} />
          {form.formState.errors.email ? (
            <p className="text-xs text-rose-600">{form.formState.errors.email.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete="new-password" placeholder="Min 8 chars, 1 uppercase, 1 number" {...form.register('password')} />
          {form.formState.errors.password ? (
            <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input id="confirmPassword" type="password" autoComplete="new-password" placeholder="Re-enter password" {...form.register('confirmPassword')} />
          {form.formState.errors.confirmPassword ? (
            <p className="text-xs text-rose-600">{form.formState.errors.confirmPassword.message}</p>
          ) : null}
        </div>

        {turnstile.widget}
        <Button type="submit" className="w-full" disabled={submitting || !turnstile.ready}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Create Account
        </Button>
      </form>

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        Already have an account?{' '}
        <Link href="/sign-in" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Sign in
        </Link>
      </p>
    </div>
  );
}
