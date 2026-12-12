'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bot,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lightbulb,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { fetchApiData } from '@/lib/api-query';

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 0, label: 'Sun' },
];

const QUICK_AI_PROMPTS = [
  'Recommend 5 problems for today based on my progress',
  'Identify my weakest DSA topics and overdue revisions',
  'Create a 30-day DSA preparation plan',
  'Adjust my study plan to 1 hour per day',
  'Explain Binary Search on Answers intuition in simple words',
];

function StudyGoalForm({ goal, availableRevisionIntervals, onSaved }) {
  const queryClient = useQueryClient();
  const [dailyTarget, setDailyTarget] = useState(String(goal?.dailyTarget ?? 3));
  const [weeklyTarget, setWeeklyTarget] = useState(String(goal?.weeklyTarget ?? 18));
  const [dailyMinutes, setDailyMinutes] = useState(String(goal?.dailyMinutes ?? 90));
  const [preferredDifficulty, setPreferredDifficulty] = useState(goal?.preferredDifficulty || 'BALANCED');
  const [preferredLanguage, setPreferredLanguage] = useState(goal?.preferredLanguage || 'JavaScript');
  const [targetCompletionDate, setTargetCompletionDate] = useState(
    goal?.targetCompletionDate ? String(goal.targetCompletionDate).slice(0, 10) : '',
  );
  const [upcomingInterviewDate, setUpcomingInterviewDate] = useState(
    goal?.upcomingInterviewDate ? String(goal.upcomingInterviewDate).slice(0, 10) : '',
  );
  const [availableDays, setAvailableDays] = useState(
    Array.isArray(goal?.availableDaysPerWeek) && goal.availableDaysPerWeek.length
      ? goal.availableDaysPerWeek
      : [1, 2, 3, 4, 5, 6],
  );

  const saveGoalMutation = useMutation({
    mutationFn: () =>
      fetchApiData('/api/v1/dsa/planner', {
        method: 'PUT',
        timeoutMs: 25000,
        body: JSON.stringify({
          dailyTarget: Number(dailyTarget) || 3,
          weeklyTarget: Number(weeklyTarget) || 18,
          dailyMinutes: Number(dailyMinutes) || 90,
          preferredDifficulty,
          preferredLanguage,
          availableDaysPerWeek: availableDays.length ? availableDays : [1, 2, 3, 4, 5],
          targetCompletionDate: targetCompletionDate ? `${targetCompletionDate}T00:00:00.000Z` : null,
          upcomingInterviewDate: upcomingInterviewDate ? `${upcomingInterviewDate}T00:00:00.000Z` : null,
          revisionIntervals: availableRevisionIntervals || [2, 7, 14, 30, 60],
        }),
      }),
    onSuccess: async () => {
      toast.success('Saved study goal & generated updated 7-day plan');
      await onSaved?.();
    },
    onError: (err) => toast.error(err.message || 'Failed to save study goal'),
  });

  const generateMutation = useMutation({
    mutationFn: (days) =>
      fetchApiData('/api/v1/dsa/planner', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify({ action: 'GENERATE', days }),
      }),
    onSuccess: async () => {
      toast.success('Refreshed upcoming study schedule');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dsa-planner'] }),
        queryClient.invalidateQueries({ queryKey: ['dsa'] }),
      ]);
    },
    onError: (err) => toast.error(err.message || 'Failed to refresh schedule'),
  });

  const toggleDay = (dayId) => {
    setAvailableDays((prev) =>
      prev.includes(dayId)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayId)
          : prev
        : [...prev, dayId],
    );
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveGoalMutation.mutate();
      }}
      className="space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="goal-daily">Problems / Day</Label>
          <Input id="goal-daily" type="number" min="1" max="25" value={dailyTarget} onChange={(e) => setDailyTarget(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="goal-weekly">Weekly Target</Label>
          <Input id="goal-weekly" type="number" min="1" max="150" value={weeklyTarget} onChange={(e) => setWeeklyTarget(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="goal-minutes">Daily Study Mins</Label>
          <Input id="goal-minutes" type="number" min="15" max="720" value={dailyMinutes} onChange={(e) => setDailyMinutes(e.target.value)} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label>Difficulty Bias</Label>
          <Select value={preferredDifficulty} onValueChange={setPreferredDifficulty}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="BEGINNER_EASY">Beginner Friendly (Easy First)</SelectItem>
              <SelectItem value="BALANCED">Balanced Sequential (A-to-Z)</SelectItem>
              <SelectItem value="INTERVIEW_MEDIUM">Interview Focus (Medium Core)</SelectItem>
              <SelectItem value="CHALLENGE_HARD">Challenge Focus (Hard First)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label>Preferred Coding Language</Label>
          <Select value={preferredLanguage} onValueChange={setPreferredLanguage}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="JavaScript">JavaScript</SelectItem>
              <SelectItem value="C++">C++</SelectItem>
              <SelectItem value="Java">Java</SelectItem>
              <SelectItem value="Python">Python</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="goal-target-date">Target Completion Date</Label>
          <Input id="goal-target-date" type="date" value={targetCompletionDate} onChange={(e) => setTargetCompletionDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="goal-interview-date">Upcoming Placement / Interview Date</Label>
          <Input id="goal-interview-date" type="date" value={upcomingInterviewDate} onChange={(e) => setUpcomingInterviewDate(e.target.value)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Active Preparation Days</Label>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map((d) => {
            const active = availableDays.includes(d.id);
            return (
              <Button
                key={d.id}
                type="button"
                size="sm"
                variant={active ? 'default' : 'outline'}
                className="h-7 px-2.5 text-xs"
                onClick={() => toggleDay(d.id)}
              >
                {d.label}
              </Button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" size="sm" disabled={saveGoalMutation.isPending}>
          {saveGoalMutation.isPending ? 'Saving...' : 'Save Goal & Generate 7-Day Plan'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={generateMutation.isPending}
          onClick={() => generateMutation.mutate(14)}
        >
          <RefreshCw className="h-3.5 w-3.5" /> Generate 14-Day Horizon
        </Button>
      </div>
    </form>
  );
}

export function DsaPlannerPanel({ onOpenProblem }) {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dsa-planner'],
    queryFn: ({ signal }) => fetchApiData('/api/v1/dsa/planner', { signal, timeoutMs: 25000 }),
    staleTime: 30_000,
  });

  const [aiInput, setAiInput] = useState('');
  const [aiReply, setAiReply] = useState(null);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['dsa-planner'] }),
      queryClient.invalidateQueries({ queryKey: ['dsa'] }),
    ]);
  };

  const planActionMutation = useMutation({
    mutationFn: (payload) =>
      fetchApiData('/api/v1/dsa/planner', {
        method: 'POST',
        timeoutMs: 25000,
        body: JSON.stringify(payload),
      }),
    onSuccess: async (res, vars) => {
      if (vars.action === 'RESCHEDULE_MISSED') {
        toast.success(`Rescheduled ${res.rescheduled || 0} missed task(s) across upcoming active study days`);
      }
      if (vars.action === 'GENERATE') {
        toast.success('Refreshed upcoming study schedule');
      }
      await invalidate();
    },
    onError: (err) => toast.error(err.message || 'Failed to update schedule'),
  });

  const aiCoachMutation = useMutation({
    mutationFn: (message) =>
      fetchApiData('/api/v1/ai/chat', {
        method: 'POST',
        timeoutMs: 30000,
        body: JSON.stringify({ message }),
      }),
    onSuccess: (res) => {
      setAiReply({
        content: res?.message?.content || res?.content || '',
        provider: res?.provider || 'placepilot-ai',
      });
    },
    onError: (err) => toast.error(err.message || 'Unable to query AI assistant right now'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-10">
          <p className="text-sm text-rose-600">Unable to load study planner.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Daily Goals Config */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Daily Preparation Goals &amp; Pacing
            </CardTitle>
            <CardDescription>
              Calibrate daily problem count, study duration, interview deadlines, and study days to build a realistic schedule.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudyGoalForm
              key={data.goal?.updatedAt || 'default-goal'}
              goal={data.goal}
              availableRevisionIntervals={data.goal?.revisionIntervals}
              onSaved={invalidate}
            />
          </CardContent>
        </Card>

        {/* Grounded AI DSA Coach */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bot className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              PlacePilot AI DSA Preparation Coach
            </CardTitle>
            <CardDescription>
              Ask grounded study-planning or intuition questions using your real curriculum progress, weak topics, and revision queue.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AI_PROMPTS.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-auto py-1 text-left text-[11px]"
                  disabled={aiCoachMutation.isPending}
                  onClick={() => aiCoachMutation.mutate(prompt)}
                >
                  <Sparkles className="h-3 w-3 shrink-0 text-purple-600" />
                  {prompt}
                </Button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!aiInput.trim()) return;
                aiCoachMutation.mutate(aiInput.trim());
                setAiInput('');
              }}
              className="flex gap-2"
            >
              <Input
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Ask e.g., 'Help me understand intuition behind Kadane's algorithm'..."
              />
              <Button type="submit" size="sm" disabled={aiCoachMutation.isPending}>
                {aiCoachMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </form>

            {aiReply ? (
              <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-purple-200 bg-purple-50/40 p-3 text-xs leading-relaxed text-slate-800 dark:border-purple-900/60 dark:bg-purple-950/20 dark:text-slate-200">
                <div className="mb-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  <span>PlacePilot AI Response</span>
                  <span>{aiReply.provider}</span>
                </div>
                {aiReply.content}
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800">
                Select a quick prompt or ask your own question above. AI advice never executes code or overwrites progress records automatically.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Day-Wise Study Schedule */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Day-Wise Adaptive Study Schedule</CardTitle>
            <CardDescription>
              Balances step concepts, spaced-repetition reviews, and new A-to-Z problems within your daily study budget.
            </CardDescription>
          </div>
          {data.missedPastCount > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={planActionMutation.isPending}
              onClick={() => planActionMutation.mutate({ action: 'RESCHEDULE_MISSED' })}
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-600" />
              Auto-Rebalance {data.missedPastCount} Missed Task(s)
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {data.scheduleDays.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <CheckCircle2 className="h-8 w-8 text-indigo-500" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No active study plan scheduled yet</p>
              <Button
                type="button"
                size="sm"
                onClick={() => planActionMutation.mutate({ action: 'GENERATE', days: 7 })}
              >
                Generate 7-Day Schedule Now
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {data.scheduleDays.map((day) => (
                <div
                  key={day.date}
                  className={`rounded-xl border p-3.5 ${
                    day.isToday
                      ? 'border-indigo-300 bg-indigo-50/30 dark:border-indigo-800 dark:bg-indigo-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {day.date}
                      </span>
                      {day.isToday ? <Badge variant="default" className="text-[10px]">Today</Badge> : null}
                      {day.isPast && day.completedCount < day.totalCount ? (
                        <Badge variant="warning" className="text-[10px]">Missed items</Badge>
                      ) : null}
                    </div>
                    <span className="flex items-center gap-2 text-[11px] text-slate-500">
                      <Clock className="h-3 w-3" /> ~{day.totalMinutes} mins · {day.completedCount}/{day.totalCount} completed
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {day.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Checkbox
                            checked={item.isCompleted}
                            onCheckedChange={(checked) =>
                              planActionMutation.mutate({
                                action: 'TOGGLE_ITEM',
                                itemId: item.id,
                                isCompleted: Boolean(checked),
                              })
                            }
                          />
                          <Badge
                            variant={
                              item.itemType === 'REVISION'
                                ? 'warning'
                                : item.itemType === 'CONCEPT'
                                  ? 'purple'
                                  : 'secondary'
                            }
                            className="shrink-0 text-[10px]"
                          >
                            {item.itemType === 'REVISION'
                              ? 'Revision'
                              : item.itemType === 'CONCEPT'
                                ? 'Concept'
                                : 'Practice'}
                          </Badge>
                          <span className={`truncate font-medium ${item.isCompleted ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                            {item.title}
                          </span>
                          {item.rescheduledFrom ? (
                            <span className="text-[10px] text-amber-600">(Moved from {item.rescheduledFrom})</span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-slate-500">{item.estimatedMinutes}m</span>
                          {item.problem?.problemUrl ? (
                            <a href={item.problem.problemUrl} target="_blank" rel="noopener noreferrer">
                              <Button type="button" size="sm" variant="default" className="h-6 px-2 text-[11px]">
                                Solve <ExternalLink className="h-2.5 w-2.5" />
                              </Button>
                            </a>
                          ) : null}
                          {item.problemId ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => onOpenProblem?.(item.problemId)}
                            >
                              <Lightbulb className="h-3 w-3" />
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
