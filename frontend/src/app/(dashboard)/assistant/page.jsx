'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Send, ShieldCheck, Sparkles } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader } from '@/components/shared/page-header';

const SUGGESTED_PROMPTS = [
  'Which applications require follow-up or have upcoming deadlines?',
  'Analyze my placement progress and conversion funnel.',
  'Draft a professional referral request for a backend role.',
  'Help me prepare for my next upcoming interview.',
];

export default function AiAssistantPage() {
  const queryClient = useQueryClient();
  const [activeConvId, setActiveConvId] = useState(null);
  const [prompt, setPrompt] = useState('');
  const [includeResume, setIncludeResume] = useState(false);
  const [sending, setSending] = useState(false);

  const chatQuery = useQuery({
    queryKey: ['ai-conversations'],
    queryFn: async () => {
      const res = await fetch('/api/v1/ai/chat');
      if (!res.ok) throw new Error('Failed');
      return (await res.json()).data;
    },
  });

  const data = chatQuery.data;
  const conversations = data?.conversations || [];
  const activeConv = conversations.find((c) => c.id === activeConvId) || conversations[0] || null;

  async function sendMessage(textToSend) {
    const msg = (textToSend ?? prompt).trim();
    if (!msg) return;
    setSending(true);
    try {
      const res = await fetch('/api/v1/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConv?.id || null,
          message: msg,
          includeResumeContext: includeResume,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || 'Unable to process AI request');
        return;
      }
      setPrompt('');
      setActiveConvId(json.data.conversationId);
      queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Career Assistant"
        description="Retrieves your own applications, interviews, skills, and contacts to give grounded guidance. Never modifies records or sends emails automatically."
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Assistant' }]}
        actions={
          <Badge variant={data?.aiConfigured ? 'success' : 'secondary'}>
            {data?.aiConfigured ? 'LLM Provider Connected' : 'Deterministic Context Mode'}
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Conversations</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setActiveConvId('__new__')}>New Chat</Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {conversations.length === 0 ? (
              <p className="text-xs text-slate-500">Ask a question on the right to start your first session.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    activeConv?.id === c.id
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <p className="truncate font-semibold">{c.title}</p>
                  <p className="text-[11px] text-slate-500">{c.messages?.length || 0} message(s)</p>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="flex flex-col lg:col-span-8">
          <CardHeader className="border-b border-slate-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Context-Aware Career Workspace Chat
            </CardTitle>
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              External JDs and documents are treated strictly as untrusted passive data.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
            <div className="max-h-[380px] min-h-[240px] space-y-3 overflow-y-auto pr-1">
              {!activeConv || activeConvId === '__new__' || !activeConv.messages?.length ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">Suggested questions grounded in your records:</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {SUGGESTED_PROMPTS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => sendMessage(sp)}
                        className="rounded-lg border border-slate-200 p-3 text-left text-xs font-medium hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:hover:bg-indigo-950/30"
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                activeConv.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-xl px-4 py-3 text-sm ${
                      m.role === 'user'
                        ? 'ml-8 bg-indigo-600 text-white'
                        : 'mr-8 border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800"
            >
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <Checkbox checked={includeResume} onCheckedChange={(v) => setIncludeResume(Boolean(v))} />
                <span>Include default resume text in context (requires AI consent in Settings)</span>
              </label>
              <div className="flex gap-2">
                <Textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ask about deadlines, skill gaps, interview prep, or outreach drafts..."
                />
                <Button type="submit" disabled={sending || !prompt.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
