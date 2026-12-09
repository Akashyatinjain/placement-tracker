'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { KeyRound, Loader2, Mail, Sparkles } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { sanitizeRedirectPath } from '@placepilot/backend/utils/sanitize';
import { useTurnstile } from '@/components/shared/turnstile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const passwordLoginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  rememberMe: z.boolean().default(true),
});

const magicSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

function SignInInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = sanitizeRedirectPath(searchParams.get('next'));
  const [loadingProvider, setLoadingProvider] = useState(null);
  const [magicSent, setMagicSent] = useState(false);
  const turnstile = useTurnstile();

  const form = useForm({
    resolver: zodResolver(passwordLoginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  const magicForm = useForm({
    resolver: zodResolver(magicSchema),
    defaultValues: { email: '' },
  });

  async function onPasswordSubmit(values) {
    if (!turnstile.ready) return;
    setLoadingProvider('password');
    try {
      const res = await authClient.signIn.email({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe,
      }, turnstile.requestOptions);

      if (res?.error) {
        toast.error(res.error.message || 'Invalid credentials');
        return;
      }

      if (res?.data?.twoFactorRedirect) {
        router.push(`/two-factor?next=${encodeURIComponent(nextUrl)}`);
        return;
      }

      toast.success('Welcome back to PlacePilot AI');
      router.push(nextUrl);
      router.refresh();
    } catch {
      toast.error('Unable to sign in right now. Please try again.');
    } finally {
      turnstile.reset();
      setLoadingProvider(null);
    }
  }

  async function onMagicSubmit(values) {
    if (!turnstile.ready) return;
    setLoadingProvider('magic');
    try {
      const res = await authClient.signIn.magicLink({
        email: values.email,
        callbackURL: nextUrl,
      }, turnstile.requestOptions);
      if (res?.error) {
        toast.error(res.error.message || 'Could not send magic link');
        return;
      }
      setMagicSent(true);
      toast.success('Magic sign-in link sent! Check your inbox or dev logs.');
    } catch {
      toast.error('Failed to dispatch magic link');
    } finally {
      turnstile.reset();
      setLoadingProvider(null);
    }
  }

  async function handlePasskeySignIn() {
    setLoadingProvider('passkey');
    try {
      const res = await authClient.signIn.passkey();
      if (res?.error) {
        toast.error(res.error.message || 'Passkey verification failed');
        return;
      }
      toast.success('Signed in with passkey');
      router.push(nextUrl);
      router.refresh();
    } catch {
      toast.error('Passkey sign-in was cancelled or unavailable');
    } finally {
      setLoadingProvider(null);
    }
  }

  async function handleSocialSignIn(provider) {
    setLoadingProvider(provider);
    try {
      const res = await authClient.signIn.social({
        provider,
        callbackURL: nextUrl,
      });
      if (res?.error) {
        toast.error(`${provider} login is not configured in this environment.`);
      }
    } catch {
      toast.error(`${provider} OAuth provider is unavailable right now.`);
    } finally {
      setLoadingProvider(null);
    }
  }

  function fillDemoCredentials(email) {
    form.setValue('email', email);
    form.setValue('password', 'PlacePilot@2026!');
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Access your placement tracker, resumes, and interview prep.
        </p>
      </div>

      {turnstile.widget}
      <Tabs defaultValue="password">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="password">Password</TabsTrigger>
          <TabsTrigger value="magic">Magic Link</TabsTrigger>
        </TabsList>

        <TabsContent value="password">
          <form onSubmit={form.handleSubmit(onPasswordSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input id="email" type="email" placeholder="you@college.edu" {...form.register('email')} />
              {form.formState.errors.email ? (
                <p className="text-xs text-rose-600">{form.formState.errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/forgot-password" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
                  Forgot password?
                </Link>
              </div>
              <Input id="password" type="password" placeholder="••••••••" {...form.register('password')} />
              {form.formState.errors.password ? (
                <p className="text-xs text-rose-600">{form.formState.errors.password.message}</p>
              ) : null}
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" className="rounded border-slate-300" {...form.register('rememberMe')} />
              Keep me signed in on this device
            </label>

            <Button type="submit" className="w-full" disabled={loadingProvider !== null || !turnstile.ready}>
              {loadingProvider === 'password' ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Sign in with Email
            </Button>
          </form>
        </TabsContent>

        <TabsContent value="magic">
          {magicSent ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200">
              We dispatched a single-use sign-in link to your email address. Check your inbox (or server console in local dev).
            </div>
          ) : (
            <form onSubmit={magicForm.handleSubmit(onMagicSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="magic-email">Email address</Label>
                <Input id="magic-email" type="email" placeholder="you@college.edu" {...magicForm.register('email')} />
                {magicForm.formState.errors.email ? (
                  <p className="text-xs text-rose-600">{magicForm.formState.errors.email.message}</p>
                ) : null}
              </div>
              <Button type="submit" className="w-full" disabled={loadingProvider !== null || !turnstile.ready}>
                {loadingProvider === 'magic' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                Send Magic Link
              </Button>
            </form>
          )}
        </TabsContent>
      </Tabs>

      <div className="space-y-2.5">
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={loadingProvider !== null}
          onClick={handlePasskeySignIn}
        >
          <KeyRound className="h-4 w-4" />
          Sign in with Passkey
        </Button>

        <div className="grid grid-cols-2 gap-2">
          {['google', 'github', 'linkedin', 'microsoft'].map((provider) => (
            <Button
              key={provider}
              type="button"
              variant="outline"
              size="sm"
              className="capitalize"
              disabled={loadingProvider !== null}
              onClick={() => handleSocialSignIn(provider)}
            >
              {provider}
            </Button>
          ))}
        </div>
      </div>

      {process.env.NODE_ENV !== 'production' ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
          <p className="mb-1.5 flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            Development Quick-Fill Accounts
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => fillDemoCredentials('student@placepilot.dev')} className="rounded border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
              Student
            </button>
            <button type="button" onClick={() => fillDemoCredentials('coordinator@placepilot.dev')} className="rounded border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
              Coordinator
            </button>
            <button type="button" onClick={() => fillDemoCredentials('admin@placepilot.dev')} className="rounded border border-slate-200 bg-white px-2 py-1 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900">
              Admin
            </button>
          </div>
        </div>
      ) : null}

      <p className="text-center text-sm text-slate-600 dark:text-slate-400">
        New to PlacePilot AI?{' '}
        <Link href="/sign-up" className="font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          Create an account
        </Link>
      </p>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="py-8 text-center text-sm text-slate-500">Loading sign-in...</div>}>
      <SignInInner />
    </Suspense>
  );
}
