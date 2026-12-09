import { describe, it, expect } from 'vitest';
import { computeExplainableJobMatch } from '@placepilot/backend/server/services/matching';
import { analyzeResumeDocument } from '@placepilot/backend/server/services/resume-analyzer';
import { parseRecruitmentEmailContent } from '@placepilot/backend/server/services/email-parser';
import { generateIcsCalendar } from '@placepilot/backend/server/services/reminders';
import { buildTrackOverviewList, evaluateTrackSkillGap, resolveCareerTrack } from '@placepilot/backend/server/services/roadmap';
import { formatCurrency, safePercent } from '@placepilot/backend/utils/format';

describe('Analytics, Matching, Resume Scoring & Calendar Helpers', () => {
  it('prevents division by zero in safePercent and formats INR properly', () => {
    expect(safePercent(5, 0)).toBe(0);
    expect(safePercent(1, 4)).toBe(25);
    expect(formatCurrency(1800000, 'INR', 'en-IN')).toContain('18,00,000');
  });

  it('computes transparent explainable job skill matching', () => {
    const match = computeExplainableJobMatch({
      opportunity: {
        title: 'Backend Engineer',
        companyName: 'Razorpay',
        requiredSkills: ['Node.js', 'PostgreSQL', 'Redis', 'Docker'],
        location: 'Bengaluru',
        workMode: 'ONSITE',
        category: 'OFF_CAMPUS',
      },
      userSkills: [{ name: 'Node.js' }, { name: 'PostgreSQL' }],
      careerPreference: { preferredRoles: ['Backend Engineer'], preferredLocations: ['Bengaluru'] },
    });
    expect(match.skillMatchPercent).toBe(50);
    expect(match.matchingSkills).toEqual(['Node.js', 'PostgreSQL']);
    expect(match.missingSkills).toEqual(['Redis', 'Docker']);
    expect(match.disclaimer).toContain('does not predict hiring outcomes');
  });

  it('analyzes resume completeness and detects missing JD keywords transparently', async () => {
    const res = await analyzeResumeDocument({
      userId: 'user-test',
      resume: {
        targetRole: 'Backend Developer',
        structuredData: {
          summary: 'Backend developer with Node.js experience',
          skills: ['JavaScript', 'Node.js', 'PostgreSQL', 'Docker'],
          projects: [{ title: 'API Gateway' }],
          education: [{ degree: 'B.Tech', institution: 'NIT' }],
        },
        plainText: 'Architected Node.js API reducing latency by 35%. Built PostgreSQL schemas.',
      },
      jobDescription: 'Looking for Node.js, PostgreSQL, Redis, and Kubernetes experience.',
    });
    expect(res.estimatedAtsScore).toBeGreaterThan(40);
    expect(res.matchedKeywords).toContain('node.js');
    expect(res.missingKeywords).toContain('redis');
    expect(res.scoreBreakdown.disclaimer).toContain('Not an official employer ATS ranking');
  });

  it('parses interview invitation email safely without auto-mutating DB', () => {
    const parsed = parseRecruitmentEmailContent({
      subject: 'Technical Interview Invitation at Stripe',
      sender: 'recruiting@stripe.com',
      body: 'Join your technical round on 15 Dec 2026 via https://meet.google.com/abc-defg-hij.',
    });
    expect(parsed.detectedCategory).toBe('INTERVIEW_INVITATION');
    expect(parsed.suggestedStatus).toBe('TECHNICAL_INTERVIEW');
    expect(parsed.detectedMeetingLink).toBe('https://meet.google.com/abc-defg-hij');
    expect(parsed.requiresUserConfirmation).toBe(true);
  });

  it('generates valid RFC 5545 ICS calendar feed', () => {
    const ics = generateIcsCalendar([
      {
        id: 'ev-1',
        title: 'Atlassian Technical Interview',
        description: 'Round 1 LLD',
        startAt: new Date('2026-12-15T10:00:00Z'),
      },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Atlassian Technical Interview');
    expect(ics).toContain('END:VCALENDAR');
  });

  it('evaluates slash-delimited track skill gaps and track readiness overview accurately', () => {
    const sde = resolveCareerTrack('SDE');
    const gap = evaluateTrackSkillGap(sde, ['Java', 'DSA', 'Git']);
    expect(gap.currentSkills).toEqual(['DSA', 'Java/C++/Python', 'Git']);
    expect(gap.missingSkills).toEqual(['OOP', 'OS', 'DBMS', 'Computer Networks', 'System Design']);
    expect(gap.readinessPercent).toBe(38);

    const overview = buildTrackOverviewList(new Set(['react', 'javascript', 'next.js']));
    expect(overview.length).toBe(11);
    const fe = overview.find((t) => t.id === 'FRONTEND_DEVELOPER');
    expect(fe.readinessPercent).toBeGreaterThan(0);
    expect(fe.interviewTopics.length).toBeGreaterThan(0);
  });
});
