'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCircle2, Play, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PageHeader } from '@/components/shared/page-header';

export default function MockInterviewsPage() {
  const queryClient = useQueryClient();
  const [targetRole, setTargetRole] = useState('Full-Stack Developer');
  const [companyFocus, setCompanyFocus] = useState('Atlassian');
  const [mode, setMode] = useState('TECHNICAL');
  const [activeMock, setActiveMock] = useState(null);
  const [answers, setAnswers] = useState({});
  const [evaluating, setEvaluating] = useState(false);

  const historyQuery = useQuery({
    queryKey: ['mock-history'],
    queryFn: async () => {
      const res = await fetch('/api/v1/interviews?section=mock');
      if (!res.ok) return [];
      return (await res.json()).data?.mockInterviews || [];
    },
  });

  async function startSession(e) {
    e.preventDefault();
    const res = await fetch('/api/v1/ai/mock-interview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'START', targetRole, companyFocus, mode }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setActiveMock(json.data);
      setAnswers({});
      toast.success('Mock interview session started');
      queryClient.invalidateQueries({ queryKey: ['mock-history'] });
    }
  }

  async function submitEvaluation(e) {
    e.preventDefault();
    if (!activeMock) return;
    setEvaluating(true);
    try {
      const payloadAnswers = (activeMock.questions || []).map((q, idx) => ({
        question: q,
        answer: answers[idx] || '',
      }));
      const res = await fetch('/api/v1/ai/mock-interview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EVALUATE',
          mockInterviewId: activeMock.id,
          answers: payloadAnswers,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setActiveMock(json.data);
        toast.success('Evaluation complete');
        queryClient.invalidateQueries({ queryKey: ['mock-history'] });
      }
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Mock Interviews"
        description="Practice role-based, technical, HR, and behavioral questions with structured correctness, clarity, relevance, and completeness feedback."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Interviews', href: '/interviews' },
          { label: 'Mock Interviews' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Start New Practice Session</CardTitle>
            <CardDescription>Text-based simulation (practice only; never predicts hiring decisions)</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={startSession} className="space-y-3">
              <div className="space-y-1">
                <Label>Target Role</Label>
                <Input required value={targetRole} onChange={(e) => setTargetRole(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Company Focus (Optional)</Label>
                <Input value={companyFocus} onChange={(e) => setCompanyFocus(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Interview Mode</Label>
                <Select value={mode} onValueChange={setMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TECHNICAL">Technical</SelectItem>
                    <SelectItem value="ROLE_BASED">Role-Based</SelectItem>
                    <SelectItem value="BEHAVIORAL">Behavioral (STAR)</SelectItem>
                    <SelectItem value="HR">HR Round</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" className="w-full"><Play className="h-4 w-4" /> Start Mock Session</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-5 lg:col-span-8">
          {activeMock ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{activeMock.targetRole} ({activeMock.mode})</CardTitle>
                    <CardDescription>{activeMock.companyFocus ? `Company Focus: ${activeMock.companyFocus}` : 'General Practice'}</CardDescription>
                  </div>
                  <Badge variant={activeMock.status === 'COMPLETED' ? 'success' : 'purple'}>{activeMock.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeMock.status === 'IN_PROGRESS' ? (
                  <form onSubmit={submitEvaluation} className="space-y-4">
                    {(activeMock.questions || []).map((q, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <Label className="text-sm font-semibold">Q{idx + 1}. {q}</Label>
                        <Textarea
                          rows={3}
                          required
                          placeholder="Type your response..."
                          value={answers[idx] || ''}
                          onChange={(e) => setAnswers((p) => ({ ...p, [idx]: e.target.value }))}
                        />
                      </div>
                    ))}
                    <Button type="submit" disabled={evaluating}>
                      <Sparkles className="h-4 w-4" />
                      {evaluating ? 'Evaluating...' : 'Submit for Evaluation'}
                    </Button>
                  </form>
                ) : (
                  <div className="space-y-4 text-sm">
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      {[
                        ['Overall', activeMock.evaluation?.overallScore],
                        ['Correctness', activeMock.evaluation?.correctness],
                        ['Clarity', activeMock.evaluation?.clarity],
                        ['Relevance', activeMock.evaluation?.relevance],
                        ['Completeness', activeMock.evaluation?.completeness],
                      ].map(([label, score]) => (
                        <div key={label} className="rounded-lg border border-slate-200 p-3 text-center dark:border-slate-800">
                          <p className="text-xs text-slate-500">{label}</p>
                          <p className="mt-1 font-mono text-lg font-bold">{score ?? '—'}%</p>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                      <p className="font-semibold">Follow-Up Question:</p>
                      <p className="mt-1 text-slate-600 dark:text-slate-300">{activeMock.evaluation?.followUpQuestion}</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-lg bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                        <p className="font-semibold text-emerald-800 dark:text-emerald-300">Strengths</p>
                        {(activeMock.evaluation?.strengths || []).map((s) => (
                          <p key={s} className="mt-1 flex items-start gap-1"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {s}</p>
                        ))}
                      </div>
                      <div className="rounded-lg bg-amber-50/70 p-3 dark:bg-amber-950/30">
                        <p className="font-semibold text-amber-800 dark:text-amber-300">Next Improvements</p>
                        {(activeMock.evaluation?.improvements || []).map((imp) => (
                          <p key={imp} className="mt-1">• {imp}</p>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader><CardTitle>Past Mock Interview Performance</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {(historyQuery.data || []).length === 0 ? (
                <p className="text-xs text-slate-500">No mock interviews completed yet.</p>
              ) : (
                (historyQuery.data || []).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMock(m)}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-3 text-left text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40"
                  >
                    <div>
                      <p className="font-semibold">{m.targetRole} ({m.mode})</p>
                      <p className="text-slate-500">{m.companyFocus || 'General'}</p>
                    </div>
                    <Badge variant={m.status === 'COMPLETED' ? 'success' : 'secondary'}>
                      {m.overallScore !== null ? `${m.overallScore}%` : m.status}
                    </Badge>
                  </button>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
