'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchApiData } from '@/lib/api-query';
import { toast } from 'sonner';
import { KeyRound, Laptop, Link2, LogOut, ShieldCheck, Smartphone, Trash2 } from 'lucide-react';
import { authClient } from '@/lib/auth-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/shared/page-header';
import { formatDateTime } from '@placepilot/backend/utils/format';

export default function SecuritySettingsPage() {
  const queryClient = useQueryClient();
  const [mfaPassword, setMfaPassword] = useState('');
  const [totpQrDataUrl, setTotpQrDataUrl] = useState('');
  const [backupCodes, setBackupCodes] = useState([]);
  const [totpCode, setTotpCode] = useState('');
  const [passkeyName, setPasskeyName] = useState('Laptop Passkey');

  const secQuery = useQuery({
    queryKey: ['security-overview'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/auth/sessions', { signal }),
    staleTime: 15_000,
  });

  async function startTotpSetup(e) {
    e.preventDefault();
    const res = await authClient.twoFactor.enable({ password: mfaPassword || undefined });
    if (res?.error) {
      toast.error(res.error.message || 'Unable to start 2FA setup');
      return;
    }
    const uri = res?.data?.totpURI;
    if (uri) {
      const { default: QRCode } = await import('qrcode');
      const qr = await QRCode.toDataURL(uri);
      setTotpQrDataUrl(qr);
    }
    setBackupCodes(res?.data?.backupCodes || []);
    toast.success('Scan the QR code in your authenticator app and verify with a 6-digit code');
  }

  async function verifyAndActivateTotp(e) {
    e.preventDefault();
    const res = await authClient.twoFactor.verifyTotp({ code: totpCode.trim() });
    if (res?.error) {
      toast.error(res.error.message || 'Invalid code');
      return;
    }
    // Also mark current session MFA-verified via step-up endpoint
    await fetch('/api/v1/auth/mfa/step-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: totpCode.trim() }),
    }).catch(() => {});

    setTotpQrDataUrl('');
    setTotpCode('');
    toast.success('Two-factor authentication is now active');
    queryClient.invalidateQueries({ queryKey: ['security-overview'] });
  }

  async function disableTotp() {
    const res = await authClient.twoFactor.disable({ password: mfaPassword || undefined });
    if (res?.error) {
      toast.error(res.error.message || 'Enter your password above to disable 2FA');
      return;
    }
    toast.success('Two-factor authentication disabled');
    queryClient.invalidateQueries({ queryKey: ['security-overview'] });
  }

  async function addPasskey() {
    const res = await authClient.passkey.addPasskey({ name: passkeyName });
    if (res?.error) {
      toast.error(res.error.message || 'Passkey registration failed or cancelled');
      return;
    }
    toast.success('Passkey registered');
    queryClient.invalidateQueries({ queryKey: ['security-overview'] });
  }

  async function revokeOtherSessions() {
    const res = await fetch('/api/v1/auth/sessions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REVOKE_OTHER_SESSIONS' }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || 'Requires recent sign-in');
      return;
    }
    toast.success(`Logged out ${json.data.revokedCount} other session(s)`);
    queryClient.invalidateQueries({ queryKey: ['security-overview'] });
  }

  async function revokeSingleSession(sessionId) {
    const res = await fetch('/api/v1/auth/sessions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'REVOKE_SESSION', sessionId }),
    });
    if (res.ok) {
      toast.success('Session revoked');
      queryClient.invalidateQueries({ queryKey: ['security-overview'] });
    }
  }

  async function unlinkAccount(accountId) {
    const res = await fetch('/api/v1/auth/sessions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'UNLINK_ACCOUNT', accountId }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message || 'Cannot unlink account');
      return;
    }
    toast.success(`Unlinked ${json.data.unlinked}`);
    queryClient.invalidateQueries({ queryKey: ['security-overview'] });
  }

  async function linkSocialProvider(provider) {
    const res = await authClient.linkSocial({ provider, callbackURL: '/settings/security' });
    if (res?.error) toast.error(`${provider} OAuth is not configured in environment variables`);
  }

  const data = secQuery.data;

  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6 overflow-x-hidden">
      <PageHeader
        title="Security, MFA & Session Management"
        description="Manage TOTP 2FA, WebAuthn passkeys, explicit account linking, active devices, and security activity logs."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Security' }]}
      />

      {/* Two-Factor Authentication */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-indigo-600" /> Two-Factor Authentication (TOTP)</CardTitle>
              <CardDescription>Enforced across password, OAuth, and magic-link logins</CardDescription>
            </div>
            <Badge variant={data?.twoFactorEnabled ? 'success' : 'secondary'}>
              {data?.twoFactorEnabled ? 'Enabled' : 'Disabled'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 flex-1 min-w-[220px]">
              <Label>Current Password (if using email/password login)</Label>
              <Input type="password" placeholder="Enter password to confirm" value={mfaPassword} onChange={(e) => setMfaPassword(e.target.value)} />
            </div>
            {!data?.twoFactorEnabled ? (
              <Button onClick={startTotpSetup}>Enable 2FA Authenticator</Button>
            ) : (
              <Button variant="destructive" onClick={disableTotp}>Disable 2FA</Button>
            )}
          </div>

          {totpQrDataUrl ? (
            <div className="grid gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2">
              <div className="flex flex-col items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={totpQrDataUrl} alt="TOTP Authenticator QR Code" className="h-44 w-44 rounded-lg border bg-white p-2" />
                <p className="text-xs text-slate-500">Scan with Google Authenticator, 1Password, or Authy</p>
              </div>
              <div className="space-y-3">
                <form onSubmit={verifyAndActivateTotp} className="space-y-2">
                  <Label>Enter 6-digit verification code</Label>
                  <div className="flex gap-2">
                    <Input value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="123456" className="font-mono" />
                    <Button type="submit">Verify</Button>
                  </div>
                </form>
                {backupCodes.length > 0 ? (
                  <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">
                    <p className="mb-1 font-semibold">Save these single-use recovery codes safely:</p>
                    <div className="grid grid-cols-2 gap-1 font-mono">{backupCodes.map((c) => <span key={c}>{c}</span>)}</div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Passkeys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-4 w-4 text-indigo-600" /> WebAuthn Passkeys</CardTitle>
          <CardDescription>Hardware-backed biometric or security-key authentication</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={passkeyName} onChange={(e) => setPasskeyName(e.target.value)} placeholder="Passkey label" className="w-full sm:max-w-xs" />
            <Button variant="outline" onClick={addPasskey}>Register New Passkey</Button>
          </div>
          {(data?.passkeys || []).map((pk) => (
            <div key={pk.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
              <span className="font-medium">{pk.name || 'Passkey'} ({pk.deviceType})</span>
              <Badge variant="outline">{pk.backedUp ? 'Synced' : 'Device-bound'}</Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Explicit Account Linking */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Link2 className="h-4 w-4 text-indigo-600" /> Linked Identity Providers</CardTitle>
          <CardDescription>Explicitly link verified providers while signed in; last remaining auth method cannot be removed</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2">
            {(data?.accounts || []).map((acc) => (
              <div key={acc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                <div className="min-w-0">
                  <span className="font-semibold capitalize">{acc.providerId}</span>
                  <span className="ml-2 text-slate-500">Connected {formatDateTime(acc.createdAt)}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => unlinkAccount(acc.id)} className="text-rose-600">
                  <Trash2 className="h-3.5 w-3.5" /> Unlink
                </Button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {['google', 'github', 'linkedin', 'microsoft'].map((prov) => (
              <Button key={prov} variant="outline" size="sm" className="capitalize" onClick={() => linkSocialProvider(prov)}>
                Connect {prov}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2"><Laptop className="h-4 w-4 text-indigo-600" /> Active Devices & Sessions</CardTitle>
            <CardDescription>Revoke unrecognized browsers or log out all other devices</CardDescription>
          </div>
          <Button variant="outline" size="sm" className="w-fit shrink-0" onClick={revokeOtherSessions}>
            <LogOut className="h-4 w-4" /> Logout Other Devices
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {(data?.sessions || []).map((s) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-semibold">{s.ipAddress || 'Local Session'}</span>
                  {s.id === data.currentSessionId ? <Badge variant="success">Current Session</Badge> : null}
                </div>
                <p className="mt-0.5 truncate text-slate-500">{s.userAgent || 'Unknown browser'}</p>
              </div>
              {s.id !== data.currentSessionId ? (
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => revokeSingleSession(s.id)}>Revoke</Button>
              ) : null}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Security Event Log */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-indigo-600" /> Recent Login & Security Events</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {(data?.securityEvents || []).map((ev) => (
            <div key={ev.id} className="flex flex-col gap-1 border-b border-slate-100 py-2 last:border-0 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge variant={ev.severity === 'WARNING' ? 'warning' : 'outline'} className="shrink-0">{ev.eventType}</Badge>
                <span className="break-all text-slate-500">{ev.ipAddress || ''}</span>
              </div>
              <span className="shrink-0 font-mono text-slate-400">{formatDateTime(ev.createdAt, 'Asia/Kolkata', 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
