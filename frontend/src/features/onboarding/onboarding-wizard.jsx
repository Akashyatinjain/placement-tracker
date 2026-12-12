'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { PageHeader } from '@/components/shared/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const STEPS = [
  { id: 1, title: 'Academic Identity', why: 'Used for campus placement eligibility checks (branch, graduation year, CGPA) and resume headers.' },
  { id: 2, title: 'Technical Skills & Stack', why: 'Powers explainable job matching, missing skill detection, and personalized 30/60/90-day career roadmaps.' },
  { id: 3, title: 'Career Preferences', why: 'Filters recommended opportunities and compares expected CTC against offers.' },
  { id: 4, title: 'Links & Regional Defaults', why: 'Connects developer profiles and displays deadlines accurately in your timezone and currency.' },
];

export function OnboardingWizard({ initialData }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const p = initialData?.profile;
  const cp = initialData?.careerPreference;
  const up = initialData?.userPreference;
  const institutions = initialData?.institutions || [];

  const [form, setForm] = useState({
    fullName: p?.fullName || initialData?.user?.name || '',
    college: p?.college || '',
    degree: p?.degree || 'B.Tech',
    department: p?.department || '',
    academicYear: p?.academicYear || 'Final Year (4th)',
    graduationYear: p?.graduationYear ? String(p.graduationYear) : '2027',
    currentCgpa: p?.currentCgpa !== null && p?.currentCgpa !== undefined ? String(p.currentCgpa) : '',
    activeBacklogs: p?.activeBacklogs !== undefined ? String(p.activeBacklogs) : '0',
    skillsText: (initialData?.skills || []).join(', '),
    languagesText: (p?.programmingLanguages || []).join(', '),
    internshipExperience: p?.internshipExperience || '',
    preferredRolesText: (cp?.preferredRoles || []).join(', ') || 'Software Development Engineer, Full-Stack Developer',
    preferredLocationsText: (cp?.preferredLocations || []).join(', ') || 'Bengaluru, Hyderabad, Remote',
    careerInterestsText: (cp?.careerInterests || []).join(', '),
    targetCompaniesText: (cp?.targetCompanies || []).join(', '),
    expectedCtc: cp?.expectedCtc ? String(cp.expectedCtc) : '',
    linkedinUrl: p?.linkedinUrl || '',
    githubUrl: p?.githubUrl || '',
    portfolioUrl: p?.portfolioUrl || '',
    timezone: up?.timezone || 'Asia/Kolkata',
    locale: up?.locale || 'en-IN',
    currency: up?.currency || 'INR',
    institutionCode: '',
    openToOnCampus: cp?.openToOnCampus ?? true,
    openToOffCampus: cp?.openToOffCampus ?? true,
  });

  function splitCsv(val) {
    return String(val || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function saveOnboarding(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const effectiveName = (form.fullName || initialData?.user?.name || '').trim();
    if (effectiveName.length < 2) {
      toast.error('Please provide your full name');
      setStep(1);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        fullName: effectiveName,
        college: form.college || null,
        degree: form.degree || null,
        department: form.department || null,
        academicYear: form.academicYear || null,
        graduationYear: form.graduationYear ? Number(form.graduationYear) : null,
        currentCgpa: form.currentCgpa ? Number(form.currentCgpa) : null,
        activeBacklogs: Number(form.activeBacklogs || 0),
        skills: splitCsv(form.skillsText),
        programmingLanguages: splitCsv(form.languagesText),
        internshipExperience: form.internshipExperience || null,
        preferredRoles: splitCsv(form.preferredRolesText),
        preferredLocations: splitCsv(form.preferredLocationsText),
        careerInterests: splitCsv(form.careerInterestsText),
        targetCompanies: splitCsv(form.targetCompaniesText),
        expectedCtc: form.expectedCtc ? Number(form.expectedCtc) : null,
        expectedCurrency: form.currency,
        linkedinUrl: form.linkedinUrl || null,
        githubUrl: form.githubUrl || null,
        portfolioUrl: form.portfolioUrl || null,
        timezone: form.timezone,
        locale: form.locale,
        currency: form.currency,
        institutionCode: form.institutionCode || null,
        openToOnCampus: form.openToOnCampus,
        openToOffCampus: form.openToOffCampus,
      };

      const res = await fetch('/api/v1/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || 'Unable to save onboarding details');
        return;
      }
      toast.success(`Profile saved (${json.data.completionPercent}% complete)`);
      if (json.data.membershipStatus === 'PENDING') toast.info('Your campus access request is awaiting administrator approval.');
      void invalidateDashboard(queryClient, 'summary', 'insights', 'profile');
      void queryClient.invalidateQueries({ queryKey: ['dashboard-opps'] });
      void queryClient.invalidateQueries({ queryKey: ['opportunities'] });
      void queryClient.invalidateQueries({ queryKey: ['campus-placements'] });
      router.push('/dashboard');
      router.refresh();
    } catch {
      toast.error('Failed to save profile');
    } finally {
      setSaving(false);
    }
  }

  const currentStepMeta = STEPS[step - 1];
  const progressValue = (step / STEPS.length) * 100;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Career & Placement Onboarding"
        description="Configure your academic details, skill profile, and defaults. Optional steps can be skipped and updated anytime."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Onboarding' }]}
      />

      <div className="mb-6 space-y-2">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Step {step} of {STEPS.length}: {currentStepMeta.title}</span>
          <span className="font-mono tabular-nums">{Math.round(progressValue)}%</span>
        </div>
        <Progress value={progressValue} />
      </div>

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-900 dark:border-indigo-900/70 dark:bg-indigo-950/40 dark:text-indigo-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
        <div>
          <span className="font-semibold">Why we ask for this: </span>
          {currentStepMeta.why}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{currentStepMeta.title}</CardTitle>
          <CardDescription>Fill out what applies to you; leave optional fields blank to complete later.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveOnboarding} className="space-y-4">
            {step === 1 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="fullName">Full name *</Label>
                  <Input id="fullName" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="college">College / University</Label>
                  <Input id="college" placeholder="e.g. National Institute of Technology, Bengaluru" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="degree">Degree</Label>
                  <Input id="degree" placeholder="B.Tech / B.E. / MCA" value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="department">Department / Branch</Label>
                  <Input id="department" placeholder="Computer Science & Engineering" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="academicYear">Academic Year</Label>
                  <Input id="academicYear" value={form.academicYear} onChange={(e) => setForm({ ...form, academicYear: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="graduationYear">Graduation Year</Label>
                  <Input id="graduationYear" type="number" value={form.graduationYear} onChange={(e) => setForm({ ...form, graduationYear: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="currentCgpa">Current CGPA (0–10)</Label>
                  <Input id="currentCgpa" type="number" step="0.01" min="0" max="10" placeholder="8.75" value={form.currentCgpa} onChange={(e) => setForm({ ...form, currentCgpa: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="instCode">Campus Institution Code (Optional)</Label>
                  <Select value={form.institutionCode || 'NONE'} onValueChange={(v) => setForm({ ...form, institutionCode: v === 'NONE' ? '' : v })}>
                    <SelectTrigger id="instCode"><SelectValue placeholder="Select institution" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Not linked / Off-campus only</SelectItem>
                      {institutions.map((inst) => (
                        <SelectItem key={inst.id} value={inst.code}>{inst.name} ({inst.code})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="skills">Technical Skills (comma-separated)</Label>
                  <Input id="skills" placeholder="React, Next.js, Node.js, PostgreSQL, Docker" value={form.skillsText} onChange={(e) => setForm({ ...form, skillsText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="langs">Programming Languages (comma-separated)</Label>
                  <Input id="langs" placeholder="JavaScript, Java, Python, SQL" value={form.languagesText} onChange={(e) => setForm({ ...form, languagesText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="internExp">Internship / Project Experience Summary (Optional)</Label>
                  <Textarea id="internExp" rows={4} placeholder="Summarize key internships or capstone impact..." value={form.internshipExperience} onChange={(e) => setForm({ ...form, internshipExperience: e.target.value })} />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="roles">Preferred Job Roles (comma-separated)</Label>
                  <Input id="roles" value={form.preferredRolesText} onChange={(e) => setForm({ ...form, preferredRolesText: e.target.value })} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="locs">Preferred Work Locations</Label>
                  <Input id="locs" value={form.preferredLocationsText} onChange={(e) => setForm({ ...form, preferredLocationsText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="interests">Career Interests</Label>
                  <Input id="interests" placeholder="Distributed Systems, FinTech, AI" value={form.careerInterestsText} onChange={(e) => setForm({ ...form, careerInterestsText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="targets">Target Companies</Label>
                  <Input id="targets" placeholder="Atlassian, Razorpay, Google" value={form.targetCompaniesText} onChange={(e) => setForm({ ...form, targetCompaniesText: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ctc">Expected Annual CTC ({form.currency})</Label>
                  <Input id="ctc" type="number" placeholder="1800000" value={form.expectedCtc} onChange={(e) => setForm({ ...form, expectedCtc: e.target.value })} />
                </div>
                <div className="flex flex-col justify-end gap-2 text-xs">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.openToOnCampus} onChange={(e) => setForm({ ...form, openToOnCampus: e.target.checked })} />
                    Open to On-Campus Placement Drives
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.openToOffCampus} onChange={(e) => setForm({ ...form, openToOffCampus: e.target.checked })} />
                    Open to Off-Campus Opportunities
                  </label>
                </div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="linkedin">LinkedIn Profile URL (Optional)</Label>
                  <Input id="linkedin" type="url" placeholder="https://linkedin.com/in/username" value={form.linkedinUrl} onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="github">GitHub Profile URL (Optional)</Label>
                  <Input id="github" type="url" placeholder="https://github.com/username" value={form.githubUrl} onChange={(e) => setForm({ ...form, githubUrl: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="portfolio">Portfolio Website (Optional)</Label>
                  <Input id="portfolio" type="url" placeholder="https://yourdomain.dev" value={form.portfolioUrl} onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="timezone">Default Timezone</Label>
                  <Select value={form.timezone} onValueChange={(v) => setForm({ ...form, timezone: v })}>
                    <SelectTrigger id="timezone"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                      <SelectItem value="UTC">UTC</SelectItem>
                      <SelectItem value="America/New_York">America/New_York (EST/EDT)</SelectItem>
                      <SelectItem value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</SelectItem>
                      <SelectItem value="Europe/London">Europe/London (GMT/BST)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="currency">Default Currency</Label>
                  <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                    <SelectTrigger id="currency"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INR">INR (₹)</SelectItem>
                      <SelectItem value="USD">USD ($)</SelectItem>
                      <SelectItem value="EUR">EUR (€)</SelectItem>
                      <SelectItem value="GBP">GBP (£)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {step > 1 ? (
                  <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                    <ArrowLeft className="h-4 w-4" /> Back
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" disabled={saving} onClick={saveOnboarding}>
                    Skip remaining & finish
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {step < STEPS.length ? (
                  <>
                    <Button type="button" variant="ghost" onClick={() => setStep((s) => s + 1)}>
                      Skip step
                    </Button>
                    <Button type="button" onClick={() => setStep((s) => s + 1)}>
                      Continue <ArrowRight className="h-4 w-4" />
                    </Button>
                  </>
                ) : (
                  <Button type="submit" disabled={saving}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Save & Enter Dashboard
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
