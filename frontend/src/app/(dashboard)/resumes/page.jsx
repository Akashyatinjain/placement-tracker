'use client';

import { invalidateDashboard } from '@/features/dashboard/dashboard-queries';
import { fetchApiData } from '@/lib/api-query';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Download, FileText, Plus, Printer, Sparkles, Star, Trash2, Upload } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Skeleton } from '@/components/ui/skeleton';

export default function ResumesPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [activeResumeId, setActiveResumeId] = useState(null);
  const [jobDescInput, setJobDescInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);

  const [builderForm, setBuilderForm] = useState({
    title: 'Software Engineer Resume v1',
    targetRole: 'Full-Stack Developer',
    template: 'classic-ats',
    isDefault: true,
    fullName: '',
    summary: '',
    skillsText: 'JavaScript, React, Next.js, Node.js, PostgreSQL, Docker',
    educationText: 'B.Tech in Computer Science (2023–2027) • CGPA: 8.75',
    experienceText: 'Software Engineering Intern — FinStack Labs (Summer 2026): Built idempotent webhook queue reducing duplicate events by 94%.',
    projectsText: 'PlacePilot AI — Next.js, Prisma, PostgreSQL placement operating system with RBAC and durable reminders.',
  });

  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadRole, setUploadRole] = useState('');
  const [uploadFile, setUploadFile] = useState(null);

  const resumesQuery = useQuery({
    queryKey: ['resumes'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/resumes?view=workspace', { signal }),
  });

  const resumes = resumesQuery.data || [];
  const activeResume = resumes.find((r) => r.id === activeResumeId) || resumes[0] || null;

  async function handleCreateBuilderResume(e) {
    e.preventDefault();
    const structuredData = {
      fullName: builderForm.fullName,
      summary: builderForm.summary,
      skills: builderForm.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      education: [{ degree: builderForm.educationText, institution: '' }],
      experience: builderForm.experienceText ? [{ role: builderForm.experienceText, company: '' }] : [],
      projects: builderForm.projectsText ? [{ title: builderForm.projectsText }] : [],
    };
    const plainText = [
      builderForm.fullName,
      builderForm.summary,
      `Skills: ${builderForm.skillsText}`,
      `Education: ${builderForm.educationText}`,
      `Experience: ${builderForm.experienceText}`,
      `Projects: ${builderForm.projectsText}`,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await fetch('/api/v1/resumes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: builderForm.title,
        targetRole: builderForm.targetRole,
        template: builderForm.template,
        isDefault: builderForm.isDefault,
        structuredData,
        plainText,
      }),
    });
    if (res.ok) {
      toast.success('ATS resume draft created');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    } else {
      toast.error('Failed to create resume');
    }
  }

  async function handleUploadSubmit(e) {
    e.preventDefault();
    if (!uploadFile) return toast.error('Choose a PDF or DOCX file');
    const fd = new FormData();
    fd.append('file', uploadFile);
    fd.append('title', uploadTitle || uploadFile.name);
    fd.append('targetRole', uploadRole);
    fd.append('isDefault', 'true');

    const res = await fetch('/api/v1/resumes', { method: 'POST', body: fd });
    const json = await res.json();
    if (!res.ok || !json.success) {
      toast.error(json?.error?.message || 'Upload rejected');
      return;
    }
    toast.success('Resume securely uploaded to private storage');
    setUploadOpen(false);
    setUploadFile(null);
    queryClient.invalidateQueries({ queryKey: ['resumes'] });
  }

  async function runAnalysis(resumeId) {
    setAnalyzing(true);
    try {
      const res = await fetch(`/api/v1/resumes/${resumeId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobDescription: jobDescInput }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || 'Analysis failed');
        return;
      }
      setAnalysisResult(json.data);
      toast.success('Resume compatibility breakdown ready');
      invalidateDashboard(queryClient, 'summary');
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    } finally {
      setAnalyzing(false);
    }
  }

  async function downloadSigned(resumeId) {
    const res = await fetch(`/api/v1/resumes/${resumeId}`);
    const json = await res.json();
    if (json?.data?.downloadUrl) {
      window.open(json.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } else {
      toast.info('This builder resume does not have an uploaded PDF/DOCX file. Use Print / Export PDF.');
    }
  }

  async function setAsDefault(resumeId) {
    const res = await fetch(`/api/v1/resumes/${resumeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      toast.success('Updated default resume');
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    }
  }

  async function deleteResume(resumeId) {
    const res = await fetch(`/api/v1/resumes/${resumeId}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success('Resume deleted');
      invalidateDashboard(queryClient, 'summary');
      setAnalysisResult(null);
      queryClient.invalidateQueries({ queryKey: ['resumes'] });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resume Management & AI Resume Studio"
        description="Store private PDF/DOCX versions, author ATS-friendly resumes, and run transparent job-description keyword diagnostics."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Resume Studio' }]}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setUploadOpen(true)}>
              <Upload className="h-4 w-4" /> Upload PDF/DOCX
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Build ATS Resume
            </Button>
          </>
        }
      />

      {resumesQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : resumesQuery.isError ? (
        <EmptyState
          icon={FileText}
          title="Unable to load resumes"
          description="Please retry fetching your resume library."
          action={<Button size="sm" onClick={() => resumesQuery.refetch()}>Retry</Button>}
        />
      ) : resumes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No resumes added yet"
          description="Upload an existing PDF/DOCX file (stored privately with signed URLs) or build an ATS-ready resume."
          action={
            <>
              <Button size="sm" onClick={() => setCreateOpen(true)}>Build ATS Resume</Button>
              <Button size="sm" variant="outline" onClick={() => setUploadOpen(true)}>Upload File</Button>
            </>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {resumes.map((r) => (
              <Card
                key={r.id}
                onClick={() => {
                  setActiveResumeId(r.id);
                  setAnalysisResult(r.analyses?.[0] || null);
                }}
                className={`cursor-pointer transition-colors ${
                  activeResume?.id === r.id ? 'border-indigo-500 ring-1 ring-indigo-500' : 'hover:border-slate-300'
                }`}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-semibold">{r.title}</p>
                        {r.isDefault ? <Badge variant="success">Default</Badge> : null}
                      </div>
                      <p className="text-xs text-slate-500">
                        {r.targetRole || 'General'} • {r.fileName || `Template: ${r.template}`} • {r.versionCount || 1} version(s)
                      </p>
                    </div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {!r.isDefault ? (
                        <Button variant="ghost" size="icon-sm" title="Set Default" onClick={() => setAsDefault(r.id)}>
                          <Star className="h-4 w-4" />
                        </Button>
                      ) : null}
                      {r.hasFile ? (
                        <Button variant="ghost" size="icon-sm" title="Download Signed File" onClick={() => downloadSigned(r.id)}>
                          <Download className="h-4 w-4" />
                        </Button>
                      ) : null}
                      <Button variant="ghost" size="icon-sm" title="Delete" onClick={() => deleteResume(r.id)}>
                        <Trash2 className="h-4 w-4 text-rose-600" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="space-y-5 lg:col-span-7">
            {activeResume ? (
              <>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <div>
                      <CardTitle>{activeResume.title}</CardTitle>
                      <CardDescription>Match against a target job description to detect missing keywords</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => window.print()}>
                      <Printer className="h-4 w-4" /> Print / PDF
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {activeResume.plainText ? (
                      <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3.5 font-sans text-xs leading-relaxed dark:border-slate-800 dark:bg-slate-950">
                        {activeResume.plainText}
                      </pre>
                    ) : null}

                    <div className="space-y-2">
                      <Label htmlFor="jd-paste">Target Job Description (Optional for ATS Keyword Check)</Label>
                      <Textarea
                        id="jd-paste"
                        rows={3}
                        placeholder="Paste job requirements to compare keyword overlap..."
                        value={jobDescInput}
                        onChange={(e) => setJobDescInput(e.target.value)}
                      />
                      <Button size="sm" disabled={analyzing} onClick={() => runAnalysis(activeResume.id)}>
                        <Sparkles className="h-4 w-4" />
                        {analyzing ? 'Analyzing...' : 'Analyze ATS Compatibility'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {analysisResult ? (
                  <Card>
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle>Estimated ATS Compatibility Breakdown</CardTitle>
                        <Badge variant={analysisResult.estimatedAtsScore >= 75 ? 'success' : 'warning'} className="font-mono text-sm">
                          {analysisResult.estimatedAtsScore} / 100
                        </Badge>
                      </div>
                      <CardDescription>{analysisResult.scoreBreakdown?.disclaimer}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-xs">
                      <Progress value={analysisResult.estimatedAtsScore} />
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="mb-1.5 font-semibold text-emerald-700 dark:text-emerald-400">Matched Keywords</p>
                          <div className="flex flex-wrap gap-1">
                            {(analysisResult.matchedKeywords || []).map((kw) => <Badge key={kw} variant="success">{kw}</Badge>)}
                            {(analysisResult.matchedKeywords || []).length === 0 ? <span className="text-slate-400">Paste a JD to compare keywords.</span> : null}
                          </div>
                        </div>
                        <div>
                          <p className="mb-1.5 font-semibold text-amber-700 dark:text-amber-400">Missing Keywords</p>
                          <div className="flex flex-wrap gap-1">
                            {(analysisResult.missingKeywords || []).map((kw) => <Badge key={kw} variant="warning">{kw}</Badge>)}
                          </div>
                        </div>
                      </div>

                      {analysisResult.completenessIssues?.length > 0 ? (
                        <div className="space-y-1 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                          <p className="font-semibold">Actionable Improvements (Apply manually after review)</p>
                          {analysisResult.completenessIssues.map((issue) => (
                            <p key={issue} className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-indigo-600" /> {issue}
                            </p>
                          ))}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* Builder Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Build ATS-Friendly Resume</DialogTitle>
            <DialogDescription>Structured sections export cleanly without complex tables or graphics.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateBuilderResume} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Resume Version Name *</Label>
                <Input required value={builderForm.title} onChange={(e) => setBuilderForm({ ...builderForm, title: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Target Role</Label>
                <Input value={builderForm.targetRole} onChange={(e) => setBuilderForm({ ...builderForm, targetRole: e.target.value })} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Candidate Name</Label>
                <Input value={builderForm.fullName} onChange={(e) => setBuilderForm({ ...builderForm, fullName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Template</Label>
                <Select value={builderForm.template} onValueChange={(v) => setBuilderForm({ ...builderForm, template: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="classic-ats">Classic ATS</SelectItem>
                    <SelectItem value="modern-minimal">Modern Minimal</SelectItem>
                    <SelectItem value="technical-compact">Technical Compact</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Professional Summary</Label>
              <Textarea rows={2} value={builderForm.summary} onChange={(e) => setBuilderForm({ ...builderForm, summary: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Technical Skills (comma-separated)</Label>
              <Input value={builderForm.skillsText} onChange={(e) => setBuilderForm({ ...builderForm, skillsText: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Education</Label>
              <Input value={builderForm.educationText} onChange={(e) => setBuilderForm({ ...builderForm, educationText: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Experience / Internships</Label>
              <Textarea rows={2} value={builderForm.experienceText} onChange={(e) => setBuilderForm({ ...builderForm, experienceText: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label>Featured Projects</Label>
              <Textarea rows={2} value={builderForm.projectsText} onChange={(e) => setBuilderForm({ ...builderForm, projectsText: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit">Save Resume Version</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Private File Upload Modal */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Private Resume (PDF / DOCX)</DialogTitle>
            <DialogDescription>Files are validated by magic signature, limited to 5 MB, and stored privately.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label>Version Title</Label>
              <Input placeholder="Backend Resume 2027" value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Target Role</Label>
              <Input placeholder="Backend Engineer" value={uploadRole} onChange={(e) => setUploadRole(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>PDF or DOCX File *</Label>
              <Input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(e) => setUploadFile(e.target.files?.[0] || null)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button>
              <Button type="submit">Upload Securely</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
