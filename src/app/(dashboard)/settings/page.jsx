'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import { Download, Save, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';

export default function SettingsPage() {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [locale, setLocale] = useState('en-IN');
  const [currency, setCurrency] = useState('INR');
  const [themePref, setThemePref] = useState('system');
  const [aiDataConsent, setAiDataConsent] = useState(false);

  useEffect(() => {
    fetch('/api/v1/settings')
      .then((r) => r.json())
      .then((json) => {
        if (json?.data?.user) setName(json.data.user.name || '');
        if (json?.data?.preference) {
          setTimezone(json.data.preference.timezone || 'Asia/Kolkata');
          setLocale(json.data.preference.locale || 'en-IN');
          setCurrency(json.data.preference.currency || 'INR');
          setThemePref(json.data.preference.theme || 'system');
          setAiDataConsent(Boolean(json.data.preference.aiDataConsent));
        }
      })
      .catch(() => {});
  }, []);

  async function saveSettings(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, timezone, locale, currency, theme: themePref, aiDataConsent }),
    });
    if (res.ok) {
      setTheme(themePref);
      toast.success('Preferences saved');
    } else {
      toast.error('Failed to update settings');
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Permanently delete your PlacePilot AI account and all stored records?')) return;
    const res = await fetch('/api/v1/settings', { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Account deletion requires recent authentication within the last 15 minutes.');
      return;
    }
    toast.success('Account deleted permanently');
    router.push('/');
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Account & Localization Settings"
        description="Configure timezone, currency, theme, AI document consent, and data export."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Settings' }]}
      />

      <Card>
        <CardHeader><CardTitle>General & Regional Preferences</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={saveSettings} className="space-y-4">
            <div className="space-y-1">
              <Label>Display Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>Timezone</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">Asia/Kolkata</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                    <SelectItem value="America/New_York">America/New_York</SelectItem>
                    <SelectItem value="Europe/London">Europe/London</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <Select value={currency} onValueChange={setCurrency}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Theme</Label>
                <Select value={themePref} onValueChange={setThemePref}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="system">System</SelectItem>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-sm font-semibold">AI Sensitive Document Context Consent</p>
                <p className="text-xs text-slate-500">Allow AI Career Assistant to reference your default resume text when explicitly opted in</p>
              </div>
              <Switch checked={aiDataConsent} onCheckedChange={setAiDataConsent} />
            </div>

            <Button type="submit"><Save className="h-4 w-4" /> Save Changes</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data Portability & Account Deletion</CardTitle>
          <CardDescription>Download your full JSON archive or permanently remove your account</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" asChild>
            <a href="/api/v1/settings?export=json" download><Download className="h-4 w-4" /> Export Personal Data (JSON)</a>
          </Button>
          <Button variant="destructive" onClick={deleteAccount}>
            <Trash2 className="h-4 w-4" /> Delete Account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
