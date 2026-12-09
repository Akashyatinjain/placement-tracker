'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Sparkles, Target } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/utils/cn';

const TRACK_CATEGORIES = ['All', 'Software Engineering', 'Data & AI', 'Infrastructure & Security'];

export function TrackExplorerBuilder({
  tracks = [],
  ownedSkillsCount = 0,
  aiAvailable = false,
  aiConsent = false,
  initialTrackId = 'FULLSTACK_DEVELOPER',
  submitting = false,
  onGenerate,
  submitLabel = 'Generate Career Roadmap',
}) {
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [selectedTrackId, setSelectedTrackId] = useState(initialTrackId);
  const [durationDays, setDurationDays] = useState(60);
  const [hoursPerWeek, setHoursPerWeek] = useState('15');
  const [useAi, setUseAi] = useState(false);

  const filteredTracks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tracks.filter((t) => {
      if (category !== 'All' && t.category !== category) return false;
      if (!query) return true;
      return (
        t.name.toLowerCase().includes(query) ||
        t.summary?.toLowerCase().includes(query) ||
        (t.coreSkills || []).some((s) => s.toLowerCase().includes(query))
      );
    });
  }, [tracks, category, search]);

  const selectedTrack =
    tracks.find((t) => t.id === selectedTrackId || t.name === selectedTrackId) || tracks[0] || null;

  function handleSubmit(e) {
    e.preventDefault();
    if (!selectedTrack) return;
    const clampedHours = Math.min(60, Math.max(3, Number(hoursPerWeek) || 15));
    onGenerate({
      targetRole: selectedTrack.id,
      durationDays: Number(durationDays),
      hoursPerWeek: clampedHours,
      useAi: Boolean(useAi && aiAvailable && aiConsent),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter career tracks by category">
          {TRACK_CATEGORIES.map((cat) => (
            <Button
              key={cat}
              type="button"
              size="sm"
              variant={category === cat ? 'default' : 'outline'}
              onClick={() => setCategory(cat)}
            >
              {cat}
            </Button>
          ))}
        </div>
        <div className="w-full lg:w-72">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter tracks or skills (e.g., React, SQL, AWS)..."
            aria-label="Filter tracks or skills"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filteredTracks.map((track) => {
          const isSelected = selectedTrack?.id === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => setSelectedTrackId(track.id)}
              className={cn(
                'flex flex-col justify-between rounded-xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-indigo-600',
                isSelected
                  ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/20 dark:border-indigo-400 dark:bg-indigo-950/30'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              )}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Badge variant="outline" className="mb-1.5 text-[10px]">
                      {track.category}
                    </Badge>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {track.name}
                    </h3>
                  </div>
                  <Badge variant={track.readinessPercent >= 50 ? 'success' : 'secondary'} className="shrink-0 font-mono">
                    {track.readinessPercent ?? 0}% match
                  </Badge>
                </div>

                <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {track.summary}
                </p>

                <div className="flex flex-wrap gap-1 pt-0.5">
                  {(track.coreSkills || []).slice(0, 6).map((skill) => {
                    const owned = (track.currentSkills || []).includes(skill);
                    return (
                      <Badge
                        key={skill}
                        variant={owned ? 'success' : 'outline'}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {owned ? '✓ ' : ''}
                        {skill}
                      </Badge>
                    );
                  })}
                  {(track.coreSkills || []).length > 6 ? (
                    <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                      +{track.coreSkills.length - 6} more
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div className="mt-4 space-y-1.5 pt-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Profile Readiness</span>
                  <span>
                    {(track.currentSkills || []).length}/{(track.coreSkills || []).length} skills
                  </span>
                </div>
                <Progress value={track.readinessPercent ?? 0} className="h-1.5" />
              </div>
            </button>
          );
        })}
      </div>

      {selectedTrack ? (
        <Card className="border-indigo-200/80 bg-slate-50/70 dark:border-indigo-900/60 dark:bg-slate-900/70">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Selected Track: {selectedTrack.name}
                </CardTitle>
                <CardDescription>
                  {ownedSkillsCount > 0
                    ? `Matched ${(selectedTrack.currentSkills || []).length} of ${(selectedTrack.coreSkills || []).length} core skills from your PlacePilot profile & projects.`
                    : 'No profile skills recorded yet — all core skills will be queued across your weekly plan.'}
                </CardDescription>
              </div>
              <Badge variant="default" className="w-fit font-mono">
                {(selectedTrack.missingSkills || []).length} skill gaps to close
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Preparation Horizon</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { days: 30, label: '30 Days', sub: '4 Weeks' },
                    { days: 60, label: '60 Days', sub: '8 Weeks' },
                    { days: 90, label: '90 Days', sub: '12 Weeks' },
                  ].map((opt) => (
                    <button
                      key={opt.days}
                      type="button"
                      onClick={() => setDurationDays(opt.days)}
                      className={cn(
                        'rounded-lg border px-2.5 py-2 text-center transition-colors',
                        durationDays === opt.days
                          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                      )}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div
                        className={cn(
                          'text-[10px]',
                          durationDays === opt.days ? 'text-indigo-100' : 'text-slate-500'
                        )}
                      >
                        {opt.sub}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="roadmap-hours-per-week" className="flex items-center justify-between">
                  <span>Available Study Time (hrs / week)</span>
                  <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                    ~{Math.round((Number(hoursPerWeek) || 15) * (durationDays === 30 ? 4 : durationDays === 90 ? 12 : 8))} total hrs
                  </span>
                </Label>
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                  <Input
                    id="roadmap-hours-per-week"
                    type="number"
                    min={3}
                    max={60}
                    value={hoursPerWeek}
                    onChange={(e) => setHoursPerWeek(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      AI-Tailored Curriculum
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {!aiAvailable
                        ? 'Configure Gemini or OpenAI API key to enable'
                        : !aiConsent
                          ? 'Enable AI Data Consent in Settings'
                          : 'Customize weekly briefs using your skill profile'}
                    </p>
                  </div>
                  <Switch
                    aria-label="Enable AI-tailored roadmap curriculum"
                    checked={useAi && aiAvailable && aiConsent}
                    disabled={!aiAvailable || !aiConsent}
                    onCheckedChange={setUseAi}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Includes {durationDays === 30 ? 4 : durationDays === 90 ? 12 : 8} weekly milestones, project deliverables, DSA goals & interview topics
                </span>
              </div>
              <Button type="submit" disabled={submitting} size="lg">
                <Sparkles className="h-4 w-4" />
                {submitting ? 'Generating Plan...' : submitLabel}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </form>
  );
}
