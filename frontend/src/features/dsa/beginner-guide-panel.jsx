'use client';

import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  Gauge,
  Layers,
  Lightbulb,
  RotateCw,
  Target,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function BeginnerGuidePanel({ guide, stepsSummary = [], onOpenStep }) {
  const whatIsDsa = guide?.whatIsDsa;
  const notations = guide?.asymptoticNotations || [];
  const complexityClasses = guide?.complexityClasses || [];
  const fiveStep = guide?.fiveStepMethod || [];
  const bbo = guide?.bruteBetterOptimalExample;
  const patternSheet = guide?.corePatternsCheatSheet || [];
  const complexityGuide = guide?.complexityGuide || [];
  const mistakes = guide?.commonBeginnerMistakes || [];
  const interviewTips = guide?.interviewPrepTips || [];
  const phases = guide?.phases || [];

  const stepSummaryMap = new Map(stepsSummary.map((s) => [s.stepNumber, s]));
  const [selectedGuideStep, setSelectedGuideStep] = useState(stepsSummary[0]?.stepNumber || 1);
  const activeStepGuide = stepSummaryMap.get(selectedGuideStep) || stepsSummary[0];

  return (
    <div className="space-y-6">
      {/* Section 10: What is DSA + How to Start + 5-Step Method */}
      {whatIsDsa ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                What Is DSA &amp; Why Does It Matter?
              </CardTitle>
              <CardDescription>{whatIsDsa.summary}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/50 p-3 text-indigo-950 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
                <span className="font-semibold">Intuition Analogy: </span>
                {whatIsDsa.analogy}
              </div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">How Complete Beginners Should Start:</p>
              <ul className="space-y-1.5">
                {(whatIsDsa.howToStart || []).map((tip) => (
                  <li key={tip} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="h-4 w-4 text-amber-500" />
                Brute → Better → Optimal Mindset ({bbo?.problemTitle || 'Two Sum'})
              </CardTitle>
              <CardDescription>
                Strong candidates never guess optimal code immediately — they eliminate repeated work methodically.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {bbo ? (
                <>
                  <div className="rounded-lg border border-rose-200/70 bg-rose-50/50 p-2.5 dark:border-rose-900/50 dark:bg-rose-950/20">
                    <Badge variant="destructive" className="mb-1 text-[10px]">1. Brute Force</Badge>
                    <p className="text-slate-700 dark:text-slate-300">{bbo.brute}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200/70 bg-amber-50/50 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                    <Badge variant="warning" className="mb-1 text-[10px]">2. Better Approach</Badge>
                    <p className="text-slate-700 dark:text-slate-300">{bbo.better}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/50 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                    <Badge variant="success" className="mb-1 text-[10px]">3. Optimal Solution</Badge>
                    <p className="text-slate-700 dark:text-slate-300">{bbo.optimal}</p>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* 5-Step Repeatable Method */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            The 5-Step Problem-Solving Method
          </CardTitle>
          <CardDescription>
            Follow this repeatable routine before coding on LeetCode, GeeksforGeeks, or Codeforces.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {fiveStep.map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default" className="font-mono">
                    Step {item.step}
                  </Badge>
                  <span className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    {item.duration}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{item.description}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Big-O, Omega, Theta & Common Complexity Classes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Gauge className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Big-O, Big-Omega &amp; Big-Theta
            </CardTitle>
            <CardDescription>Asymptotic notations measure how runtime or memory grows as input N scales.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {notations.map((n) => (
              <div key={n.symbol} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">{n.symbol}</span>
                  <Badge variant="outline" className="text-[10px]">{n.name}</Badge>
                </div>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{n.meaning}</p>
                <p className="mt-1 text-[11px] text-slate-500">{n.interviewNote}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Constraints-to-Complexity &amp; Common Classes</CardTitle>
            <CardDescription>Read N carefully — constraints instantly reveal what complexity passes tests without TLE.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {complexityClasses.map((c) => (
                <div key={c.complexity} className="rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">{c.complexity}</span>
                    <Badge variant="secondary" className="text-[10px]">{c.label}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{c.example}</p>
                </div>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Input Constraint (N)</TableHead>
                  <TableHead>Target Big-O</TableHead>
                  <TableHead>Typical Patterns</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {complexityGuide.map((row) => (
                  <TableRow key={row.constraint}>
                    <TableCell className="font-mono text-xs font-semibold">{row.constraint}</TableCell>
                    <TableCell><Badge variant="outline" className="font-mono text-[11px]">{row.targetComplexity}</Badge></TableCell>
                    <TableCell className="text-xs text-slate-600 dark:text-slate-400">{row.typicalPatterns}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Pattern Recognition Matrix & Common Mistakes / Interview Strategy */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="h-4 w-4 text-purple-600" />
              How to Approach Unfamiliar Problems (Cue → Pattern Map)
            </CardTitle>
            <CardDescription>Spot structural clues inside problem statements to pick the right data structure fast.</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Statement Cue</TableHead>
                  <TableHead>Pattern to Reach For</TableHead>
                  <TableHead className="text-right">Step</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {patternSheet.map((row) => (
                  <TableRow key={row.cue}>
                    <TableCell className="text-xs font-medium">{row.cue}</TableCell>
                    <TableCell className="text-xs text-indigo-700 dark:text-indigo-300">{row.pattern}</TableCell>
                    <TableCell className="text-right">
                      {row.steps?.map((st) => (
                        <Button
                          key={st}
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 font-mono text-[11px]"
                          onClick={() => onOpenStep?.(st)}
                        >
                          S{st}
                        </Button>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4 text-rose-500" />
              Common Beginner Mistakes &amp; Interview Strategy
            </CardTitle>
            <CardDescription>Avoid common traps while building permanent retention via spaced repetition.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <p className="font-semibold text-rose-700 dark:text-rose-300">Pitfalls to Avoid:</p>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {mistakes.map((m) => (
                  <li key={m} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                    <span>{m}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">Interview Communication Habits:</p>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {interviewTips.map((t) => (
                  <li key={t} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <p className="flex items-center gap-1.5 font-semibold">
                <RotateCw className="h-3.5 w-3.5" /> Anki Spaced Repetition Engine
              </p>
              <p className="mt-1 font-mono text-[11px]">Default intervals: +2d → +7d → +14d → +30d → +60d</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Interactive 18-Topic Deep-Dive Reference */}
      {stepsSummary.length > 0 && activeStepGuide ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              18-Step Topic Encyclopedia (Definitions, Real-World Examples &amp; Operations)
            </CardTitle>
            <CardDescription>
              Select any topic step to inspect its concept definition, prerequisites, real-world analogy, complexity reference, and common mistakes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {stepsSummary.map((s) => (
                <Button
                  key={s.stepNumber}
                  type="button"
                  size="sm"
                  variant={selectedGuideStep === s.stepNumber ? 'default' : 'outline'}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setSelectedGuideStep(s.stepNumber)}
                >
                  {s.stepNumber}. {s.title.split('(')[0].split(',')[0].trim()}
                </Button>
              ))}
            </div>

            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="space-y-3 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Step {activeStepGuide.stepNumber}: {activeStepGuide.title}
                  </h3>
                  <Button type="button" size="sm" onClick={() => onOpenStep?.(activeStepGuide.stepNumber)}>
                    Practice Step {activeStepGuide.stepNumber} ({activeStepGuide.solvedCount}/{activeStepGuide.totalProblems})
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  <strong>Definition:</strong> {activeStepGuide.guide?.definition || activeStepGuide.guide?.whatAndWhy}
                </p>
                {activeStepGuide.guide?.realWorldExample ? (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    <strong>Real-world Analogy:</strong> {activeStepGuide.guide.realWorldExample}
                  </p>
                ) : null}
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  <strong>When to Use:</strong> {activeStepGuide.guide?.whenToUse}
                </p>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">Core Intuition Rules:</p>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {(activeStepGuide.guide?.mentalModelSteps || []).map((st) => (
                      <li key={st} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        <span>{st}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="space-y-3 lg:col-span-5">
                {activeStepGuide.guide?.commonOperations?.length ? (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="mb-2 text-xs font-semibold">Common Operations Complexity</p>
                    <div className="space-y-1.5 text-xs">
                      {activeStepGuide.guide.commonOperations.map((op) => (
                        <div key={op.op} className="flex items-center justify-between gap-2">
                          <span className="text-slate-700 dark:text-slate-300">{op.op}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">{op.complexity}</Badge>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {activeStepGuide.guide?.commonMistakes?.length ? (
                  <div className="rounded-lg border border-rose-200/70 bg-rose-50/40 p-3 text-xs dark:border-rose-900/50 dark:bg-rose-950/20">
                    <p className="mb-1.5 font-semibold text-rose-800 dark:text-rose-300">Common Pitfalls</p>
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {activeStepGuide.guide.commonMistakes.map((m) => (
                        <li key={m}>• {m}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {activeStepGuide.guide?.recommendedResources?.length ? (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="mb-1 font-semibold">Recommended Reference Guides</p>
                    <ul className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {activeStepGuide.guide.recommendedResources.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* 4-Stage Learning Path Map */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            4-Stage Sequential Mastery Phases
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {phases.map((phase) => {
            const phaseSteps = (phase.steps || []).map((n) => stepSummaryMap.get(n)).filter(Boolean);
            const total = phaseSteps.reduce((acc, s) => acc + (s.totalProblems || 0), 0);
            const solved = phaseSteps.reduce((acc, s) => acc + (s.solvedCount || 0), 0);
            const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

            return (
              <div key={phase.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{phase.label}</h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{phase.summary}</p>
                  </div>
                  <Badge variant={pct === 100 && total > 0 ? 'success' : 'secondary'} className="font-mono">
                    {solved}/{total}
                  </Badge>
                </div>
                <Progress value={pct} className="my-3 h-1.5" />
                <div className="space-y-1.5">
                  {phaseSteps.map((s) => (
                    <div
                      key={s.stepNumber}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        Step {s.stepNumber}: {s.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">
                          {s.solvedCount}/{s.totalProblems}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-[11px] text-indigo-600 dark:text-indigo-400"
                          onClick={() => onOpenStep(s.stepNumber)}
                        >
                          Open <ArrowRight className="h-3 w-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
