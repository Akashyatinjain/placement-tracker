import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Code2, ExternalLink, GitBranch, GraduationCap, ShieldCheck } from 'lucide-react';
import { prisma } from '@placepilot/backend/lib/prisma';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { httpUrl } from '@placepilot/backend/server/validators/common';

export default async function PublicCareerProfilePage({ params }) {
  const { username } = await params;

  const publicProfile = await prisma.publicProfile.findUnique({
    where: { username, isEnabled: true, user: { isSuspended: false, deletedAt: null } },
    include: {
      user: {
        select: {
          name: true,
          image: true,
          studentProfile: {
            select: {
              college: true,
              degree: true,
              department: true,
              graduationYear: true,
              linkedinUrl: true,
              githubUrl: true,
              portfolioUrl: true,
            },
          },
          skills: { select: { name: true } },
          projects: { where: { isFeatured: true }, select: { id: true, title: true, summary: true, techStack: true, repoUrl: true, liveUrl: true } },
          codingProfiles: { include: { statistics: true } },
          connectedIntegrations: { where: { provider: 'github', status: { in: ['CONNECTED', 'MANUAL_PROFILE'] } }, select: { cachedSnapshot: true } },
        },
      },
    },
  });

  if (!publicProfile || !publicProfile.isEnabled) {
    notFound();
  }

  const u = publicProfile.user;
  const sp = u.studentProfile;
  const gh = u.connectedIntegrations?.[0]?.cachedSnapshot;
  const githubUrl = httpUrl.safeParse(sp?.githubUrl).data;
  const linkedinUrl = httpUrl.safeParse(sp?.linkedinUrl).data;

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-12 text-[#0F172A] dark:bg-[#0B1120] dark:text-[#F8FAFC]">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified PlacePilot Public Career Profile
            </p>
            <h1 className="mt-1 font-display text-3xl font-bold">{u.name}</h1>
            {publicProfile.headline ? <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{publicProfile.headline}</p> : null}
            {publicProfile.intro ? <p className="mt-3 max-w-2xl text-sm text-slate-600 dark:text-slate-400">{publicProfile.intro}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {publicProfile.showGithub && githubUrl ? (
              <a href={githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                GitHub <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            {publicProfile.showLinkedin && linkedinUrl ? (
              <a href={linkedinUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700">
                LinkedIn <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {publicProfile.showEducation && sp ? (
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2 text-base"><GraduationCap className="h-4 w-4 text-indigo-600" /> Education</CardTitle></CardHeader>
              <CardContent className="text-sm">
                <p className="font-semibold">{sp.college || 'University'}</p>
                <p className="text-slate-600 dark:text-slate-400">{sp.degree} {sp.department ? `in ${sp.department}` : ''}</p>
                {sp.graduationYear ? <p className="text-xs text-slate-500">Class of {sp.graduationYear}</p> : null}
              </CardContent>
            </Card>
          ) : null}

          {publicProfile.showSkills && u.skills?.length > 0 ? (
            <Card>
              <CardHeader><CardTitle className="text-base">Technical Skills</CardTitle></CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {u.skills.map((s) => <Badge key={s.name} variant="secondary">{s.name}</Badge>)}
              </CardContent>
            </Card>
          ) : null}
        </div>

        {publicProfile.showCodingStats && u.codingProfiles?.length > 0 ? (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Code2 className="h-4 w-4 text-indigo-600" /> Coding Profiles</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              {u.codingProfiles.map((cp) => (
                <div key={cp.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">{cp.platform}</p>
                  <p className="mt-1 font-mono text-lg font-bold">{cp.statistics?.totalSolved || 0} solved</p>
                  <p className="text-[11px] text-slate-500">@{cp.username}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : null}

        {publicProfile.showGithub && gh ? (
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><GitBranch className="h-4 w-4 text-indigo-600" /> GitHub Summary (@{gh.username})</CardTitle></CardHeader>
            <CardContent className="text-sm">
              <p>{gh.publicRepos} public repositories • {gh.totalStars} stars</p>
            </CardContent>
          </Card>
        ) : null}

        <div className="text-center text-xs text-slate-400">
          Powered by <Link href="/" className="text-indigo-500 hover:underline">PlacePilot AI</Link>
        </div>
      </div>
    </div>
  );
}
